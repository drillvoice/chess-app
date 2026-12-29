import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FocusPage from './focus';
import { parseLichessPuzzle } from '@/lib/focus/lichess-puzzles';
import { startPuzzle } from '@/lib/focus/puzzle-session';
import { saveFocusSession } from '@/lib/focus/session-store';
import { MATE_IN_2_RAW } from '@/lib/focus/test-fixtures';

vi.mock('@/lib/move-sound', () => ({
  isMoveSoundEnabled: () => false,
  playMoveSound: vi.fn(),
  setMoveSoundEnabled: vi.fn(),
  subscribeMoveSoundPref: () => () => {},
}));

// Black to play: Be3+ Bxe3 Qxg2#
const puzzle = parseLichessPuzzle(MATE_IN_2_RAW);
const button = (name: string) => screen.getByRole('button', { name });
const hasPiece = (square: string) => button(`Square ${square}`).querySelector('svg') !== null;
const letReplyLand = () => act(() => void vi.advanceTimersByTime(1000));

describe('Focus practice: show solution', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    saveFocusSession({
      theme: 'mateIn2',
      levelKey: 'fixed-normal',
      queue: [puzzle],
      index: 0,
      state: startPuzzle(puzzle),
      feedback: 'find',
      tally: { attempted: 0, clean: 0 },
      activeMs: 0,
      levelsUsed: [],
      puzzleNumber: 1,
      seenIds: [puzzle.id],
      pendingResults: [],
    });
    render(<FocusPage />);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("plays the player's move and the reply, then the rest on the next tap", () => {
    expect(screen.queryByRole('button', { name: 'Previous move' })).toBeNull();
    fireEvent.click(button('Show solution'));
    expect(screen.getByText('Move 1 of 1')).toBeTruthy();
    // A second tap before the reply lands must not skip ahead.
    fireEvent.click(button('Show next move'));
    letReplyLand();
    expect(screen.getByText('Move 2 of 2')).toBeTruthy();
    expect(hasPiece('b6')).toBe(false);
    expect(screen.queryByText('Qxg2#')).toBeNull();

    fireEvent.click(button('Show next move'));
    expect(screen.getByText('Solution shown.')).toBeTruthy();
    expect(screen.getByText('Qxg2#')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show next move' })).toBeNull();
  });

  it('steps back and forward through the shown moves', () => {
    fireEvent.click(button('Show solution'));
    letReplyLand();
    fireEvent.click(button('Previous move'));
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('Start')).toBeTruthy();
    expect(hasPiece('g5')).toBe(true);
    expect(hasPiece('e3')).toBe(false);

    fireEvent.click(button('Next move'));
    expect(screen.getByText('Move 1 of 2')).toBeTruthy();
    expect(hasPiece('e3')).toBe(true);
    expect(hasPiece('b6')).toBe(true);

    // Tapping the board returns to the current position, where the player can carry on.
    fireEvent.click(button('Square g6'));
    expect(screen.getByText('Move 2 of 2')).toBeTruthy();
    fireEvent.click(button('Square g6'));
    fireEvent.click(button('Square g2'));
    expect(screen.getByText('Solved (after a miss).')).toBeTruthy();
  });
});
