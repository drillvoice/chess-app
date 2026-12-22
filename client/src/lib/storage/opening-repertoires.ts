import { nanoid } from 'nanoid';
import { withStores } from './transaction';
import { moveStatsNeedRepair, sanitizeMoveStats } from '../opening-trainer/scheduler';
import { mergeRepertoireCopies, sameRepertoire } from '../opening-trainer/merge-copies';
import type { OpeningMoveStats, OpeningRepertoire } from '../opening-trainer/types';

const OPENING_REPERTOIRES = 'opening_repertoires';

// Count of move stats healed by the most recent normalisation pass. Read (and
// reset) by getOpeningRepertoires so a one-time, low-noise warning can confirm
// whether stored data actually carried non-finite corruption.
let lastRepairedStatCount = 0;

// Coerce every stat to finite values on the way in/out of storage, so a corrupt
// record (a NaN/Infinity from an old build or sync round-trip) is healed the
// moment it's read and the clean copy is persisted on the next save.
function normalizeStats(
  stats: Record<string, OpeningMoveStats> | undefined,
): Record<string, OpeningMoveStats> {
  if (!stats) {
    return {};
  }
  const normalized: Record<string, OpeningMoveStats> = {};
  for (const [id, stat] of Object.entries(stats)) {
    if (moveStatsNeedRepair(stat)) {
      lastRepairedStatCount += 1;
    }
    normalized[id] = sanitizeMoveStats(stat);
  }
  return normalized;
}

function normalizeRepertoire(input: Partial<OpeningRepertoire>): OpeningRepertoire {
  const now = new Date().toISOString();
  return {
    id: input.id || nanoid(),
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : 'Repertoire',
    side: input.side === 'black' ? 'black' : 'white',
    createdAt: input.createdAt || now,
    updatedAt: input.updatedAt || now,
    ...(input.nodesUpdatedAt ? { nodesUpdatedAt: input.nodesUpdatedAt } : {}),
    rootNodeId: input.rootNodeId || 'root',
    nodes: input.nodes || {},
    stats: normalizeStats(input.stats),
  };
}

function sortByUpdatedDesc(repertoires: OpeningRepertoire[]): OpeningRepertoire[] {
  return repertoires.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export async function getOpeningRepertoires(): Promise<OpeningRepertoire[]> {
  return withStores([OPENING_REPERTOIRES] as const, 'readonly', async ({ opening_repertoires }) => {
    const all = await opening_repertoires.getAll();
    lastRepairedStatCount = 0;
    const normalized = sortByUpdatedDesc(all.map((repertoire) => normalizeRepertoire(repertoire)));
    if (lastRepairedStatCount > 0) {
      // The healed copies persist the next time each repertoire is saved (after
      // any drilled move). This warning confirms corruption actually existed.
      console.warn(
        `[openings] healed ${lastRepairedStatCount} corrupt move stat(s) with non-finite values`,
      );
    }
    return normalized;
  });
}

export async function getOpeningRepertoire(id: string): Promise<OpeningRepertoire | null> {
  return withStores([OPENING_REPERTOIRES] as const, 'readonly', async ({ opening_repertoires }) => {
    const stored = await opening_repertoires.get(id);
    return stored ? normalizeRepertoire(stored) : null;
  });
}

/**
 * Save a repertoire, keeping any newer progress already in the store.
 *
 * The caller passes the whole repertoire as its tab knows it, which may predate
 * what cloud sync (or a second tab) has stored since. Writing it as is would put
 * those moves back to their old progress under a fresh `updatedAt`, and sync
 * would then spread that to every device. Returns what was actually stored.
 */
export async function saveOpeningRepertoire(
  repertoire: OpeningRepertoire,
): Promise<OpeningRepertoire> {
  return withStores(
    [OPENING_REPERTOIRES] as const,
    'readwrite',
    async ({ opening_repertoires }) => {
      const incoming = normalizeRepertoire({
        ...repertoire,
        updatedAt: new Date().toISOString(),
      });
      const stored = await opening_repertoires.get(incoming.id);
      const saved = stored
        ? mergeRepertoireCopies(incoming, normalizeRepertoire(stored))
        : incoming;
      await opening_repertoires.put(saved);
      return saved;
    },
  );
}

export async function deleteOpeningRepertoire(id: string): Promise<void> {
  await withStores([OPENING_REPERTOIRES] as const, 'readwrite', async ({ opening_repertoires }) => {
    await opening_repertoires.delete(id);
  });
}

/**
 * Apply a cloud snapshot: `reconcile` turns the stored repertoires into the set
 * that should be stored. The read and the writes share one transaction, so a
 * move drilled meanwhile is either seen by `reconcile` or saved after it, never
 * overwritten. `reconcile` must be synchronous: IndexedDB commits a transaction
 * that is left waiting on anything else.
 */
export async function reconcileOpeningRepertoires<R extends { nextLocal: OpeningRepertoire[] }>(
  reconcile: (stored: OpeningRepertoire[]) => R,
): Promise<R & { changed: boolean }> {
  return withStores(
    [OPENING_REPERTOIRES] as const,
    'readwrite',
    async ({ opening_repertoires }) => {
      const stored = (await opening_repertoires.getAll()).map((raw) => normalizeRepertoire(raw));
      const result = reconcile(stored);

      const storedById = new Map(stored.map((repertoire) => [repertoire.id, repertoire]));
      const writes: Promise<unknown>[] = [];
      for (const next of result.nextLocal) {
        const current = storedById.get(next.id);
        storedById.delete(next.id);
        const normalized = normalizeRepertoire(next);
        if (!current || !sameRepertoire(current, normalized)) {
          writes.push(opening_repertoires.put(normalized));
        }
      }
      storedById.forEach((_, id) => writes.push(opening_repertoires.delete(id)));
      await Promise.all(writes);
      return { ...result, changed: writes.length > 0 };
    },
  );
}
