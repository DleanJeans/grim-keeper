import type { Player } from '@/types/game';
import {
  getDeathPhase,
  getEventPhaseIndex,
  getPhasePositionAtIndex,
} from '@/utils/game-phase-utils';

/** Most stops shown at once; longer games fold their oldest phases into a "…" stop. */
const MAX_STOPS = 13;
/** Most day columns shown at once in the Day card timeline, the end node included. */
const MAX_TIMELINE_DAYS = 7;

export type PhaseDeaths = { executions: number; kills: number; revives: number };

export type Stop = {
  /** The phase this stop goes to. */
  index: number;
  kind: 'earlier' | 'phase' | 'upcoming';
};

/** One column of the Day card timeline: a day's night and day, or a "…" for earlier days. */
export type TimelineDay = {
  day: number;
  earlier: boolean;
};

/** How a phase shows on the timeline: logged or passed, the next one, or not drawn. */
export type TimelinePhaseState = 'hidden' | 'past' | 'upcoming';

/** How many players were executed or otherwise killed in each phase, by phase index. */
export function getDeathsByPhase(players: Player[]): Map<number, PhaseDeaths> {
  const deaths = new Map<number, PhaseDeaths>();
  for (const { death, revive } of players) {
    if (revive) {
      const index = getEventPhaseIndex(revive.day, 'day');
      const entry = deaths.get(index) ?? { executions: 0, kills: 0, revives: 0 };
      entry.revives += 1;
      deaths.set(index, entry);
    }
    if (!death) continue;
    const index = getEventPhaseIndex(death.day, getDeathPhase(death));
    const entry = deaths.get(index) ?? { executions: 0, kills: 0, revives: 0 };
    if (death.kind === 'execution') {
      entry.executions += 1;
    } else {
      entry.kills += 1;
    }
    deaths.set(index, entry);
  }
  return deaths;
}

/** The stops to draw: every phase up to the latest one and the next one, folded when long. */
export function getStops(activeIndex: number, lastIndex: number): Stop[] {
  const upcomingIndex = lastIndex + 1;
  const total = upcomingIndex + 1;
  if (total <= MAX_STOPS) {
    return Array.from({ length: total }, (_, index) => ({
      index,
      kind: index === upcomingIndex ? 'upcoming' : 'phase',
    }));
  }

  // One slot goes to the "…" stop; keep the newest phases, but always the active one.
  const shown = MAX_STOPS - 1;
  let start = total - shown;
  if (activeIndex < start + 1) {
    start = Math.max(1, activeIndex - 1);
  }
  const end = Math.min(upcomingIndex, start + shown - 1);
  const stops: Stop[] = [{ index: start - 1, kind: 'earlier' }];
  for (let index = start; index <= end; index += 1) {
    stops.push({ index, kind: index === upcomingIndex ? 'upcoming' : 'phase' });
  }
  return stops;
}

/**
 * The day columns to draw, up to the day of the next phase (or of the last phase once the game
 * has a result, which adds an end node after them). Long games fold their oldest days into "…",
 * keeping the active day in view.
 */
export function getTimelineDays(
  activeDay: number,
  lastIndex: number,
  ended: boolean,
): TimelineDay[] {
  const lastDay = getPhasePositionAtIndex(ended ? lastIndex : lastIndex + 1).activeDay;
  const maxDays = ended ? MAX_TIMELINE_DAYS - 1 : MAX_TIMELINE_DAYS;
  if (lastDay <= maxDays) {
    return Array.from({ length: lastDay }, (_, index) => ({ day: index + 1, earlier: false }));
  }

  // One column goes to the "…" column; keep the newest days, but always the active one.
  let start = lastDay - maxDays + 2;
  if (activeDay < start) {
    start = Math.max(2, activeDay);
  }
  const end = Math.min(lastDay, start + maxDays - 2);
  const days: TimelineDay[] = [{ day: start - 1, earlier: true }];
  for (let day = start; day <= end; day += 1) {
    days.push({ day, earlier: false });
  }
  return days;
}

export function getTimelinePhaseState(
  index: number,
  lastIndex: number,
  ended: boolean,
): TimelinePhaseState {
  if (index <= lastIndex) return 'past';
  if (!ended && index === lastIndex + 1) return 'upcoming';
  return 'hidden';
}

/**
 * The phase under a point along the timeline, as a fraction of its width: each day column splits
 * into its night (left half) and day (right half). Null over the end node.
 */
export function getTimelinePhaseAt(
  fraction: number,
  days: TimelineDay[],
  lastIndex: number,
  ended: boolean,
): number | null {
  const columns = days.length + (ended ? 1 : 0);
  const position = Math.min(columns - 0.001, Math.max(0, fraction * columns));
  const column = Math.floor(position);
  const day = days[column];
  if (!day) return null;
  const nightIndex = getEventPhaseIndex(day.day, 'night');
  const dayIndex = getEventPhaseIndex(day.day, 'day');
  if (day.earlier) return dayIndex;
  const wantsDay = position - column >= 0.5;
  if (wantsDay && getTimelinePhaseState(dayIndex, lastIndex, ended) !== 'hidden') return dayIndex;
  return nightIndex;
}
