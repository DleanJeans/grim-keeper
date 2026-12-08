import { useMemo } from 'react';

import { CapsuleTimeline } from '@/components/game/capsule-timeline';
import { StackedTimeline } from '@/components/game/stacked-timeline';
import { useTimelineStyleStore } from '@/store/timeline-style-store';
import type { GamePhase, GameResult, Player, StartingNight } from '@/types/game';
import {
  getEventPhaseIndex,
  getPhaseIndex,
  getPhasePositionAtIndex,
} from '@/utils/game-phase-utils';
import { getDeathsByPhase, getTimelineDays } from '@/utils/phase-timeline-utils';

type PhaseTimelineProps = {
  activeDay: number;
  activePhase: GamePhase;
  /** The end node is selected instead of a phase. */
  endSelected: boolean;
  /** Latest phase with anything logged, or -1. */
  latestDataIndex: number;
  players: Player[];
  result?: GameResult;
  resultLabel?: string;
  startingNight: StartingNight;
  /** Today's day number; unset once the game has a result. */
  today?: number;
  /** Today's latest phase. */
  todayIndex?: number;
  onChangePhase: (day: number, phase: GamePhase) => void;
  onEndDay: () => void;
  onSelectEnd: () => void;
};

/**
 * Every phase so far, today's day outlined, and the next phase (or the end node once the game
 * has a result). Tap a phase to go there, or drag along to glide across phases. Drawn stacked or
 * as capsules, as chosen in Settings.
 */
export function PhaseTimeline({
  activeDay,
  activePhase,
  endSelected,
  latestDataIndex,
  players,
  result,
  resultLabel,
  startingNight,
  today,
  todayIndex,
  onChangePhase,
  onEndDay,
  onSelectEnd,
}: PhaseTimelineProps) {
  const timelineStyle = useTimelineStyleStore((state) => state.timelineStyle);
  const deathsByPhase = useMemo(() => getDeathsByPhase(players), [players]);
  const activeIndex = getPhaseIndex({ activeDay, activePhase });
  const lastIndex = Math.max(
    activeIndex,
    latestDataIndex,
    today === undefined ? 0 : getEventPhaseIndex(today, 'night'),
  );
  const ended = result !== undefined;
  const days = getTimelineDays(activeDay, lastIndex, ended);

  function goTo(index: number) {
    const position = getPhasePositionAtIndex(index);
    onChangePhase(position.activeDay, position.activePhase);
  }

  function handlePress(index: number) {
    const nextNight = today === undefined ? -1 : getEventPhaseIndex(today + 1, 'night');
    if (!ended && index === nextNight && index > lastIndex) {
      onEndDay();
      return;
    }
    goTo(index);
  }

  const Timeline = timelineStyle === 'capsules' ? CapsuleTimeline : StackedTimeline;
  return (
    <Timeline
      activeIndex={activeIndex}
      deathsByPhase={deathsByPhase}
      days={days}
      endSelected={endSelected}
      lastIndex={lastIndex}
      onGlidePhase={goTo}
      onPressPhase={handlePress}
      onSelectEnd={onSelectEnd}
      result={result}
      resultLabel={resultLabel}
      startingNight={startingNight}
      today={ended ? undefined : today}
      todayIndex={ended ? undefined : todayIndex}
    />
  );
}
