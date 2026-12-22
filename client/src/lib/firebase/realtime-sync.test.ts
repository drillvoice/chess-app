import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { offlineStorage } from '../offline-storage';
import { queryClient } from '../queryClient';
import { repertoireUploads, startRealtimeSync, stopRealtimeSync } from './sync-engine';
import { REPERTOIRES_UPDATED_EVENT, serializeRepertoireForCloud } from './sync/repertoire-sync';
import type { OpeningMoveNode, OpeningRepertoire } from '../opening-trainer/types';

// Drives startRealtimeSync with a stand-in for Firestore: each listener is kept
// by the path it listens to, so a test can deliver snapshots to it.
const { listeners, setDoc } = vi.hoisted(() => ({
  listeners: new Map<string, (snapshot: unknown) => unknown>(),
  setDoc: vi.fn(async (_ref: string, _data: Record<string, unknown>) => {}),
}));

vi.mock('./core', () => {
  const path = (...parts: unknown[]) => parts.filter((part) => typeof part === 'string').join('/');
  return {
    auth: { currentUser: null },
    db: {},
    collection: path,
    doc: path,
    query: (ref: string) => ref,
    ensureFirebase: async () => {},
    getCurrentUserId: () => 'u1',
    getDoc: vi.fn(),
    getDocFromServer: vi.fn(),
    getDocs: async () => ({ docs: [] }),
    getSessionsCollection: async () => 'users/u1/trainingSessions',
    onSnapshot: (ref: string, ...args: unknown[]) => {
      listeners.set(ref, args.find((arg) => typeof arg === 'function') as never);
      return () => listeners.delete(ref);
    },
    deleteDoc: vi.fn(),
    runTransaction: vi.fn(),
    setDoc,
    Timestamp: { fromDate: (date: Date) => date },
  };
});

function docs(items: { id: string | number }[]) {
  const entries = items.map((item) => ({ id: String(item.id), data: () => item }));
  return { docs: entries, docChanges: () => entries, metadata: { fromCache: true } };
}

const deliver = (path: string, snapshot: unknown) => listeners.get(path)!(snapshot);
const uploadsTo = (path: string) =>
  setDoc.mock.calls.filter(([ref]) => ref === path).map(([, data]) => data);

let invalidated: string[];

beforeEach(async () => {
  await offlineStorage.clearAll();
  setDoc.mockClear();
  invalidated = [];
  vi.spyOn(queryClient, 'invalidateQueries').mockImplementation(async (filters) => {
    invalidated.push(String(filters?.queryKey?.[0]));
  });
  await startRealtimeSync();
});

afterEach(async () => {
  await stopRealtimeSync();
  vi.restoreAllMocks();
});

describe('sessions listener', () => {
  const session = {
    id: 1,
    type: 'study',
    date: new Date('2026-01-01T10:00:00Z'),
    updatedAt: new Date('2026-01-01T10:00:00Z'),
    duration: 30,
  };

  it('refreshes every screen built from sessions, and drops the stored totals', async () => {
    await offlineStorage.setStatistics({ totalSessions: 0 } as never);
    deliver('users/u1/trainingSessions', docs([session]));

    await vi.waitFor(() => expect(invalidated).toContain('pending-review'));
    expect(invalidated).toEqual(
      expect.arrayContaining(['sessions', 'all-sessions', 'statistics', 'weekly-goal']),
    );
    expect(await offlineStorage.getStatistics()).toBeNull();
    expect((await offlineStorage.getSessions()).map((s) => s.id)).toEqual([1]);
  });

  it('leaves the screens alone when a snapshot brings nothing new', async () => {
    deliver('users/u1/trainingSessions', docs([session]));
    await vi.waitFor(() => expect(invalidated).toContain('pending-review'));
    invalidated = [];
    const before = await offlineStorage.getSyncLastSuccessAt();
    await new Promise((resolve) => setTimeout(resolve, 5));

    deliver('users/u1/trainingSessions', docs([session]));
    await vi.waitFor(async () =>
      expect(await offlineStorage.getSyncLastSuccessAt()).not.toBe(before),
    );
    expect(invalidated).toEqual([]);
  });
});

describe('daily goals listener', () => {
  const path = 'users/u1/settings/dailyGoals';
  const goals = (tacticsMinutes: number, lastModified: Date) => ({
    exists: () => true,
    data: () => ({ tacticsMinutes, isCustomized: true, autoTracking: false, lastModified }),
  });

  it('keeps and uploads a change made here that the cloud has not received', async () => {
    await offlineStorage.setDailyGoalSettings({
      tacticsMinutes: 30,
      isCustomized: true,
      autoTracking: false,
    } as never);
    await deliver(path, goals(10, new Date('2026-01-01')));

    expect((await offlineStorage.getDailyGoalSettings())?.tacticsMinutes).toBe(30);
    await vi.waitFor(() => expect(uploadsTo(path)).toMatchObject([{ tacticsMinutes: 30 }]));
  });

  it('shows goals changed on another device', async () => {
    await deliver(path, goals(20, new Date('2026-01-01')));
    expect((await offlineStorage.getDailyGoalSettings())?.tacticsMinutes).toBe(20);
    expect(invalidated).toEqual(['daily-goal-settings']);
    expect(uploadsTo(path)).toEqual([]);
  });
});

describe('repertoires listener', () => {
  const node = (id: string, parentId: string | null, children: string[] = []) =>
    ({ id, parentId, children }) as unknown as OpeningMoveNode;
  const seen = (attempts: number, lastSeenAt: string) => ({
    attempts,
    misses: 0,
    streak: 0,
    lastSeenAt,
  });
  const repertoire = (stats: OpeningRepertoire['stats'], updatedAt: string): OpeningRepertoire => ({
    id: 'r1',
    name: 'Caro-Kann',
    side: 'black',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt,
    rootNodeId: 'root',
    nodes: { root: node('root', null, ['a', 'b']), a: node('a', 'root'), b: node('b', 'root') },
    stats,
  });

  it('merges, announces the change, and uploads the merged copy once', async () => {
    await offlineStorage.saveOpeningRepertoire(
      repertoire({ a: seen(4, '2026-01-02T00:00:00.000Z') }, '2026-01-02T00:00:00.000Z'),
    );
    const announced = vi.fn();
    window.addEventListener(REPERTOIRES_UPDATED_EVENT, announced);

    const remote = repertoire(
      { b: seen(7, '2026-01-03T00:00:00.000Z') },
      '2026-01-03T00:00:00.000Z',
    );
    const path = 'users/u1/openingRepertoires';
    await deliver(path, docs([serializeRepertoireForCloud(remote)]));
    expect(announced).toHaveBeenCalledTimes(1);

    repertoireUploads.flush();
    await vi.waitFor(() => expect(uploadsTo(`${path}/r1`)).toHaveLength(1));
    const uploaded = uploadsTo(`${path}/r1`)[0];
    expect(JSON.parse(uploaded.stats as string)).toMatchObject({
      a: { attempts: 4 },
      b: { attempts: 7 },
    });

    // The echo changes nothing and queues nothing.
    await deliver(path, docs([uploaded as { id: string }]));
    repertoireUploads.flush();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(announced).toHaveBeenCalledTimes(1);
    expect(uploadsTo(`${path}/r1`)).toHaveLength(1);
    window.removeEventListener(REPERTOIRES_UPDATED_EVENT, announced);
  });
});
