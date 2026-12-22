import type { OpeningMoveStats, OpeningRepertoire } from './types';

// Two copies of the *same* repertoire (one per device, or one in an open tab and
// one in storage) are combined here. For grafting an imported PGN onto an
// existing repertoire see `merge.ts`.

/** Persisted timestamps are untrusted: anything unparseable ranks as oldest. */
function time(value: string | undefined): number {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

function mergeMoveStats(base: OpeningMoveStats, other: OpeningMoveStats): OpeningMoveStats {
  // Drill results travel together: the scheduler derives them from one another,
  // so mixing fields of two reviews would produce a schedule nobody earned.
  const drilled = time(other.lastSeenAt) > time(base.lastSeenAt) ? other : base;
  // Pausing a line is not a review, so it carries its own timestamp.
  const flagged = time(other.disabledChangedAt) > time(base.disabledChangedAt) ? other : base;
  if (drilled === flagged) return drilled;
  const { disabled: _disabled, disabledChangedAt: _changedAt, ...review } = drilled;
  return {
    ...review,
    ...(flagged.disabled !== undefined ? { disabled: flagged.disabled } : {}),
    ...(flagged.disabledChangedAt ? { disabledChangedAt: flagged.disabledChangedAt } : {}),
  };
}

function pickTree(base: OpeningRepertoire, other: OpeningRepertoire): OpeningRepertoire {
  // A tree that arrived unreadable comes through empty. However recent, it must
  // not replace a good one.
  const hasTree = (copy: OpeningRepertoire) => Boolean(copy.nodes[copy.rootNodeId]);
  if (!hasTree(other)) return base;
  if (!hasTree(base)) return other;
  return time(other.nodesUpdatedAt) > time(base.nodesUpdatedAt) ? other : base;
}

/**
 * Combine two copies of one repertoire without losing drill progress from
 * either: each move keeps its most recent review. `base` supplies the name and
 * side and wins every tie.
 *
 * The move tree is taken whole from the copy whose tree was edited last
 * (`nodesUpdatedAt`), so drilling, which leaves the tree alone, can neither
 * bring back a line deleted elsewhere nor drop one imported elsewhere. Progress
 * for moves missing from that tree is dropped with them.
 */
export function mergeRepertoireCopies(
  base: OpeningRepertoire,
  other: OpeningRepertoire,
): OpeningRepertoire {
  const tree = pickTree(base, other);
  const stats: Record<string, OpeningMoveStats> = {};
  for (const id of Object.keys({ ...base.stats, ...other.stats })) {
    if (!tree.nodes[id]) continue;
    const baseStat = base.stats[id];
    const otherStat = other.stats[id];
    stats[id] = baseStat && otherStat ? mergeMoveStats(baseStat, otherStat) : baseStat || otherStat;
  }
  return {
    ...base,
    rootNodeId: tree.rootNodeId,
    nodes: tree.nodes,
    ...(tree.nodesUpdatedAt ? { nodesUpdatedAt: tree.nodesUpdatedAt } : {}),
    stats,
    updatedAt: time(other.updatedAt) > time(base.updatedAt) ? other.updatedAt : base.updatedAt,
  };
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  // A key set to undefined equals a missing one: JSON drops it on the way to
  // the cloud, and that must not read as a difference.
  for (const key of Object.keys({ ...left, ...right })) {
    if (!sameValue(left[key], right[key])) return false;
  }
  return true;
}

/** True when both copies hold the same data, whatever their key order. */
export function sameRepertoire(a: OpeningRepertoire, b: OpeningRepertoire): boolean {
  return sameValue(a, b);
}
