import { describe, expect, it } from 'vitest';
import { deleteLine, setLineDisabled } from './engine';
import { mergeRepertoireCopies, sameRepertoire } from './merge-copies';
import { parseOpeningRepertoirePgn } from './parser';
import type { OpeningMoveStats, OpeningRepertoire } from './types';

const base: OpeningRepertoire = {
  ...parseOpeningRepertoirePgn('1. e4 e5 (1... c5) 2. Nf3', 'white', 'Test').repertoire,
  updatedAt: '2026-01-01T00:00:00.000Z',
};
const idOf = (san: string) => Object.values(base.nodes).find((n) => n.san === san)!.id;
const e4 = idOf('e4');
const nf3 = idOf('Nf3');
const c5 = idOf('c5');

function drilled(day: number, id: string, attempts: number, from = base): OpeningRepertoire {
  const at = `2026-01-0${day}T00:00:00.000Z`;
  const stat: OpeningMoveStats = { attempts, misses: 0, streak: attempts, lastSeenAt: at };
  return { ...from, updatedAt: at, stats: { ...from.stats, [id]: stat } };
}

describe('mergeRepertoireCopies', () => {
  it('keeps the latest review of each move, whichever copy is newer overall', () => {
    const phone = drilled(3, e4, 7);
    const desktop = drilled(4, nf3, 2, drilled(1, e4, 1));
    for (const merged of [
      mergeRepertoireCopies(phone, desktop),
      mergeRepertoireCopies(desktop, phone),
    ]) {
      expect(merged.stats[e4].attempts).toBe(7);
      expect(merged.stats[nf3].attempts).toBe(2);
      expect(merged.updatedAt).toBe(desktop.updatedAt);
    }
  });

  it('does not bring back a line deleted elsewhere when an old copy is drilled later', () => {
    const deleted = deleteLine(base, c5);
    const drilledLater = { ...drilled(2, e4, 3), updatedAt: '2099-01-01T00:00:00.000Z' };
    const merged = mergeRepertoireCopies(drilledLater, deleted);
    expect(merged.nodes[c5]).toBeUndefined();
    expect(merged.stats[e4].attempts).toBe(3);
  });

  it('keeps a pause made on one device and a review made on the other', () => {
    const paused = setLineDisabled(base, nf3, true);
    const reviewed = drilled(2, nf3, 4);
    const merged = mergeRepertoireCopies(reviewed, paused);
    expect(merged.stats[nf3]).toMatchObject({ attempts: 4, disabled: true });
  });

  it('never replaces a good move tree with an unreadable one', () => {
    const broken = { ...base, nodes: {}, nodesUpdatedAt: '2099-01-01T00:00:00.000Z' };
    expect(mergeRepertoireCopies(broken, base).nodes).toBe(base.nodes);
    expect(mergeRepertoireCopies(base, broken).nodes).toBe(base.nodes);
  });

  it('treats a corrupt timestamp as the oldest', () => {
    const corrupt = drilled(2, e4, 9);
    corrupt.stats[e4].lastSeenAt = 'garbage';
    expect(mergeRepertoireCopies(corrupt, drilled(1, e4, 1)).stats[e4].attempts).toBe(1);
  });
});

describe('sameRepertoire', () => {
  it('ignores key order and undefined keys, but not values', () => {
    const { stats, ...rest } = drilled(1, e4, 1);
    expect(sameRepertoire({ stats, ...rest, nodesUpdatedAt: undefined }, { ...rest, stats })).toBe(
      true,
    );
    expect(sameRepertoire(drilled(1, e4, 1), drilled(1, e4, 2))).toBe(false);
  });
});
