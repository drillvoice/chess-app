import type { CampaignAttempt } from './attempts';
import { findNode } from './chapters';

/** Puzzles played and solved cleanly, for one theme. */
export interface ThemeTally {
  attempted: number;
  clean: number;
}

/** A mixed trial's puzzles split by the theme each was drawn for. */
export type ThemeTallies = Record<string, ThemeTally>;

/** Everything played in one theme across every campaign trial. */
export interface ThemeRecord {
  theme: string;
  /** In mixed trials (mini-bosses and bosses), where you aren't told the theme. */
  mixed: ThemeTally;
  /** Mixed trials that included at least one puzzle of this theme. */
  mixedRuns: number;
  /** In the theme's own trials, where you know what to look for. */
  told: ThemeTally;
}

/** Fewer mixed puzzles than this and a theme's share is too noisy to call a strength or weakness. */
export const MIN_MIXED_SAMPLE = 5;

/** Count one finished puzzle into a run's per-theme tallies. */
export function addToTallies(tallies: ThemeTallies, theme: string, clean: boolean): ThemeTallies {
  const prev = tallies[theme] ?? { attempted: 0, clean: 0 };
  return {
    ...tallies,
    [theme]: { attempted: prev.attempted + 1, clean: prev.clean + (clean ? 1 : 0) },
  };
}

/**
 * Validate per-theme tallies read from storage or the cloud. Only the node's own
 * themes are kept, counts must be finite whole numbers, clean can't exceed
 * attempted, and together they can't exceed the attempt's total. Returns null
 * when nothing trustworthy is left, so the caller omits the field.
 */
export function normalizeTallies(
  raw: unknown,
  themes: readonly string[],
  attempted: number,
): ThemeTallies | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: ThemeTallies = {};
  let total = 0;
  for (const theme of themes) {
    const entry = (raw as Record<string, unknown>)[theme] as Partial<ThemeTally> | undefined;
    if (!entry || typeof entry !== 'object') continue;
    const a = entry.attempted;
    const c = entry.clean;
    if (typeof a !== 'number' || typeof c !== 'number') continue;
    if (!Number.isInteger(a) || !Number.isInteger(c) || a < 1 || c < 0) continue;
    out[theme] = { attempted: a, clean: Math.min(c, a) };
    total += a;
  }
  if (total === 0 || total > attempted) return null;
  return out;
}

/** Share solved cleanly, or null with nothing played. */
export function accuracy(tally: ThemeTally): number | null {
  return tally.attempted > 0 ? tally.clean / tally.attempted : null;
}

/**
 * Per-theme record across every campaign attempt: how you do on each theme when
 * it's mixed in with others (from mini-boss and boss runs) next to how you do
 * when you're told the theme (from its own trials). The gap between the two is
 * how much spotting the idea costs you. Sorted weakest first in mixed play;
 * themes never met in a mix come last.
 */
export function themeRecords(attempts: CampaignAttempt[]): ThemeRecord[] {
  const byTheme = new Map<string, ThemeRecord>();
  const get = (theme: string) => {
    let record = byTheme.get(theme);
    if (!record) {
      record = {
        theme,
        mixed: { attempted: 0, clean: 0 },
        mixedRuns: 0,
        told: { attempted: 0, clean: 0 },
      };
      byTheme.set(theme, record);
    }
    return record;
  };
  for (const attempt of attempts) {
    if (attempt.byTheme) {
      for (const [theme, tally] of Object.entries(attempt.byTheme)) {
        const record = get(theme);
        record.mixed.attempted += tally.attempted;
        record.mixed.clean += tally.clean;
        record.mixedRuns += 1;
      }
      continue;
    }
    const node = findNode(attempt.nodeId)?.node;
    if (!node || node.themes.length !== 1) continue;
    const record = get(node.themes[0]);
    record.told.attempted += attempt.attempted;
    record.told.clean += attempt.clean;
  }
  return Array.from(byTheme.values())
    .filter((r) => r.mixed.attempted > 0)
    .sort(
      (a, b) =>
        (accuracy(a.mixed) ?? 0) - (accuracy(b.mixed) ?? 0) ||
        b.mixed.attempted - a.mixed.attempted,
    );
}
