import type { Game } from '@/types/game';
import {
  type GamePhasePosition,
  getLatestPhaseIndexWithData,
  getPhasePositionAtIndex,
} from '@/utils/game-phase-utils';

/** Day of the latest phase with anything logged; 0 when nothing is. */
export function getLastLoggedDay(game: Game): number {
  const index = getLatestPhaseIndexWithData(game);
  return index < 0 ? 0 : getPhasePositionAtIndex(index).activeDay;
}

/** The day the game is on: the day moved to with End day, or the latest logged day if later. */
export function getToday(game: Game): number {
  return Math.max(1, game.today ?? 0, getLastLoggedDay(game));
}

/** Where today opens: the latest phase logged today, or else today's night. */
export function getTodayPosition(game: Game): GamePhasePosition {
  const today = getToday(game);
  const index = getLatestPhaseIndexWithData(game);
  if (index >= 0) {
    const latest = getPhasePositionAtIndex(index);
    if (latest.activeDay === today) return latest;
  }
  return { activeDay: today, activePhase: 'night' };
}

/** End day can be undone while the day it moved to has nothing logged. */
export function canUndoEndDay(game: Game): boolean {
  return (game.today ?? 0) > Math.max(1, getLastLoggedDay(game));
}

/** The stored `today` after undoing End day: unset once the logged days already reach it. */
export function getTodayAfterUndo(game: Game): number | undefined {
  const previous = getToday(game) - 1;
  return previous > Math.max(1, getLastLoggedDay(game)) ? previous : undefined;
}
