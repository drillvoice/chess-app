import { getLevel, getThemeLabel } from '../focus/themes';

/**
 * The campaign: five chapters, one per fixed Lichess rating band. Each chapter
 * revisits every theme introduced so far at its new band, introduces a few new
 * ones, finishes with the broad phase themes (Opening / Middlegame / Endgame)
 * as a stepping stone, and ends with a mixed-theme boss. Nodes are played in
 * sets of SET_SIZE; each set of motif themes ends with a mini-boss that mixes
 * just those themes, a halfway step between "I know it's a fork" and the
 * chapter boss's "it could be anything".
 *
 * `title`, `intro` and the boss's `name` / `intro` are plain descriptions for
 * now; they are the hooks a story can be written into later without touching
 * node ids (which progress is keyed on, so they must never change).
 */

export type NodeKind = 'trial' | 'phase' | 'mix' | 'boss';

/** Nodes per set: a set must be passed before the next one opens (see progress.ts). */
export const SET_SIZE = 3;
/** A set gets a mini-boss only when it has at least this many motif (non-phase) themes. */
const MIX_MIN_THEMES = 2;

export interface CampaignNode {
  /**
   * Stable id, `${chapterId}:${theme}`, `${chapterId}:mix:${themes joined by +}` or
   * `${chapterId}:boss`. Progress is keyed on it.
   */
  id: string;
  chapterId: string;
  kind: NodeKind;
  /** Lichess themes the puzzles are drawn from (several for a mini-boss or boss). */
  themes: string[];
  title: string;
  /** Shown before the trial starts (mini-bosses and bosses). */
  intro?: string;
}

/** A set of nodes and the mini-boss (if any) that must be beaten after it. */
export interface CampaignSet {
  nodes: CampaignNode[];
  mix: CampaignNode | null;
}

export interface CampaignChapter {
  id: string;
  number: number;
  title: string;
  intro: string;
  /** A fixed level key from FOCUS_LEVELS; campaign trials never use relative levels. */
  levelKey: string;
  /** Regular and phase nodes in unlock order; mini-bosses and the boss are separate. */
  nodes: CampaignNode[];
  /** `nodes` split into sets of SET_SIZE, each with its mini-boss. */
  sets: CampaignSet[];
  /**
   * Earlier themes that are *not* revisited here because Lichess has too few
   * puzzles for them at this band (see THEME_GAPS). They may return in a later
   * chapter if Lichess has enough there.
   */
  skippedThemes: string[];
  boss: CampaignNode & { name: string; intro: string };
}

interface ChapterSpec {
  id: string;
  title: string;
  intro: string;
  levelKey: string;
  /** Themes first met in this chapter, in the order they unlock. */
  newThemes: string[];
  bossName: string;
  bossIntro: string;
}

/**
 * Chapters (by id) whose rating band Lichess can't genuinely serve for a theme.
 * Lichess falls back to neighbouring difficulty buckets when a theme runs thin,
 * so asking for e.g. back-rank mates at "harder" quietly returns ~1600 puzzles
 * under an "Advanced (~1800)" label. A theme is not revisited (nor mixed into
 * the boss) in a chapter listed here. Gaps needn't be contiguous: a theme can
 * be thin at one band and plentiful at the next, and then it simply skips one.
 *
 * Measured against the live API (Nov 2026) by pooling 2–4 anonymous 50-puzzle
 * batches per theme and band. Most themes come back at a median of ~1400
 * (normal), ~1750 (harder) and ~2000 (hardest); a band is a gap when the median
 * falls under 1275 / 1650 / 1900 respectively. Themes Lichess has truly run
 * out of show it plainly: back-rank and smothered mates return ~1630 at both
 * harder and hardest, with a tenth of them under ~1450. Re-measure before
 * changing; a skipped node simply stops appearing, so old attempts on it are
 * harmless.
 */
export const THEME_GAPS: Partial<Record<string, string[]>> = {
  mateIn1: ['expert'], // hardest ~1640
  backRankMate: ['advanced', 'expert'], // harder ~1630, hardest ~1620
  promotion: ['advanced'], // harder ~1640; hardest ~1990
  smotheredMate: ['intermediate', 'advanced', 'expert'], // ~1260 / ~1620 / ~1640
  sacrifice: ['advanced'], // harder ~1630; hardest ~2180
  mateIn3: ['advanced'], // harder ~1630; hardest ~2030
  rookEndgame: ['advanced'], // harder ~1610; hardest ~1990
};

/** Broad themes played just before each boss. */
const PHASE_THEMES = ['opening', 'middlegame', 'endgame'];

const SPECS: ChapterSpec[] = [
  {
    id: 'beginner',
    title: 'Beginner',
    intro: 'The building blocks: loose pieces, simple mates and the classic double attacks.',
    levelKey: 'fixed-easiest',
    newThemes: [
      'hangingPiece',
      'mateIn1',
      'fork',
      'pin',
      'backRankMate',
      'skewer',
      'discoveredAttack',
      'promotion',
      'mateIn2',
    ],
    bossName: 'Beginner boss',
    bossIntro: 'A mix of every Beginner theme. You won’t be told which one each puzzle is.',
  },
  {
    id: 'easy',
    title: 'Easy',
    intro: 'Everything from Beginner a step harder, plus trapped pieces and removing defenders.',
    levelKey: 'fixed-easier',
    newThemes: [
      'trappedPiece',
      'capturingDefender',
      'doubleCheck',
      'advancedPawn',
      'smotheredMate',
      'pawnEndgame',
    ],
    bossName: 'Easy boss',
    bossIntro: 'A mix of every theme so far, at the Easy band.',
  },
  {
    id: 'intermediate',
    title: 'Intermediate',
    intro: 'Forcing pieces where you want them, sacrifices and longer mating attacks.',
    levelKey: 'fixed-normal',
    newThemes: [
      'deflection',
      'attraction',
      'sacrifice',
      'kingsideAttack',
      'mateIn3',
      'rookEndgame',
    ],
    bossName: 'Intermediate boss',
    bossIntro: 'A mix of every theme so far, at the Intermediate band.',
  },
  {
    id: 'advanced',
    title: 'Advanced',
    intro: 'Line-clearing and line-blocking ideas, x-rays, and finding the defence.',
    levelKey: 'fixed-harder',
    newThemes: ['clearance', 'interference', 'xRayAttack', 'defensiveMove'],
    bossName: 'Advanced boss',
    bossIntro: 'A mix of every theme so far, at the Advanced band.',
  },
  {
    id: 'expert',
    title: 'Expert',
    intro: 'The subtle ones: in-between moves, quiet moves and zugzwang.',
    levelKey: 'fixed-hardest',
    newThemes: ['intermezzo', 'quietMove', 'zugzwang'],
    bossName: 'Expert boss',
    bossIntro: 'A mix of every theme in the campaign, at the Expert band.',
  },
];

function joinLabels(labels: string[]): string {
  return labels.length <= 1
    ? labels.join('')
    : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

function buildSets(chapterId: string, nodes: CampaignNode[]): CampaignSet[] {
  const sets: CampaignSet[] = [];
  for (let i = 0; i < nodes.length; i += SET_SIZE) {
    const setNodes = nodes.slice(i, i + SET_SIZE);
    // Phase themes are already broad mixes, so only motif themes are blended.
    const themes = setNodes.filter((n) => n.kind === 'trial').flatMap((n) => n.themes);
    sets.push({
      nodes: setNodes,
      mix:
        themes.length >= MIX_MIN_THEMES
          ? {
              id: `${chapterId}:mix:${themes.join('+')}`,
              chapterId,
              kind: 'mix',
              themes,
              title: 'Mini-boss',
              intro: `A mix of ${joinLabels(themes.map(getThemeLabel))}. You won’t be told which one each puzzle is.`,
            }
          : null,
    });
  }
  return sets;
}

function buildChapters(): CampaignChapter[] {
  const seen: string[] = [];
  return SPECS.map((spec, i) => {
    const served = (theme: string) => !THEME_GAPS[theme]?.includes(spec.id);
    const revisits = seen.filter(served);
    const skippedThemes = seen.filter((theme) => !served(theme));
    seen.push(...spec.newThemes);
    // Revisits first as a warm-up at the new band, then the new themes, then phases.
    const ordered = [...revisits, ...spec.newThemes];
    const node = (theme: string, kind: NodeKind): CampaignNode => ({
      id: `${spec.id}:${theme}`,
      chapterId: spec.id,
      kind,
      themes: [theme],
      title: getThemeLabel(theme),
    });
    const nodes = [
      ...ordered.map((theme) => node(theme, 'trial')),
      ...PHASE_THEMES.map((theme) => node(theme, 'phase')),
    ];
    return {
      id: spec.id,
      number: i + 1,
      title: spec.title,
      intro: spec.intro,
      levelKey: spec.levelKey,
      nodes,
      sets: buildSets(spec.id, nodes),
      skippedThemes,
      boss: {
        id: `${spec.id}:boss`,
        chapterId: spec.id,
        kind: 'boss',
        // The boss mixes the chapter's motif and mate themes; phases are too broad to add much.
        themes: [...ordered],
        title: spec.bossName,
        name: spec.bossName,
        intro: spec.bossIntro,
      },
    };
  });
}

export const CAMPAIGN: CampaignChapter[] = buildChapters();

/** Every node in a chapter in play order: each set, then its mini-boss; the boss last. */
export function chapterNodesInOrder(chapter: CampaignChapter): CampaignNode[] {
  return [...chapter.sets.flatMap((s) => (s.mix ? [...s.nodes, s.mix] : s.nodes)), chapter.boss];
}

export function chapterLevel(chapter: CampaignChapter) {
  return getLevel(chapter.levelKey);
}

export function findNode(nodeId: string): { chapter: CampaignChapter; node: CampaignNode } | null {
  for (const chapter of CAMPAIGN) {
    if (chapter.boss.id === nodeId) return { chapter, node: chapter.boss };
    const node =
      chapter.nodes.find((n) => n.id === nodeId) ??
      chapter.sets.find((s) => s.mix?.id === nodeId)?.mix;
    if (node) return { chapter, node };
  }
  return null;
}
