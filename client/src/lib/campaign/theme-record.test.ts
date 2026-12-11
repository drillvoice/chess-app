import { describe, expect, it } from 'vitest';
import type { CampaignAttempt } from './attempts';
import { addToTallies, normalizeTallies, themeRecords } from './theme-record';

const MIX = 'beginner:mix:hangingPiece+mateIn1+fork';
const themes = ['hangingPiece', 'mateIn1', 'fork'];

function attempt(partial: Partial<CampaignAttempt>): CampaignAttempt {
  return {
    id: Math.random().toString(36),
    nodeId: MIX,
    startedAt: '2026-12-01T10:00:00.000Z',
    durationMs: 100_000,
    attempted: 10,
    clean: 8,
    completedMs: null,
    ...partial,
  };
}

describe('addToTallies', () => {
  it('counts puzzles per theme without mutating the input', () => {
    const empty = {};
    const once = addToTallies(empty, 'fork', true);
    const twice = addToTallies(once, 'fork', false);
    expect(empty).toEqual({});
    expect(twice).toEqual({ fork: { attempted: 2, clean: 1 } });
  });
});

describe('normalizeTallies', () => {
  it('keeps valid counts for the node’s own themes', () => {
    const raw = { fork: { attempted: 4, clean: 3 }, mateIn1: { attempted: 2, clean: 2 } };
    expect(normalizeTallies(raw, themes, 6)).toEqual(raw);
  });

  it('drops unknown themes, bad numbers and clamps clean to attempted', () => {
    const raw = {
      fork: { attempted: 3, clean: 5 },
      pin: { attempted: 2, clean: 2 },
      mateIn1: { attempted: Number.NaN, clean: 1 },
      hangingPiece: { attempted: 1.5, clean: 1 },
    };
    expect(normalizeTallies(raw, themes, 10)).toEqual({ fork: { attempted: 3, clean: 3 } });
  });

  it('returns null for nothing usable or totals beyond the attempt', () => {
    expect(normalizeTallies(undefined, themes, 10)).toBeNull();
    expect(normalizeTallies([], themes, 10)).toBeNull();
    expect(normalizeTallies({ fork: { attempted: 11, clean: 1 } }, themes, 10)).toBeNull();
  });
});

describe('themeRecords', () => {
  it('sums mixed play across attempts, weakest first, with told-theme play alongside', () => {
    const records = themeRecords([
      attempt({
        byTheme: { fork: { attempted: 4, clean: 4 }, mateIn1: { attempted: 4, clean: 1 } },
      }),
      attempt({ byTheme: { fork: { attempted: 2, clean: 1 } } }),
      attempt({ nodeId: 'beginner:fork', attempted: 10, clean: 9 }),
      // A single-theme trial without mixed play doesn't get a row of its own.
      attempt({ nodeId: 'beginner:mateIn1', attempted: 10, clean: 10 }),
    ]);
    expect(records.map((r) => r.theme)).toEqual(['mateIn1', 'fork']);
    expect(records[1]).toEqual({
      theme: 'fork',
      mixed: { attempted: 6, clean: 5 },
      mixedRuns: 2,
      told: { attempted: 10, clean: 9 },
    });
    expect(records[0].told).toEqual({ attempted: 10, clean: 10 });
  });
});
