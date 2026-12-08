import type { GameResult, StartingNight } from '@/types/game';
import type { PhaseDeaths, TimelineDay } from '@/utils/phase-timeline-utils';

/** What the stacked and capsule Day card timelines both draw from. */
export type PhaseTimelineViewProps = {
  /** The phase being looked at. */
  activeIndex: number;
  deathsByPhase: Map<number, PhaseDeaths>;
  days: TimelineDay[];
  /** The end node is selected instead of a phase. */
  endSelected: boolean;
  /** The latest phase drawn as reached; the one after it is the upcoming (or end) node. */
  lastIndex: number;
  /** Set once the game has a result; draws the end node instead of the upcoming one. */
  result?: GameResult;
  /** The result as shown under the end node, such as "Won". */
  resultLabel?: string;
  startingNight: StartingNight;
  /** Today's day number; unset once the game has a result. */
  today?: number;
  /** Today's latest phase, ringed while looking at another one. */
  todayIndex?: number;
  /** Dragging along the timeline: only moves between phases. */
  onGlidePhase: (index: number) => void;
  /** Tapping a phase: the next night past today ends the day. */
  onPressPhase: (index: number) => void;
  onSelectEnd: () => void;
};
