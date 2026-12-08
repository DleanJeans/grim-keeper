import type { Game } from '@/types/game';
import {
  canUndoEndDay,
  getToday,
  getTodayAfterUndo,
  getTodayPosition,
} from '@/utils/game-today-utils';

function makeGame(overrides: Partial<Game> = {}): Game {
  return {
    id: 'g1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    activeDay: 1,
    players: [{ id: 'p1', name: 'Alice', seat: 0 }],
    conversations: [],
    ...overrides,
  };
}

const conversationOnDay = (day: number) => ({
  id: `c${day}`,
  day,
  participantIds: ['p1'],
  initiatorId: 'p1',
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('getToday', () => {
  it('is Day 1 for a new game', () => {
    expect(getToday(makeGame())).toBe(1);
    expect(getTodayPosition(makeGame())).toEqual({ activeDay: 1, activePhase: 'night' });
  });

  it('follows the latest logged day', () => {
    const game = makeGame({ conversations: [conversationOnDay(3)] });
    expect(getToday(game)).toBe(3);
    expect(getTodayPosition(game)).toEqual({ activeDay: 3, activePhase: 'day' });
  });

  it('uses the day moved to with End day while it is later', () => {
    const game = makeGame({ conversations: [conversationOnDay(3)], today: 4 });
    expect(getToday(game)).toBe(4);
    expect(getTodayPosition(game)).toEqual({ activeDay: 4, activePhase: 'night' });
  });

  it('ignores a stored day once later days are logged', () => {
    const game = makeGame({ conversations: [conversationOnDay(5)], today: 4 });
    expect(getToday(game)).toBe(5);
  });
});

describe('End day undo', () => {
  it('is possible while the new day is empty', () => {
    const game = makeGame({ conversations: [conversationOnDay(3)], today: 4 });
    expect(canUndoEndDay(game)).toBe(true);
    expect(getTodayAfterUndo(game)).toBeUndefined();
  });

  it('keeps an earlier End day when undoing a second one', () => {
    const game = makeGame({ conversations: [conversationOnDay(3)], today: 5 });
    expect(getTodayAfterUndo(game)).toBe(4);
  });

  it('is not possible once the day has anything logged', () => {
    const game = makeGame({ conversations: [conversationOnDay(4)], today: 4 });
    expect(canUndoEndDay(game)).toBe(false);
  });

  it('is not possible without End day', () => {
    expect(canUndoEndDay(makeGame())).toBe(false);
  });
});
