import { cn } from '@/lib/utils';
import { getThemeLabel } from '@/lib/focus/themes';
import {
  accuracy,
  MIN_MIXED_SAMPLE,
  type ThemeRecord,
  type ThemeTally,
} from '@/lib/campaign/theme-record';

function pct(tally: ThemeTally): string {
  const share = accuracy(tally);
  return share === null ? '—' : `${Math.round(share * 100)}%`;
}

function barColor(share: number): string {
  if (share >= 0.8) return 'bg-green-500';
  if (share >= 0.6) return 'bg-amber-400';
  return 'bg-red-500';
}

/**
 * Themes with how often you solve them cleanly in mixes, weakest first, and how
 * you do when told the theme for comparison. Themes with too few mixed puzzles
 * are dimmed: the share is shown but isn't called a strength or weakness.
 */
export function ThemeRecordList({
  records,
  thisRun,
}: {
  records: ThemeRecord[];
  /** A just-finished run's per-theme tallies, shown beside the all-time figures. */
  thisRun?: Record<string, ThemeTally>;
}) {
  const reliable = records.filter((r) => r.mixed.attempted >= MIN_MIXED_SAMPLE);
  const weakest = reliable.length >= 2 ? reliable[0].theme : null;
  const strongest = reliable.length >= 2 ? reliable[reliable.length - 1].theme : null;
  return (
    <ul className="space-y-2.5">
      {records.map((record) => {
        const share = accuracy(record.mixed) ?? 0;
        const thin = record.mixed.attempted < MIN_MIXED_SAMPLE;
        const run = thisRun?.[record.theme];
        return (
          <li key={record.theme} className={cn('text-sm', thin && 'opacity-60')}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 font-medium text-gray-900">
                {getThemeLabel(record.theme)}
                {record.theme === weakest && (
                  <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                    weakest
                  </span>
                )}
                {record.theme === strongest && (
                  <span className="ml-2 rounded bg-green-50 px-1.5 py-0.5 text-[11px] font-medium text-green-700">
                    strongest
                  </span>
                )}
              </span>
              <span className="shrink-0 tabular-nums text-gray-700">
                <strong>{pct(record.mixed)}</strong>
                <span className="text-gray-500"> of {record.mixed.attempted}</span>
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className={cn('h-full rounded-full', barColor(share))}
                style={{ width: `${Math.round(share * 100)}%` }}
              />
            </div>
            {(run || record.told.attempted > 0) && (
              <p className="mt-0.5 text-xs text-gray-500">
                {run && (
                  <span className="font-medium text-gray-700">
                    This run {run.clean}/{run.attempted}
                  </span>
                )}
                {run && record.told.attempted > 0 && ' · '}
                {record.told.attempted > 0 &&
                  `${pct(record.told)} when told the theme (${record.told.attempted} puzzles)`}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
