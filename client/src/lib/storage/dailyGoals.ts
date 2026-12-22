import { withStores } from './transaction';
import type { DailyGoalSettings } from '@shared/schema';
import { areDailyGoalsEquivalent, sanitizeDailyGoalSettings } from '../daily-goals-model';
import { logger } from '../logger';

const GOALS = 'daily_goals';

export async function getDailyGoalSettings(): Promise<DailyGoalSettings | null> {
  return withStores([GOALS] as const, 'readonly', async ({ daily_goals }) => {
    const res = await daily_goals.get('current');
    if (!res) return null;
    // Persisted records are untrusted input: heal corruption on read so it
    // can't propagate into goal arithmetic or the sync engine.
    return sanitizeDailyGoalSettings(res);
  });
}

/**
 * Save goals edited on this device, stamped as modified now. Returns them with
 * that stamp: it is what the cloud copy must carry too, or this device would
 * keep seeing its own upload as older than what it stored.
 */
export async function setDailyGoalSettings(
  settings: DailyGoalSettings,
): Promise<DailyGoalSettings> {
  logger.debug('Saving daily goals', settings);
  const lastModified = new Date();
  await withStores([GOALS] as const, 'readwrite', async ({ daily_goals }) => {
    await daily_goals.put({
      id: 'current',
      ...settings,
      lastModified: lastModified.toISOString(),
    });
  });
  return { ...settings, lastModified };
}

function modifiedAt(settings: DailyGoalSettings): number {
  const parsed = settings.lastModified ? new Date(settings.lastModified).getTime() : Number.NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Adopt the cloud's goals unless this device has a later edit, compared and
 * written in one transaction. `changed` says the stored goals now read
 * differently; `toUpload` is the later local edit the cloud still lacks.
 */
export async function applyCloudDailyGoals(
  cloud: DailyGoalSettings,
): Promise<{ changed: boolean; toUpload: DailyGoalSettings | null }> {
  return withStores([GOALS] as const, 'readwrite', async ({ daily_goals }) => {
    const raw = await daily_goals.get('current');
    const local = raw ? sanitizeDailyGoalSettings(raw) : null;
    const equivalent = areDailyGoalsEquivalent(local, cloud);
    if (local && !equivalent && modifiedAt(local) > modifiedAt(cloud)) {
      return { changed: false, toUpload: local };
    }
    // Keep the cloud's own timestamp. Stamping "now" would make a copy that was
    // merely received look like an edit, and outrank a real one made elsewhere.
    const { lastModified, ...goals } = cloud;
    await daily_goals.put({
      id: 'current',
      ...goals,
      ...(lastModified ? { lastModified: new Date(lastModified).toISOString() } : {}),
    });
    return { changed: !equivalent, toUpload: null };
  });
}

export async function clearDailyGoalSettings(): Promise<void> {
  await withStores([GOALS] as const, 'readwrite', async ({ daily_goals }) => {
    await daily_goals.delete('current');
  });
}
