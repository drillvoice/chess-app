import type { QuerySnapshot } from 'firebase/firestore';
import { type DailyGoalSettings, type TrainingSession } from '@shared/schema';
import { SessionsCache, StatisticsCache, WeeklyGoalCache } from '../cache-utils';
import { sanitizeDailyGoalSettings } from '../daily-goals-model';
import { offlineStorage } from '../offline-storage';
import { sessionEvents } from '../session-events';
import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  ensureFirebase,
  getCurrentUserId,
  getDoc,
  getDocFromServer,
  getDocs,
  getSessionsCollection,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  Timestamp,
} from './core';
import {
  deserializeSessionFromCloud,
  normalizeSessionForSync,
  serializeSessionForCloud,
  toDate,
} from './sync/serialization';
import {
  areSameTagConfigs,
  areSameTagSet,
  mergeSessionCollections,
  mergeSettingsForSync,
  reconcileRealtimeSnapshot,
  selectNewerCloudCopies,
} from './sync/reconciliation';
import { backfillSessionsToCloud, type BackfillProgress } from './sync/backfill';
import {
  deserializeRepertoireFromCloud,
  reconcileRepertoireSnapshot,
  REPERTOIRES_UPDATED_EVENT,
  serializeRepertoireForCloud,
} from './sync/repertoire-sync';
import { createUploadQueue } from './sync/upload-queue';
import { logger } from '../logger';
import { queryClient } from '../queryClient';
import type { OpeningRepertoire } from '../opening-trainer/types';
import { normalizeAttempt, reconcileAttempts, type CampaignAttempt } from '../campaign/attempts';

export { mergeSessionCollections, mergeSettingsForSync, reconcileRealtimeSnapshot };

type SyncState = 'disabled' | 'initializing' | 'syncing' | 'synced' | 'error';

export interface CloudSyncStatus {
  state: SyncState;
  currentUid: string | null;
  lastSyncedAt: Date | null;
  lastError: string | null;
  phase?: string | null;
  processed?: number;
  total?: number;
  progressPct?: number;
  startedAt?: Date | null;
  elapsedMs?: number | null;
  itemsPerSecond?: number | null;
  lastBatchSize?: number;
  reconciledLocalOnlyCount?: number;
  backfilledCount?: number;
  latestFailure?: string | null;
  failureSamples?: string[];
}

export interface MigrationSummary {
  localCount: number;
  cloudCount: number;
  mergedCount: number;
  uploadedCount: number;
  failedUploadCount: number;
  downloadedCount: number;
  collisionsResolved: number;
}

export interface BackfillSummary {
  candidateCount: number;
  uploadedCount: number;
  failedCount: number;
}

export interface ForceUploadSummary {
  totalLocalCount: number;
  uploadedCount: number;
  failedCount: number;
}

interface BackfillOptions {
  concurrency?: number;
  perItemTimeoutMs?: number;
  onProgress?: (progress: BackfillProgress) => void;
}

interface AccountSwitchPrompt {
  previousUid: string;
  nextUid: string;
}

let status: CloudSyncStatus = {
  state: 'disabled',
  currentUid: null,
  lastSyncedAt: null,
  lastError: null,
  phase: null,
  processed: 0,
  total: 0,
  progressPct: 0,
  startedAt: null,
  elapsedMs: null,
  itemsPerSecond: null,
  lastBatchSize: 0,
};

let stopRealtimeSyncFn: (() => void) | null = null;
let pendingAccountSwitch: AccountSwitchPrompt | null = null;

function resolveUid(): string | null {
  const uid = getCurrentUserId();
  if (uid) return uid;
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return null;
  return user.uid;
}

function publishStatus(next: Partial<CloudSyncStatus>) {
  status = { ...status, ...next };
  window.dispatchEvent(new CustomEvent('cloud-sync:status', { detail: status }));
}

function progressMetrics(processed: number, total: number, startedAt: number) {
  const now = Date.now();
  const elapsedMs = Math.max(1, now - startedAt);
  const safeTotal = Math.max(1, total);
  return {
    progressPct: Math.min(100, Math.round((processed / safeTotal) * 100)),
    elapsedMs,
    itemsPerSecond: Number((processed / (elapsedMs / 1000)).toFixed(2)),
  };
}

async function uploadSessionsToCloud(
  sessionsToUpload: TrainingSession[],
  options: BackfillOptions = {},
): Promise<{ uploadedCount: number; failedCount: number; failureSamples: string[] }> {
  return backfillSessionsToCloud(sessionsToUpload, upsertSessionToCloud, {
    ...options,
    onFailure: (detail, samples) => {
      publishStatus({ latestFailure: detail, failureSamples: samples });
    },
  });
}

async function fetchCloudSessions(uid: string): Promise<TrainingSession[]> {
  const sessionsRef = collection(db, 'users', uid, 'trainingSessions');
  const snapshot = await getDocs(query(sessionsRef));
  return snapshot.docs
    .map((item) =>
      deserializeSessionFromCloud({
        ...item.data(),
        id: item.data()?.id ?? item.id,
      }),
    )
    .map((session) => normalizeSessionForSync(session))
    .filter((session): session is TrainingSession => Boolean(session));
}

async function fetchCloudSettings(uid: string): Promise<unknown> {
  const settingsRef = doc(db, 'users', uid, 'settings', 'settings');
  const snapshot = await getDoc(settingsRef);
  return snapshot.exists() ? snapshot.data() : null;
}

async function fetchCloudDailyGoals(uid: string): Promise<DailyGoalSettings | null> {
  const goalsRef = doc(db, 'users', uid, 'settings', 'dailyGoals');
  const snapshot = await getDoc(goalsRef);
  if (!snapshot.exists()) return null;
  const payload = snapshot.data();
  return {
    ...sanitizeDailyGoalSettings(payload),
    lastModified: toDate(payload.lastModified) ?? undefined,
  };
}

/**
 * Firestore rejects `undefined` field values (the app initializes Firestore
 * without ignoreUndefinedProperties), so drop absent optional fields before
 * writing. Merge-writes therefore leave fields older docs already have intact.
 */
function serializeDailyGoalsForCloud(settings: DailyGoalSettings): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    isCustomized: settings.isCustomized,
    autoTracking: settings.autoTracking,
    tagGoals: (settings.tagGoals ?? []).map(({ id, tag, target, label }) => ({
      id,
      tag,
      target,
      ...(label !== undefined ? { label } : {}),
    })),
    lastModified: Timestamp.fromDate(toDate(settings.lastModified) ?? new Date()),
  };
  if (settings.tacticsMinutes !== undefined) payload.tacticsMinutes = settings.tacticsMinutes;
  if (settings.gamesCount !== undefined) payload.gamesCount = settings.gamesCount;
  if (settings.studyMinutes !== undefined) payload.studyMinutes = settings.studyMinutes;
  return payload;
}

export function getCloudSyncStatus(): CloudSyncStatus {
  return status;
}

export function getPendingAccountSwitch(): AccountSwitchPrompt | null {
  return pendingAccountSwitch;
}

export async function acknowledgeAccountSwitch(keepSeparate = true): Promise<void> {
  if (!pendingAccountSwitch) return;
  const previousUid = pendingAccountSwitch.previousUid;
  pendingAccountSwitch = null;

  if (keepSeparate) {
    const [sessions, settings, dailyGoals] = await Promise.all([
      offlineStorage.getSessions(),
      offlineStorage.getSettings(),
      offlineStorage.getDailyGoalSettings(),
    ]);

    await offlineStorage.createAccountSnapshot(previousUid, {
      sessions,
      settings,
      dailyGoals,
    });
  }

  await Promise.all([
    offlineStorage.clearSessions(),
    offlineStorage.clearSettings(),
    offlineStorage.clearDailyGoalSettings(),
    offlineStorage.clearStatistics(),
  ]);
}

export async function stopRealtimeSync(): Promise<void> {
  stopRealtimeSyncFn?.();
  stopRealtimeSyncFn = null;
  publishStatus({
    state: 'disabled',
    currentUid: null,
    phase: null,
    processed: 0,
    total: 0,
    progressPct: 0,
    startedAt: null,
    elapsedMs: null,
    itemsPerSecond: null,
    lastBatchSize: 0,
  });
}

export async function runInitialMergeMigration(): Promise<MigrationSummary> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) {
    throw new Error('Cannot run migration without authenticated user');
  }

  const migrationStart = Date.now();
  publishStatus({
    state: 'syncing',
    currentUid: uid,
    phase: 'Loading local and cloud data',
    processed: 0,
    total: 1,
    progressPct: 0,
    startedAt: new Date(migrationStart),
    elapsedMs: 0,
    itemsPerSecond: 0,
  });

  const [cloudSessions, localSettings, cloudSettings, cloudGoals] = await Promise.all([
    fetchCloudSessions(uid),
    offlineStorage.getSettings(),
    fetchCloudSettings(uid),
    fetchCloudDailyGoals(uid),
  ]);

  const {
    nextLocal: mergedValid,
    collisionsResolved,
    localCount,
    changed: sessionsChanged,
  } = await offlineStorage.reconcileSessions((localSessions) => {
    const { merged, collisionsResolved } = mergeSessionCollections(localSessions, cloudSessions);
    const nextLocal = merged
      .map((session) => normalizeSessionForSync(session))
      .filter((session): session is TrainingSession => Boolean(session));
    return { nextLocal, collisionsResolved, localCount: localSessions.length };
  });
  if (sessionsChanged) await refreshSessionScreens();
  publishStatus({
    phase: 'Merging local and cloud sessions',
    processed: 1,
    total: Math.max(1, mergedValid.length + 1),
    ...progressMetrics(1, Math.max(1, mergedValid.length + 1), migrationStart),
  });

  let uploadedCount = 0;
  let failedUploadCount = 0;
  let processedCount = 0;
  const uploadTotal = Math.max(1, mergedValid.length);
  for (const session of mergedValid) {
    const inFlightIndex = processedCount + 1;
    publishStatus({
      phase: `Uploading merged sessions (${inFlightIndex}/${uploadTotal})`,
      processed: processedCount,
      total: uploadTotal,
      ...progressMetrics(processedCount, uploadTotal, migrationStart),
    });

    try {
      const sessionDoc = doc(await getSessionsCollection(uid), session.id.toString());
      await setDoc(sessionDoc, serializeSessionForCloud(session), { merge: true });
      uploadedCount += 1;
    } catch (error) {
      failedUploadCount += 1;
      logger.warn(`Failed uploading merged session ${session.id} to cloud`, error);
    }
    processedCount = inFlightIndex;

    publishStatus({
      phase: 'Uploading merged sessions',
      processed: processedCount,
      total: uploadTotal,
      ...progressMetrics(processedCount, uploadTotal, migrationStart),
    });
  }

  // Re-merge against the record as it stands now, not the copy read before the
  // session uploads above: those can take minutes, and anything saved meanwhile
  // (a tag, a Lichess username) would otherwise be overwritten here.
  const mergedSettings = await offlineStorage.updateSettings((currentLocalSettings) =>
    mergeSettingsForSync(currentLocalSettings ?? localSettings, cloudSettings),
  );
  if (Object.keys(mergedSettings).length > 0) {
    const settingsRef = doc(db, 'users', uid, 'settings', 'settings');
    await setDoc(settingsRef, mergedSettings, { merge: true });
  }

  const goalsToUpload = cloudGoals
    ? await adoptCloudDailyGoals(cloudGoals)
    : await offlineStorage.getDailyGoalSettings();
  if (goalsToUpload) await syncDailyGoalsToCloud(goalsToUpload);

  // Don't silently clear the error state when some uploads failed — surface it
  // so a partial migration is visible rather than reported as a clean sync.
  const uploadError =
    failedUploadCount > 0
      ? `${failedUploadCount} of ${mergedValid.length} sessions failed to upload during migration`
      : null;
  await Promise.all([
    offlineStorage.setSyncInitializedForUid(uid),
    offlineStorage.setSyncCurrentUid(uid),
    uploadError
      ? offlineStorage.setSyncLastError(uploadError)
      : offlineStorage.clearSyncLastError(),
  ]);
  if (uploadError) {
    logger.warn(uploadError);
  }

  publishStatus({
    state: uploadError ? 'error' : 'synced',
    phase: 'Migration complete',
    processed: uploadTotal,
    total: uploadTotal,
    ...progressMetrics(uploadTotal, uploadTotal, migrationStart),
    lastSyncedAt: new Date(),
    lastError: uploadError,
  });

  const summary: MigrationSummary = {
    localCount,
    cloudCount: cloudSessions.length,
    mergedCount: mergedValid.length,
    uploadedCount,
    failedUploadCount,
    downloadedCount: cloudSessions.length,
    collisionsResolved,
  };

  return summary;
}

export async function backfillMissingLocalSessionsToCloud(
  concurrency = 4,
): Promise<BackfillSummary> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) {
    return { candidateCount: 0, uploadedCount: 0, failedCount: 0 };
  }

  const [localSessions, remoteSessions] = await Promise.all([
    offlineStorage.getSessionsForSync(),
    fetchCloudSessions(uid),
  ]);
  const { sessionsToUpload } = reconcileRealtimeSnapshot(localSessions, remoteSessions);
  const { uploadedCount, failedCount } = await uploadSessionsToCloud(sessionsToUpload, {
    concurrency,
  });

  return {
    candidateCount: sessionsToUpload.length,
    uploadedCount,
    failedCount,
  };
}

export async function forceUploadAllLocalSessionsToCloud(
  options: BackfillOptions = {},
): Promise<ForceUploadSummary> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) {
    throw new Error('Cannot upload sessions without authenticated user');
  }

  const localSessions = await offlineStorage.getSessionsForSync();
  const normalizedLocal = localSessions
    .map((session) => normalizeSessionForSync(session))
    .filter((session): session is TrainingSession => Boolean(session));
  const repairStart = Date.now();
  publishStatus({
    state: 'syncing',
    currentUid: uid,
    phase: 'Repairing cloud data',
    processed: 0,
    total: normalizedLocal.length,
    progressPct: 0,
    startedAt: new Date(repairStart),
    elapsedMs: 0,
    itemsPerSecond: 0,
    lastError: null,
    latestFailure: null,
    failureSamples: [],
  });
  const { uploadedCount, failedCount, failureSamples } = await uploadSessionsToCloud(
    normalizedLocal,
    {
      ...options,
      onProgress: (progress) => {
        options.onProgress?.(progress);
        publishStatus({
          state: 'syncing',
          currentUid: uid,
          phase: 'Repairing cloud data',
          processed: progress.processed,
          total: progress.total,
          ...progressMetrics(progress.processed, Math.max(1, progress.total), repairStart),
        });
      },
    },
  );

  publishStatus({
    state: failedCount > 0 ? 'error' : 'synced',
    currentUid: uid,
    phase: failedCount > 0 ? 'Cloud repair completed with errors' : 'Cloud repair complete',
    processed: normalizedLocal.length,
    total: normalizedLocal.length,
    ...progressMetrics(normalizedLocal.length, Math.max(1, normalizedLocal.length), repairStart),
    lastSyncedAt: failedCount > 0 ? status.lastSyncedAt : new Date(),
    lastError: failedCount > 0 ? `${failedCount} sessions failed during cloud repair` : null,
    latestFailure: failedCount > 0 ? (failureSamples[0] ?? status.latestFailure ?? null) : null,
    failureSamples: failedCount > 0 ? failureSamples : [],
  });

  return {
    totalLocalCount: normalizedLocal.length,
    uploadedCount,
    failedCount,
  };
}

/**
 * Serializes the read-modify-write cycles that apply cloud data to the local
 * session store. onSnapshot can fire again before the previous run
 * finishes, and a targeted refresh
 * (`refreshSessionsFromCloud`) can land in between too. Without one queue the
 * runs interleave and the later setSessions clobbers the earlier write.
 */
let sessionStoreChain: Promise<void> = Promise.resolve();

function enqueueSessionStoreTask<T>(task: () => Promise<T>): Promise<T> {
  const result = sessionStoreChain.then(task);
  sessionStoreChain = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/**
 * Read these sessions straight from the server and adopt any copy newer than
 * the local one. Returns how many local records it replaced.
 *
 * The realtime listener is the normal way edits from another device arrive,
 * but nothing guarantees it is current at the moment a screen reads the local
 * store: a phone PWA resumed from the background shows the review queue from
 * IndexedDB straight away, while the listener's connection is still
 * re-establishing. A game reviewed on the desktop then
 * sits in the phone's queue, notes missing, as though it had never been
 * reviewed. This lets the review queue confirm its handful of games against
 * the server instead of trusting whatever snapshot last arrived. Rejects when
 * offline; callers treat it as best effort.
 */
export async function refreshSessionsFromCloud(ids: number[]): Promise<number> {
  if (ids.length === 0) return 0;
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return 0;
  const sessionsCollection = await getSessionsCollection(uid);
  const snapshots = await Promise.all(
    ids.map((id) => getDocFromServer(doc(sessionsCollection, id.toString()))),
  );
  const remoteSessions = snapshots
    .filter((snapshot) => snapshot.exists())
    .map((snapshot) =>
      deserializeSessionFromCloud({ ...snapshot.data(), id: snapshot.data()?.id ?? snapshot.id }),
    )
    .map((session) => normalizeSessionForSync(session))
    .filter((session): session is TrainingSession => Boolean(session));
  if (remoteSessions.length === 0) return 0;

  return enqueueSessionStoreTask(async () => {
    // Compare against the store as it stands now, not as it stood before the
    // network round trip: a snapshot may have applied something newer since.
    const { newer } = await offlineStorage.reconcileSessions((localSessions) => {
      const newer = selectNewerCloudCopies(localSessions, remoteSessions);
      const newerById = new Map(newer.map((session) => [session.id, session]));
      return { nextLocal: localSessions.map((s) => newerById.get(s.id) ?? s), newer };
    });
    if (newer.length === 0) return 0;
    logger.warn(
      `Review check found ${newer.length} session(s) newer in the cloud than locally; ` +
        'realtime sync had not delivered them yet',
      newer.map((session) => session.id),
    );
    await refreshSessionScreens();
    return newer.length;
  });
}

/**
 * Sync writes straight to IndexedDB, behind the query cache, which otherwise
 * treats what it has as fresh for a day. Everything shown from sessions has to
 * be told to re-read, and the stored aggregates dropped first, or they would be
 * served again unchanged.
 */
async function refreshSessionScreens(): Promise<void> {
  SessionsCache.remove();
  StatisticsCache.remove();
  WeeklyGoalCache.remove();
  await offlineStorage.clearStatistics();
  for (const key of [
    'sessions',
    'all-sessions',
    'statistics',
    'weekly-goal',
    'weekly-activity',
    'pending-review',
  ]) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}

/** Store the cloud's goals; returns this device's own if they are the later edit. */
async function adoptCloudDailyGoals(cloud: DailyGoalSettings): Promise<DailyGoalSettings | null> {
  const { changed, toUpload } = await offlineStorage.applyCloudDailyGoals(cloud);
  if (changed) void queryClient.invalidateQueries({ queryKey: ['daily-goal-settings'] });
  return toUpload;
}

export async function startRealtimeSync(): Promise<() => void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) {
    throw new Error('Cannot start sync without authenticated user');
  }

  stopRealtimeSyncFn?.();
  publishStatus({
    state: 'syncing',
    currentUid: uid,
    lastError: null,
    phase: 'Starting realtime listeners',
    processed: 0,
    total: 0,
    progressPct: 0,
    startedAt: new Date(),
    elapsedMs: 0,
    itemsPerSecond: 0,
  });

  const sessionsRef = collection(db, 'users', uid, 'trainingSessions');
  const settingsRef = doc(db, 'users', uid, 'settings', 'settings');
  const goalsRef = doc(db, 'users', uid, 'settings', 'dailyGoals');

  const applySessionsSnapshot = async (snapshot: QuerySnapshot): Promise<void> => {
    {
      const startedAt = Date.now();
      const remoteSessions = snapshot.docs
        .map((entry) =>
          deserializeSessionFromCloud({
            ...entry.data(),
            id: entry.data()?.id ?? entry.id,
          }),
        )
        .map((session) => normalizeSessionForSync(session))
        .filter((session): session is TrainingSession => Boolean(session));
      // Tombstones included: a delete whose cloud write never happened is only
      // recoverable from the local marker, and dropping it here would let the
      // cloud copy resurrect the session on the very next snapshot.
      const { nextLocal, sessionsToUpload, tombstonedIds, changed } =
        await offlineStorage.reconcileSessions((localSessions) =>
          reconcileRealtimeSnapshot(localSessions, remoteSessions),
        );
      publishStatus({
        state: 'syncing',
        phase: 'Applying latest cloud snapshot',
        processed: nextLocal.length,
        total: nextLocal.length,
        progressPct: 100,
        startedAt: new Date(startedAt),
        elapsedMs: Date.now() - startedAt,
        itemsPerSecond: null,
        lastBatchSize: nextLocal.length,
        reconciledLocalOnlyCount: sessionsToUpload.length,
      });
      if (changed) await refreshSessionScreens();
      await Promise.all([
        offlineStorage.setLastSyncedTimestamp(Date.now()),
        offlineStorage.setSyncLastSuccessAt(Date.now()),
        offlineStorage.clearSyncLastError(),
      ]);
      if (sessionsToUpload.length > 0) {
        queueMicrotask(() => {
          uploadSessionsToCloud(sessionsToUpload).then(({ uploadedCount, failedCount }) => {
            logger.info(
              `Cloud sync backfilled ${uploadedCount}/${sessionsToUpload.length} sessions the cloud was missing or behind on`,
            );
            publishStatus({ backfilledCount: uploadedCount });
            if (failedCount > 0) {
              logger.warn(
                `Cloud sync failed to backfill ${failedCount} sessions after reconciliation`,
              );
            }
          });
        });
      }
      if (tombstonedIds.length > 0) {
        logger.info(
          `Cloud sync applied ${tombstonedIds.length} tombstones from cloud snapshot`,
          tombstonedIds,
        );
      }
      const elapsedMs = Date.now() - startedAt;
      const itemsPerSecond =
        nextLocal.length > 0
          ? Number((nextLocal.length / Math.max(0.001, elapsedMs / 1000)).toFixed(2))
          : 0;
      publishStatus({
        state: 'synced',
        phase: 'Realtime sync idle',
        lastSyncedAt: new Date(),
        elapsedMs,
        itemsPerSecond,
      });
    }
  };

  const handleSessionsSnapshotError = async (error: unknown): Promise<void> => {
    const message = error instanceof Error ? error.message : 'Session sync failed';
    await offlineStorage.setSyncLastError(message);
    publishStatus({ state: 'error', lastError: message });
  };

  // Metadata changes are subscribed to only so the switch from the cached
  // snapshot to the server's one is seen even when the data is identical — the
  // duplicate merge below must not act on a stale cache. Those metadata-only
  // events carry no data, so they are not applied.
  let snapshotCount = 0;
  let duplicateMergeScheduled = false;
  const unsubscribeSessions = onSnapshot(
    query(sessionsRef),
    { includeMetadataChanges: true },
    (snapshot) => {
      snapshotCount += 1;
      const hasDataChanges = snapshotCount === 1 || snapshot.docChanges().length > 0;
      if (hasDataChanges) {
        sessionStoreChain = sessionStoreChain
          .then(() => applySessionsSnapshot(snapshot))
          .catch(handleSessionsSnapshotError);
      }
      if (!snapshot.metadata.fromCache && !duplicateMergeScheduled) {
        duplicateMergeScheduled = true;
        sessionStoreChain = sessionStoreChain.then(scheduleDuplicateLichessMerge);
      }
    },
    (error) => {
      void handleSessionsSnapshotError(error);
    },
  );

  const unsubscribeSettings = onSnapshot(
    settingsRef,
    async (snapshot) => {
      if (!snapshot.exists()) return;
      const cloudSettings = snapshot.data();
      const mergedSettings = await offlineStorage.updateSettings((localSettings) =>
        mergeSettingsForSync(localSettings ?? {}, cloudSettings),
      );

      const cloudStudyPreferences = cloudSettings?.studyPreferences as
        Record<string, unknown> | undefined;
      const mergedStudyPreferences = mergedSettings?.studyPreferences as
        Record<string, unknown> | undefined;
      const cloudTags = cloudStudyPreferences?.customTags;
      const mergedTags = mergedStudyPreferences?.customTags;
      const cloudMistakeTags = cloudStudyPreferences?.customMistakeTags;
      const mergedMistakeTags = mergedStudyPreferences?.customMistakeTags;
      const cloudTagConfigs = cloudStudyPreferences?.tagConfigs;
      const mergedTagConfigs = mergedStudyPreferences?.tagConfigs;
      // The merged document is in IndexedDB now, but the tag pickers read a
      // process-wide cache that is only ever filled on load (see
      // use-study-preferences). Announce the new document so a vocabulary
      // another device added shows up here without a reload — otherwise a
      // mistake tag created on a phone stays invisible on an open desktop tab
      // for as long as it stays open.
      window.dispatchEvent(
        new CustomEvent('cloud-sync:settings-merged', { detail: mergedSettings }),
      );

      if (
        !areSameTagSet(cloudTags, mergedTags) ||
        !areSameTagSet(cloudMistakeTags, mergedMistakeTags) ||
        !areSameTagConfigs(cloudTagConfigs, mergedTagConfigs)
      ) {
        queueMicrotask(async () => {
          try {
            await setDoc(settingsRef, mergedSettings, { merge: true });
          } catch (error) {
            logger.warn('Failed to backfill merged study tags to cloud settings', error);
          }
        });
      }
    },
    async (error) => {
      const message = error instanceof Error ? error.message : 'Settings sync failed';
      await offlineStorage.setSyncLastError(message);
      publishStatus({ state: 'error', lastError: message });
    },
  );

  const unsubscribeGoals = onSnapshot(
    goalsRef,
    async (snapshot) => {
      if (!snapshot.exists()) return;
      const payload = snapshot.data();
      // Cloud data is untrusted input: the sanitizer coerces non-finite
      // numbers to undefined and drops corrupt tag-goal entries so corruption
      // can't reach goal arithmetic. lastModified needs the Firestore
      // Timestamp-aware conversion, so it's layered on top.
      const normalizedGoals: DailyGoalSettings = {
        ...sanitizeDailyGoalSettings(payload),
        lastModified: toDate(payload.lastModified) ?? undefined,
      };
      const toUpload = await adoptCloudDailyGoals(normalizedGoals);
      if (toUpload) {
        syncDailyGoalsToCloud(toUpload).catch((error) => {
          logger.warn('Failed to upload daily goals the cloud was behind on', error);
        });
      }
    },
    async (error) => {
      const message = error instanceof Error ? error.message : 'Daily goals sync failed';
      await offlineStorage.setSyncLastError(message);
      publishStatus({ state: 'error', lastError: message });
    },
  );

  const unsubscribeRepertoires = onSnapshot(
    query(repertoiresCollection(uid)),
    async (snapshot) => {
      const remoteRepertoires = snapshot.docs.map((entry) =>
        deserializeRepertoireFromCloud({ ...entry.data(), id: entry.data()?.id ?? entry.id }),
      );
      const { repertoiresToUpload, changed } = await offlineStorage.reconcileOpeningRepertoires(
        (localRepertoires) => reconcileRepertoireSnapshot(localRepertoires, remoteRepertoires),
      );
      // The openings page holds repertoires in memory while it is open.
      if (changed) window.dispatchEvent(new Event(REPERTOIRES_UPDATED_EVENT));
      // Through the queue, since the usual reason to be ahead of a snapshot is a
      // drill in progress, whose next moves should share the upload.
      for (const { id } of repertoiresToUpload) repertoireUploads.schedule(id);
    },
    async (error) => {
      // Keep repertoire sync failures isolated from the primary session status.
      const message = error instanceof Error ? error.message : 'Repertoire sync failed';
      logger.warn('Cloud repertoire sync error:', message);
    },
  );

  const unsubscribeCampaign = onSnapshot(
    query(campaignAttemptsCollection(uid)),
    async (snapshot) => {
      const remote: CampaignAttempt[] = [];
      for (const entry of snapshot.docs) {
        const attempt = normalizeAttempt({ ...entry.data(), id: entry.data()?.id ?? entry.id });
        if (attempt) remote.push(attempt);
        else logger.warn(`Ignoring invalid cloud campaign attempt ${entry.id}`);
      }
      const local = await offlineStorage.getCampaignAttempts();
      const { missingLocally, missingRemotely } = reconcileAttempts(local, remote);
      if (missingLocally.length > 0) {
        await offlineStorage.putCampaignAttempts(missingLocally);
        queryClient.invalidateQueries({ queryKey: ['campaign-attempts'] });
      }
      if (missingRemotely.length > 0) {
        queueMicrotask(() => {
          for (const attempt of missingRemotely) {
            upsertCampaignAttemptToCloud(attempt).catch((error) => {
              logger.warn(`Failed to backfill campaign attempt ${attempt.id} to cloud`, error);
            });
          }
        });
      }
    },
    (error) => {
      // Keep campaign sync failures isolated from the primary session status.
      const message = error instanceof Error ? error.message : 'Campaign sync failed';
      logger.warn('Cloud campaign sync error:', message);
    },
  );

  const unsubscribeSessionsReplaced = sessionEvents.on('sessionsReplaced', () => {
    queueMicrotask(() => {
      backfillMissingLocalSessionsToCloud()
        .then(({ candidateCount, uploadedCount, failedCount }) => {
          if (candidateCount === 0) return;
          logger.info(
            `Cloud sync backfilled ${uploadedCount}/${candidateCount} sessions after a local bulk replace`,
          );
          publishStatus({ backfilledCount: uploadedCount });
          if (failedCount > 0) {
            logger.warn(
              `Cloud sync failed to backfill ${failedCount} local sessions after a local bulk replace`,
            );
          }
        })
        .catch((error) => {
          logger.warn('Cloud sync bulk-replace backfill failed:', error);
        });
    });
  });

  queueMicrotask(() => {
    backfillMissingLocalSessionsToCloud()
      .then(({ candidateCount, uploadedCount, failedCount }) => {
        if (candidateCount === 0) return;
        logger.info(
          `Cloud sync startup backfill uploaded ${uploadedCount}/${candidateCount} sessions the cloud was missing or behind on`,
        );
        publishStatus({ backfilledCount: uploadedCount });
        if (failedCount > 0) {
          logger.warn(`Cloud sync startup backfill failed for ${failedCount} sessions`);
        }
      })
      .catch((error) => {
        logger.warn('Cloud sync startup backfill failed:', error);
      });
  });

  stopRealtimeSyncFn = () => {
    unsubscribeSessions();
    unsubscribeSettings();
    unsubscribeGoals();
    unsubscribeRepertoires();
    unsubscribeCampaign();
    unsubscribeSessionsReplaced();
  };

  return stopRealtimeSyncFn;
}

/**
 * Fold duplicate Lichess game copies left by older imports into one session
 * (see lichess-duplicates). Runs once per sync start, after the first snapshot
 * from the server has been applied, so it sees every copy and every delete the
 * other devices made. It is idempotent and a no-op once no duplicates remain.
 * Loaded lazily: the merge module depends on the data layer, which depends on
 * this one.
 */
function scheduleDuplicateLichessMerge(): void {
  void import('../lichess-duplicates')
    .then(({ mergeDuplicateLichessGames }) => mergeDuplicateLichessGames())
    .then(({ gamesMerged }) => {
      if (gamesMerged > 0) {
        void queryClient.invalidateQueries({ queryKey: ['statistics'] });
      }
    })
    .catch((error) => {
      logger.error('Merging duplicate Lichess games failed', error);
    });
}

export async function initializeCloudSyncForCurrentUser(): Promise<MigrationSummary | null> {
  await ensureFirebase();
  const user = auth.currentUser;

  if (!user || user.isAnonymous) {
    await stopRealtimeSync();
    return null;
  }

  publishStatus({ state: 'initializing', currentUid: user.uid, lastError: null });

  const previousUid = await offlineStorage.getSyncCurrentUid();
  if (previousUid && previousUid !== user.uid) {
    pendingAccountSwitch = { previousUid, nextUid: user.uid };
    publishStatus({
      state: 'error',
      lastError: 'Account switch detected. Confirm before syncing.',
    });
    return null;
  }

  let migrationSummary: MigrationSummary | null = null;
  if (!(await offlineStorage.getSyncInitializedForUid(user.uid))) {
    migrationSummary = await runInitialMergeMigration();
  } else {
    await offlineStorage.setSyncCurrentUid(user.uid);
  }

  await startRealtimeSync();
  return migrationSummary;
}

export async function upsertSessionToCloud(session: TrainingSession): Promise<void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return;
  const sessionDoc = doc(await getSessionsCollection(uid), session.id.toString());
  await setDoc(sessionDoc, serializeSessionForCloud(session), { merge: true });
}

/**
 * Write a session to the cloud only if no document with its id exists yet —
 * tombstones included. Lichess imports go through here: their ids come from
 * the game, so a device whose local copy had not caught up yet (the import poll
 * can run before the first cloud snapshot lands) produces the same id as the
 * original import. A plain merge-write would then overwrite the copy another
 * device already reviewed or archived with a fresh `needsReview: true`, and the
 * game would be back in every device's review queue. The transaction reads from
 * the server, so an offline device skips the write instead of trusting a stale
 * cache; snapshot reconciliation uploads the session later if it is still
 * missing. Returns whether it wrote.
 */
export async function createSessionInCloudIfAbsent(session: TrainingSession): Promise<boolean> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return false;
  const sessionDoc = doc(await getSessionsCollection(uid), session.id.toString());
  return runTransaction(db, async (transaction) => {
    const existing = await transaction.get(sessionDoc);
    if (existing.exists()) return false;
    transaction.set(sessionDoc, serializeSessionForCloud(session));
    return true;
  });
}

export async function markSessionDeletedInCloud(id: number): Promise<void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return;
  const deletedAt = new Date();
  const sessionDoc = doc(await getSessionsCollection(uid), id.toString());
  await setDoc(
    sessionDoc,
    {
      id,
      deletedAt: Timestamp.fromDate(deletedAt),
      updatedAt: Timestamp.fromDate(deletedAt),
    },
    { merge: true },
  );
}

export async function syncSettingsToCloud(settings: Record<string, unknown>): Promise<void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return;
  const settingsRef = doc(db, 'users', uid, 'settings', 'settings');
  await setDoc(settingsRef, settings, { merge: true });
}

export async function syncDailyGoalsToCloud(settings: DailyGoalSettings): Promise<void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return;
  const goalsRef = doc(db, 'users', uid, 'settings', 'dailyGoals');
  await setDoc(goalsRef, serializeDailyGoalsForCloud(settings), { merge: true });
}

function campaignAttemptsCollection(uid: string) {
  return collection(db, 'users', uid, 'campaignAttempts');
}

export async function upsertCampaignAttemptToCloud(attempt: CampaignAttempt): Promise<void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return;
  await setDoc(doc(campaignAttemptsCollection(uid), attempt.id), attempt);
}

function repertoiresCollection(uid: string) {
  return collection(db, 'users', uid, 'openingRepertoires');
}

const REPERTOIRE_UPLOAD_DELAY_MS = 5_000;

/**
 * Each upload sends the whole repertoire, and a drill saves after every move.
 */
export const repertoireUploads = createUploadQueue(async (id) => {
  const repertoire = await offlineStorage.getOpeningRepertoire(id);
  if (repertoire) await upsertRepertoireToCloud(repertoire);
}, REPERTOIRE_UPLOAD_DELAY_MS);

// A hidden page may be suspended or closed without further notice.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') repertoireUploads.flush();
});

async function upsertRepertoireToCloud(repertoire: OpeningRepertoire): Promise<void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return;
  const ref = doc(repertoiresCollection(uid), repertoire.id);
  await setDoc(ref, serializeRepertoireForCloud(repertoire), { merge: true });
}

export async function markRepertoireDeletedInCloud(id: string): Promise<void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return;
  const nowIso = new Date().toISOString();
  const ref = doc(repertoiresCollection(uid), id);
  await setDoc(ref, { id, deletedAt: nowIso, updatedAt: nowIso }, { merge: true });
}

async function fetchCloudRepertoires(uid: string): Promise<OpeningRepertoire[]> {
  const snapshot = await getDocs(query(repertoiresCollection(uid)));
  return snapshot.docs.map((item) =>
    deserializeRepertoireFromCloud({ ...item.data(), id: item.data()?.id ?? item.id }),
  );
}

export async function fetchSessionsFromCloudForVerification(): Promise<TrainingSession[]> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return [];
  return fetchCloudSessions(uid);
}

export async function hardDeleteSessionFromCloud(id: number): Promise<void> {
  await ensureFirebase();
  const uid = resolveUid();
  if (!uid) return;
  const sessionDoc = doc(await getSessionsCollection(uid), id.toString());
  await deleteDoc(sessionDoc);
}
