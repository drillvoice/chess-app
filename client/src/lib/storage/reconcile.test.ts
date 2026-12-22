import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { TrainingSession } from '@shared/schema';
import { reconcileRealtimeSnapshot } from '../firebase/sync/reconciliation';
import { offlineStorage } from '../offline-storage';
import type { OpeningMoveNode, OpeningRepertoire } from '../opening-trainer/types';

beforeEach(async () => {
  await offlineStorage.clearAll();
});

function session(id: number, overrides: Record<string, unknown> = {}): TrainingSession {
  return {
    id,
    type: 'study',
    date: new Date('2026-01-01T10:00:00Z'),
    updatedAt: new Date('2026-01-01T10:00:00Z'),
    duration: 30,
    needsReview: false,
    ...overrides,
  } as unknown as TrainingSession;
}

/** Run `during` after the store was read but before the outcome is written. */
async function applySnapshot(remote: TrainingSession[], during: () => Promise<unknown>) {
  let pending: Promise<unknown> | undefined;
  const result = await offlineStorage.reconcileSessions((stored) => {
    // Queued now, so its transaction opens ahead of the one that will write.
    pending ??= during();
    return reconcileRealtimeSnapshot(stored, remote);
  });
  await pending;
  return result;
}

describe('reconcileSessions', () => {
  it('keeps a session saved while a snapshot is being applied', async () => {
    await offlineStorage.addSession(session(1));
    await applySnapshot([session(1), session(3)], () => offlineStorage.addSession(session(2)));

    const ids = (await offlineStorage.getSessions()).map((s) => s.id).sort();
    expect(ids).toEqual([1, 2, 3]);
  });

  it('keeps an edit made while a newer snapshot copy is being applied, and uploads it', async () => {
    await offlineStorage.addSession(session(1));
    const cloudCopy = session(1, { duration: 45, updatedAt: new Date('2026-01-02T10:00:00Z') });
    const result = await applySnapshot([cloudCopy, session(3)], () =>
      offlineStorage.updateSession(1, { duration: 99 }),
    );

    expect((await offlineStorage.getSession(1))?.duration).toBe(99);
    expect(await offlineStorage.getSession(3)).not.toBeNull();
    expect(result.sessionsToUpload.map((s) => s.id)).toEqual([1]);
    expect(result.changed).toBe(true);
  });

  it('keeps a delete made while a snapshot is being applied', async () => {
    await offlineStorage.addSession(session(1));
    const cloudCopy = session(1, { duration: 45, updatedAt: new Date('2026-01-02T10:00:00Z') });
    const result = await applySnapshot([cloudCopy], () => offlineStorage.deleteSession(1));

    expect(await offlineStorage.getSession(1)).toBeNull();
    expect(result.sessionsToUpload.map((s) => s.id)).toEqual([1]);
  });

  it('reports whether anything changed', async () => {
    await offlineStorage.setSessions([session(1)]);
    // The first pass may tidy the stored format (tag lists); it then stays put.
    await offlineStorage.reconcileSessions((stored) => ({ nextLocal: stored }));
    const same = await offlineStorage.reconcileSessions((stored) => ({ nextLocal: stored }));
    expect(same.changed).toBe(false);
    const emptied = await offlineStorage.reconcileSessions(() => ({ nextLocal: [] }));
    expect(emptied.changed).toBe(true);
    expect(await offlineStorage.getSessionsForSync()).toEqual([]);
  });
});

function node(id: string, parentId: string | null, children: string[] = []): OpeningMoveNode {
  return { id, parentId, children } as OpeningMoveNode;
}

function repertoire(overrides: Partial<OpeningRepertoire> = {}): OpeningRepertoire {
  return {
    id: 'r1',
    name: 'Caro-Kann',
    side: 'black',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    rootNodeId: 'root',
    nodes: { root: node('root', null, ['a', 'b']), a: node('a', 'root'), b: node('b', 'root') },
    stats: {},
    ...overrides,
  };
}

const stat = (attempts: number, lastSeenAt: string) => ({
  attempts,
  misses: 0,
  streak: attempts,
  lastSeenAt,
});

describe('saveOpeningRepertoire', () => {
  it('keeps progress synced from another device since the tab loaded its copy', async () => {
    const loadedByTab = repertoire({
      stats: { a: stat(1, '2026-01-01T00:00:00Z'), b: stat(1, '2026-01-01T00:00:00Z') },
    });
    await offlineStorage.saveOpeningRepertoire(loadedByTab);
    await offlineStorage.reconcileOpeningRepertoires(() => ({
      nextLocal: [
        { ...loadedByTab, stats: { ...loadedByTab.stats, a: stat(9, '2026-01-02T00:00:00Z') } },
      ],
    }));

    const saved = await offlineStorage.saveOpeningRepertoire({
      ...loadedByTab,
      stats: { ...loadedByTab.stats, b: stat(2, '2026-01-03T00:00:00Z') },
    });

    expect(saved.stats.a.attempts).toBe(9);
    expect(saved.stats.b.attempts).toBe(2);
    expect(await offlineStorage.getOpeningRepertoire('r1')).toEqual(saved);
  });

  it('serialises with a snapshot being applied at the same moment', async () => {
    const base = repertoire({ stats: { a: stat(1, '2026-01-01T00:00:00Z') } });
    await offlineStorage.saveOpeningRepertoire(base);
    await Promise.all([
      offlineStorage.reconcileOpeningRepertoires((stored) => ({
        nextLocal: stored.map((r) => ({ ...r, stats: { a: stat(5, '2026-01-02T00:00:00Z') } })),
      })),
      offlineStorage.saveOpeningRepertoire({
        ...base,
        stats: { ...base.stats, b: stat(1, '2026-01-03T00:00:00Z') },
      }),
    ]);
    const stored = await offlineStorage.getOpeningRepertoire('r1');
    expect(stored?.stats.a.attempts).toBe(5);
    expect(stored?.stats.b.attempts).toBe(1);
  });
});

describe('applyCloudDailyGoals', () => {
  const goals = (tacticsMinutes: number, lastModified?: Date) => ({
    tacticsMinutes,
    gamesCount: 0,
    studyMinutes: 0,
    tagGoals: [],
    isCustomized: true,
    autoTracking: false,
    lastModified,
  });

  it('keeps a local change the cloud has not received, and hands it back to upload', async () => {
    const saved = await offlineStorage.setDailyGoalSettings(goals(30));
    const result = await offlineStorage.applyCloudDailyGoals(goals(10, new Date('2026-01-01')));

    expect(result.changed).toBe(false);
    expect(result.toUpload?.tacticsMinutes).toBe(30);
    expect((await offlineStorage.getDailyGoalSettings())?.tacticsMinutes).toBe(30);
    // The upload comes back carrying the stamp that was stored, so it settles.
    expect(await offlineStorage.applyCloudDailyGoals(saved)).toEqual({
      changed: false,
      toUpload: null,
    });
  });

  it('adopts newer cloud goals without passing them off as a local edit', async () => {
    const first = new Date('2026-01-01T00:00:00Z');
    expect((await offlineStorage.applyCloudDailyGoals(goals(10, first))).changed).toBe(true);
    const second = new Date('2026-01-02T00:00:00Z');
    const result = await offlineStorage.applyCloudDailyGoals(goals(20, second));

    expect(result).toEqual({ changed: true, toUpload: null });
    const stored = await offlineStorage.getDailyGoalSettings();
    expect(stored?.tacticsMinutes).toBe(20);
    expect(new Date(stored!.lastModified!).getTime()).toBe(second.getTime());
  });
});
