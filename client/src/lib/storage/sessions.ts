import { withStores } from './transaction';
import { parseTagList } from './study-tags';
import { logger } from '../logger';
import type { TrainingSession } from '@shared/schema';

const SESSIONS = 'sessions';
const META = 'cache_meta';

/**
 * Deserialize a raw IndexedDB record into a TrainingSession, healing
 * corruption on read (the same pattern as normalizeRepertoire for openings).
 *
 * IndexedDB stores `date` as an ISO string (see addSession/setSessions) and the
 * tag-list fields (`studyTags`, `mistakeTags`) as JSON strings. This function
 * restores them to their runtime types, normalises `needsReview` to a proper
 * boolean, and coerces any non-finite numeric field to undefined —
 * persisted/synced numbers are untrusted input, and a NaN reaching date math or
 * aggregation is the bug class CLAUDE.md warns about.
 *
 * The `as TrainingSession` cast is intentional: the stored record is
 * structurally identical to TrainingSession for all other fields. The only
 * persistent mismatches are the tag lists (schema says `string | null`; the app
 * always works with `string[]`), which parseTagList handles.
 */
const NUMERIC_SESSION_FIELDS = [
  'duration',
  'pointsGained',
  'finalScore',
  'puzzlesAttempted',
  'puzzlesCorrect',
  'quantity',
] as const;

function hydrateSession(raw: Record<string, unknown>): TrainingSession {
  const id = typeof raw.id === 'number' ? raw.id : 0;
  const session: Record<string, unknown> = {
    ...raw,
    date: hydrateDate(raw.date, id),
    needsReview: Boolean(raw.needsReview),
    studyTags: parseTagList(raw.studyTags as string | null, id, 'studyTags'),
    mistakeTags: parseTagList(raw.mistakeTags as string | null, id, 'mistakeTags'),
  };
  for (const field of NUMERIC_SESSION_FIELDS) {
    const value = session[field];
    if (value != null && (typeof value !== 'number' || !Number.isFinite(value))) {
      logger.warn(`Session ${id} has a non-finite ${field}; dropping it`, { value });
      session[field] = undefined;
    }
  }
  // goalWeekStart is a secondary timestamp; unlike `date` it is optional, so a
  // corrupt value is dropped rather than defaulted.
  if (
    session.goalWeekStart != null &&
    Number.isNaN(new Date(session.goalWeekStart as string).getTime())
  ) {
    logger.warn(`Session ${id} has an invalid goalWeekStart; dropping it`, {
      value: session.goalWeekStart,
    });
    session.goalWeekStart = undefined;
  }
  return session as TrainingSession;
}

/**
 * Restore a persisted `date` to a valid Date. A corrupt value (e.g. an
 * unparseable string) would otherwise yield an Invalid Date, and the next
 * `.toISOString()` on it throws "Invalid time value". Heal on read by falling
 * back to now() and logging with context so the corruption stays visible.
 */
function hydrateDate(value: unknown, sessionId: number): Date {
  const parsed = new Date(value as string);
  if (Number.isNaN(parsed.getTime())) {
    logger.warn(`Session ${sessionId} has an invalid date; falling back to now()`, { value });
    return new Date();
  }
  return parsed;
}

function isTombstoned(session: TrainingSession): boolean {
  return Boolean((session as Record<string, unknown>).deletedAt);
}

async function readAllSessions(): Promise<TrainingSession[]> {
  return withStores([SESSIONS] as const, 'readonly', async ({ sessions }) => {
    const all = await sessions.getAll();
    const mapped = (all as Record<string, unknown>[]).map(hydrateSession);
    mapped.sort((a, b) => b.date.getTime() - a.date.getTime());
    return mapped;
  });
}

/**
 * Every session the app should show, aggregate or export — tombstones excluded.
 */
export async function getSessions(): Promise<TrainingSession[]> {
  return (await readAllSessions()).filter((session) => !isTombstoned(session));
}

/**
 * The store as it really stands, tombstones included, for cloud reconciliation.
 *
 * A delete is recorded as a `deletedAt` marker on the row rather than by
 * dropping it, because the cloud tombstone is written by a single
 * fire-and-forget call that is skipped entirely when it runs before Firebase
 * auth resolves. With the row gone there was nothing left to retry from: the
 * cloud still held the session, the next snapshot saw a record the local store
 * lacked, and the delete was quietly undone. Keeping the marker lets the
 * reconciler upload the tombstone like any other locally-newer record.
 *
 * The marker is not permanent. Once the cloud carries the same tombstone, the
 * snapshot reconciler stops returning the row and `reconcileSessions` deletes it
 * for real, so the store does not accumulate them.
 */
export async function getSessionsForSync(): Promise<TrainingSession[]> {
  return readAllSessions();
}

function serializeSession(session: TrainingSession): Record<string, unknown> {
  return { ...session, date: session.date.toISOString() };
}

/**
 * Stable identity for a stored record, used to spot sessions a snapshot left
 * untouched. Keys are sorted because a record's property order depends on
 * which write path created it (addSession, updateSession, a cloud snapshot),
 * so raw JSON.stringify would report identical records as different.
 */
function recordSignature(record: Record<string, unknown>): string {
  return JSON.stringify(
    Object.keys(record)
      .sort()
      .map((key) => [key, record[key]]),
  );
}

/**
 * Bring the stored sessions in line with what `reconcile` makes of them. This is
 * how cloud sync applies a snapshot: it is handed everything stored (tombstones
 * included, see getSessionsForSync) and returns the full set to keep.
 *
 * A session saved while this runs must survive it. Working out the new set for a
 * long history takes a while, so it happens before the write transaction opens,
 * to keep foreground saves (which share `cache_meta`) from queueing behind it.
 * The write transaction then re-reads each row it is about to touch and leaves
 * alone any that has changed since; those are reconciled again from their new
 * contents. Rows added meanwhile are not in the set, and so are never deleted.
 *
 * Only rows that differ are written: snapshots include the echo of this app's
 * own writes, and most change nothing.
 */
export async function reconcileSessions<R extends { nextLocal: TrainingSession[] }>(
  reconcile: (stored: TrainingSession[]) => R,
): Promise<R & { changed: boolean }> {
  let changed = false;
  for (;;) {
    const stored = await withStores([SESSIONS] as const, 'readonly', async ({ sessions }) => {
      return (await sessions.getAll()) as Record<string, unknown>[];
    });
    const signatures = new Map(
      stored.map((record) => [record.id as number, recordSignature(record)]),
    );
    const result = reconcile(stored.map(hydrateSession));

    // null = delete the row.
    const writes = new Map<number, Record<string, unknown> | null>();
    const dropped = new Set(signatures.keys());
    for (const session of result.nextLocal) {
      const record = serializeSession(session);
      dropped.delete(session.id);
      if (signatures.get(session.id) !== recordSignature(record)) writes.set(session.id, record);
    }
    dropped.forEach((id) => writes.set(id, null));
    if (writes.size === 0) return { ...result, changed };

    const conflicts = await withStores(
      [SESSIONS, META] as const,
      'readwrite',
      async ({ sessions, cache_meta }) => {
        const ids = Array.from(writes.keys());
        // Requests are issued together, not awaited in turn, so a large merge is
        // one round trip per step rather than one per session.
        const current = await Promise.all(ids.map((id) => sessions.get(id)));
        const safe = ids.filter((id, index) => {
          const row = current[index] as Record<string, unknown> | undefined;
          return (row && recordSignature(row)) === signatures.get(id);
        });
        await Promise.all(
          safe.map((id) => {
            const record = writes.get(id);
            return record ? sessions.put(record as never) : sessions.delete(id);
          }),
        );
        if (safe.length > 0) {
          await cache_meta.put({ key: 'sessions_last_updated', value: Date.now() });
        }
        return ids.length - safe.length;
      },
    );
    if (conflicts < writes.size) changed = true;
    if (conflicts === 0) return { ...result, changed };
    logger.info(
      `${conflicts} session(s) changed while a sync was being applied; reconciling again`,
    );
  }
}

/**
 * Replace everything stored with `sessionsList`. Anything not in the list is
 * deleted, so never use this to write back a list read earlier; that is what
 * `reconcileSessions` is for.
 */
export async function setSessions(sessionsList: TrainingSession[]): Promise<void> {
  await reconcileSessions(() => ({ nextLocal: sessionsList }));
}

export async function addSession(session: TrainingSession): Promise<void> {
  logger.debug('Adding session', session);
  await withStores([SESSIONS, META] as const, 'readwrite', async ({ sessions, cache_meta }) => {
    await sessions.put({ ...session, date: session.date.toISOString() });
    await cache_meta.put({ key: 'sessions_last_updated', value: Date.now() });
  });
}

/**
 * Insert a session only when no row with its id exists yet — tombstones count
 * as existing. Used for Lichess imports, whose ids are derived from the game
 * itself: a second import of the same game must never replace the stored copy,
 * which may already be reviewed, tagged or deleted. Returns whether it wrote.
 */
export async function addSessionIfAbsent(session: TrainingSession): Promise<boolean> {
  return withStores([SESSIONS, META] as const, 'readwrite', async ({ sessions, cache_meta }) => {
    if (await sessions.get(session.id)) return false;
    await sessions.put({ ...session, date: session.date.toISOString() });
    await cache_meta.put({ key: 'sessions_last_updated', value: Date.now() });
    return true;
  });
}

export async function updateSession(
  id: number,
  updateData: Partial<TrainingSession>,
): Promise<TrainingSession | null> {
  return withStores([SESSIONS, META] as const, 'readwrite', async ({ sessions, cache_meta }) => {
    const existing = await sessions.get(id);
    if (!existing) return null;
    const updated = {
      ...existing,
      ...updateData,
      date: updateData.date ? updateData.date.toISOString() : existing.date,
      updatedAt: new Date().toISOString(),
    };
    await sessions.put(updated);
    await cache_meta.put({ key: 'sessions_last_updated', value: Date.now() });

    return {
      ...updated,
      date: new Date(updated.date),
      updatedAt: new Date(updated.updatedAt),
      needsReview: Boolean(updated.needsReview),
      studyTags: parseTagList(updated.studyTags, id, 'studyTags'),
      mistakeTags: parseTagList(updated.mistakeTags, id, 'mistakeTags'),
    } as TrainingSession;
  });
}

export async function getSession(id: number): Promise<TrainingSession | null> {
  return withStores([SESSIONS] as const, 'readonly', async ({ sessions }) => {
    const result = await sessions.get(id);
    if (!result) return null;

    const session = hydrateSession(result as Record<string, unknown>);
    return isTombstoned(session) ? null : session;
  });
}

/**
 * Tombstone a session rather than dropping the row — see getSessionsForSync for
 * why the marker has to outlive the delete. `updatedAt` moves with it so
 * recency resolution ranks the delete above the copy the cloud still holds.
 */
export async function removeSession(id: number): Promise<void> {
  await withStores([SESSIONS, META] as const, 'readwrite', async ({ sessions, cache_meta }) => {
    const existing = await sessions.get(id);
    if (!existing) return;
    const deletedAt = new Date().toISOString();
    await sessions.put({ ...existing, deletedAt, updatedAt: deletedAt });
    await cache_meta.put({ key: 'sessions_last_updated', value: Date.now() });
  });
}

export const deleteSession = removeSession;

export async function clearSessions(): Promise<void> {
  logger.info('Clearing all sessions from offline storage');
  await withStores([SESSIONS, META] as const, 'readwrite', async ({ sessions, cache_meta }) => {
    await sessions.clear();
    await cache_meta.delete('sessions_last_updated');
  });
}
