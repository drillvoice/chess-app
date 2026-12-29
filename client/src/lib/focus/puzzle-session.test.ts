import { describe, expect, it } from 'vitest';
import { parseLichessPuzzle } from './lichess-puzzles';
import { MATE_IN_2_RAW } from './test-fixtures';
import {
  isCapture,
  playOpponentReply,
  positionAt,
  revealNextMove,
  revealSolution,
  showNextMove,
  solutionSan,
  solverColor,
  startPuzzle,
  submitMove,
} from './puzzle-session';

const puzzle = parseLichessPuzzle(MATE_IN_2_RAW);

describe('puzzle session', () => {
  it('solves the puzzle by following the line', () => {
    expect(solverColor(puzzle)).toBe('b');
    let { state, verdict } = submitMove(startPuzzle(puzzle), 'g5e3');
    expect(verdict).toBe('correct');
    state = playOpponentReply(state);
    expect(state.lastMove).toBe('b6e3');
    ({ state, verdict } = submitMove(state, 'g6g2'));
    expect(verdict).toBe('solved');
    expect(state.status).toBe('solved');
    expect(state.mistake).toBe(false);
  });

  it('flags a wrong move but lets the player retry', () => {
    const start = startPuzzle(puzzle);
    const wrong = submitMove(start, 'h7h8');
    expect(wrong.verdict).toBe('wrong');
    expect(wrong.state.fen).toBe(start.fen);
    expect(wrong.state.mistake).toBe(true);
    expect(submitMove(wrong.state, 'g5e3').verdict).toBe('correct');
  });

  it('treats illegal moves as no-ops', () => {
    const start = startPuzzle(puzzle);
    expect(submitMove(start, 'a1a2')).toEqual({ state: start, verdict: 'illegal' });
  });

  it('reveals the solution as a failure', () => {
    const revealed = revealSolution(startPuzzle(puzzle));
    expect(revealed.status).toBe('failed');
    expect(revealed.lastMove).toBe('g6g2');
    expect(solutionSan(puzzle)).toEqual(['Be3+', 'Bxe3', 'Qxg2#']);
  });
});

describe('showNextMove', () => {
  it('shows one move at a time, staying in play until the line ends', () => {
    const first = showNextMove(startPuzzle(puzzle));
    expect(first).toMatchObject({ ply: 1, lastMove: 'g5e3', status: 'playing', mistake: true });

    const replied = playOpponentReply(first);
    expect(replied).toMatchObject({ ply: 2, lastMove: 'b6e3', status: 'playing' });

    // The player can finish it themselves, but it still counts as a miss...
    expect(submitMove(replied, 'g6g2').state).toMatchObject({ status: 'solved', mistake: true });
    // ...or have the last move shown too.
    expect(showNextMove(replied)).toMatchObject({ ply: 3, lastMove: 'g6g2', status: 'failed' });
  });
});

describe('positionAt', () => {
  it('steps back through the moves played so far, no further than the current one', () => {
    const start = startPuzzle(puzzle);
    const first = showNextMove(start);
    const replied = playOpponentReply(first);
    expect(positionAt(replied, 0)).toEqual({ fen: start.fen, lastMove: start.lastMove });
    expect(positionAt(replied, 1)).toEqual({ fen: first.fen, lastMove: 'g5e3' });
    expect(positionAt(replied, 3)).toEqual({ fen: replied.fen, lastMove: 'b6e3' });
  });
});

describe('isCapture', () => {
  it('tells captures from quiet moves', () => {
    // From the puzzle position: Be3+ is quiet, and after it Bxe3 captures.
    expect(isCapture(puzzle.fen, 'g5e3')).toBe(false);
    const { state } = submitMove(startPuzzle(puzzle), 'g5e3');
    expect(isCapture(state.fen, 'b6e3')).toBe(true);
  });

  it('reveals only the next move after a miss', () => {
    const first = revealNextMove(startPuzzle(puzzle));
    expect(first.status).toBe('failed');
    expect(first.ply).toBe(1);
    expect(first.lastMove).toBe('g5e3');

    // Mid-line: after the reply, a miss shows the final mating move only.
    const mid = playOpponentReply(submitMove(startPuzzle(puzzle), 'g5e3').state);
    const second = revealNextMove(mid);
    expect(second.ply).toBe(3);
    expect(second.lastMove).toBe('g6g2');
  });
});
