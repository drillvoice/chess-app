import type { CampaignAttempt } from './attempts';
import {
  CAMPAIGN,
  chapterNodesInOrder,
  SET_SIZE,
  type CampaignChapter,
  type CampaignNode,
} from './chapters';
import { placementNodeId, placementRoundPassed } from './placement';
import { BOSS_CLEAR_STARS, CLEAR_STARS, starsFor, trialPace, type Stars } from './trial-rules';

export { SET_SIZE };

/**
 * A chapter's nodes are played in sets of SET_SIZE themes. A set is passed once
 * every node in it is cleared AND it averages SET_STARS_PER_NODE stars, so you
 * master a few themes before going broader. The average lets a strong node
 * carry a weak one (★★★ + ★★ + ★ passes). Passing a set opens its mini-boss
 * (a mix of the set's themes); beating that opens the next set.
 */
export const SET_STARS_PER_NODE = 2;

/** The set holding a chapter back: what it still needs before the next set opens. */
export interface SetGate {
  nodeIds: string[];
  stars: number;
  starsNeeded: number;
  /** Nodes in the set without a clear yet. */
  uncleared: number;
  /** Set once the set itself is passed: the mini-boss still to beat. */
  miniBossId: string | null;
}

export interface NodeProgress {
  bestStars: Stars;
  /** Best pace (clean solves per PACE_WINDOW_MS); see trialPace. */
  bestPace: number | null;
  /** Most clean solves in one trial. */
  bestClean: number;
  /** Fastest time to the full target, if ever reached. */
  bestCompletedMs: number | null;
  attempts: number;
  lastPlayedAt: string | null;
}

export type NodeStatus = 'locked' | 'open' | 'cleared';

export interface ChapterProgress {
  chapter: CampaignChapter;
  unlocked: boolean;
  /** Status per node id, including the boss. */
  status: Record<string, NodeStatus>;
  clearedCount: number;
  bossBeaten: boolean;
  /** The first set not yet passed, or null once every set is (the boss is then open). */
  gate: SetGate | null;
  /** Opened past by the placement test: playable, but not needed to progress. */
  skippedByPlacement: boolean;
  /** Nodes cleared and in total, mini-bosses included (the boss is counted apart). */
  totalCount: number;
  /** Stars earned out of the chapter's maximum (3 per node, bosses included). */
  stars: number;
  maxStars: number;
}

const EMPTY: NodeProgress = {
  bestStars: 0,
  bestPace: null,
  bestClean: 0,
  bestCompletedMs: null,
  attempts: 0,
  lastPlayedAt: null,
};

export function summarizeAttempts(attempts: CampaignAttempt[]): Map<string, NodeProgress> {
  const byNode = new Map<string, NodeProgress>();
  for (const attempt of attempts) {
    const prev = byNode.get(attempt.nodeId) ?? EMPTY;
    const stars = starsFor(attempt);
    const pace = trialPace(attempt);
    byNode.set(attempt.nodeId, {
      bestStars: Math.max(prev.bestStars, stars) as Stars,
      bestPace: prev.bestPace === null ? pace : Math.max(prev.bestPace, pace),
      bestClean: Math.max(prev.bestClean, attempt.clean),
      bestCompletedMs:
        attempt.completedMs === null
          ? prev.bestCompletedMs
          : Math.min(prev.bestCompletedMs ?? Infinity, attempt.completedMs),
      attempts: prev.attempts + 1,
      lastPlayedAt:
        prev.lastPlayedAt === null || attempt.startedAt > prev.lastPlayedAt
          ? attempt.startedAt
          : prev.lastPlayedAt,
    });
  }
  return byNode;
}

export function nodeProgress(progress: Map<string, NodeProgress>, nodeId: string): NodeProgress {
  return progress.get(nodeId) ?? EMPTY;
}

export function isNodeCleared(node: CampaignNode, p: NodeProgress): boolean {
  return p.bestStars >= (node.kind === 'boss' ? BOSS_CLEAR_STARS : CLEAR_STARS);
}

/**
 * Unlocks: chapter 1 is always open; each later chapter opens when the previous
 * boss is beaten. Within a chapter, sets open one at a time (see SET_SIZE), each
 * behind the previous set's mini-boss; a node that already has a clear stays
 * playable even if its set is closed (e.g. after a rule change). The boss opens
 * once every set and mini-boss is passed.
 *
 * Mini-bosses arrived after people had already moved past some sets, so one is
 * waived when anything after it in the chapter has been played: that player
 * reached the later set under the old rules, and it shouldn't lock again.
 */
export function campaignProgress(progress: Map<string, NodeProgress>): ChapterProgress[] {
  const { passedThrough } = placementSummary(progress);
  const result: ChapterProgress[] = [];
  let previousBossBeaten = true;
  CAMPAIGN.forEach((chapter, chapterIndex) => {
    // Passing placement round k opens every chapter up to k + 1.
    const unlocked: boolean = previousBossBeaten || chapterIndex <= passedThrough + 1;
    const ordered = chapterNodesInOrder(chapter);
    const played = (n: CampaignNode) => nodeProgress(progress, n.id).attempts > 0;
    const playedAfter = (n: CampaignNode) => ordered.slice(ordered.indexOf(n) + 1).some(played);
    const cleared = (n: CampaignNode) => isNodeCleared(n, nodeProgress(progress, n.id));
    const status: Record<string, NodeStatus> = {};
    let gate: SetGate | null = null;
    for (const set of chapter.sets) {
      const setOpen = unlocked && gate === null;
      for (const n of set.nodes) {
        status[n.id] = !unlocked ? 'locked' : cleared(n) ? 'cleared' : setOpen ? 'open' : 'locked';
      }
      const mix = set.mix;
      if (!setOpen) {
        if (mix) status[mix.id] = unlocked && cleared(mix) ? 'cleared' : 'locked';
        continue;
      }
      const nodeIds = set.nodes.map((n) => n.id);
      const stars = set.nodes.reduce((sum, n) => sum + nodeProgress(progress, n.id).bestStars, 0);
      const starsNeeded = set.nodes.length * SET_STARS_PER_NODE;
      const uncleared = set.nodes.filter((n) => status[n.id] !== 'cleared').length;
      const setPassed = uncleared === 0 && stars >= starsNeeded;
      if (mix) status[mix.id] = cleared(mix) ? 'cleared' : setPassed ? 'open' : 'locked';
      if (!setPassed) {
        gate = { nodeIds, stars, starsNeeded, uncleared, miniBossId: null };
      } else if (mix && !cleared(mix) && !playedAfter(mix)) {
        gate = { nodeIds, stars, starsNeeded, uncleared, miniBossId: mix.id };
      }
    }
    const bossBeaten: boolean = unlocked && cleared(chapter.boss);
    status[chapter.boss.id] = bossBeaten
      ? 'cleared'
      : unlocked && gate === null
        ? 'open'
        : 'locked';

    const playable = ordered.filter((n) => n !== chapter.boss);
    result.push({
      chapter,
      unlocked,
      status,
      clearedCount: playable.filter(cleared).length,
      totalCount: playable.length,
      bossBeaten,
      gate: unlocked ? gate : null,
      skippedByPlacement: chapterIndex <= passedThrough && !bossBeaten,
      stars: unlocked
        ? ordered.reduce((sum, n) => sum + nodeProgress(progress, n.id).bestStars, 0)
        : 0,
      maxStars: ordered.length * 3,
    });
    previousBossBeaten = bossBeaten;
  });
  return result;
}

/** The chapter to show first: the furthest one unlocked. */
export function currentChapterId(chapters: ChapterProgress[]): string {
  const unlocked = chapters.filter((c) => c.unlocked);
  return (unlocked[unlocked.length - 1] ?? chapters[0]).chapter.id;
}

export interface PlacementSummary {
  /** Whether any placement round has been played. */
  taken: boolean;
  /** Index of the highest chapter whose round was passed (-1 if none). */
  passedThrough: number;
}

export function placementSummary(progress: Map<string, NodeProgress>): PlacementSummary {
  let taken = false;
  let passedThrough = -1;
  CAMPAIGN.forEach((chapter, i) => {
    const round = progress.get(placementNodeId(chapter.id));
    if (!round) return;
    taken = true;
    if (placementRoundPassed(round.bestClean)) passedThrough = Math.max(passedThrough, i);
  });
  return { taken, passedThrough };
}
