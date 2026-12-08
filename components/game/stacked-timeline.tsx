import { Moon, Sun } from 'lucide-react-native';
import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Svg, { Line } from 'react-native-svg';

import { PhaseDeathMarks } from '@/components/game/phase-death-marks';
import { TimelineDot } from '@/components/game/timeline-dot';
import { END_NODE_SLOT_SIZE, TimelineEndNode } from '@/components/game/timeline-end-node';
import { Text } from '@/components/text';
import { usePhaseGlide } from '@/hooks/use-phase-glide';
import { colors } from '@/theme/colors';
import type { PhaseTimelineViewProps } from '@/types/phase-timeline';
import {
  getEventPhaseIndex,
  getPhaseLabel,
  getPhasePositionAtIndex,
} from '@/utils/game-phase-utils';
import {
  getTimelinePhaseAt,
  getTimelinePhaseState,
  type TimelineDay,
} from '@/utils/phase-timeline-utils';

const GUTTER_WIDTH = 16;
const MARK_HEIGHT = 12;
const MARK_GAP = 4;
const DOT_SLOT = 20;
/** Half the rows: the night half on top (marks above the dot), the day half below. */
const HALF_HEIGHT = MARK_HEIGHT + MARK_GAP + DOT_SLOT + 5;
const NIGHT_Y = MARK_HEIGHT + MARK_GAP + DOT_SLOT / 2;
const DAY_Y = HALF_HEIGHT + 5 + DOT_SLOT / 2;
const MIDDLE_Y = (NIGHT_Y + DAY_Y) / 2;
const LABEL_HEIGHT = 16;
const TODAY_WIDTH = 34;
const cardColors = colors.dayCard;

type Point = { index: number; x: number; y: number };

/**
 * The Day card timeline with each day as a column: its night on the top row and its day below,
 * joined in a zigzag. Kills sit above a night, executions below a day.
 */
export function StackedTimeline({
  activeIndex,
  deathsByPhase,
  days,
  endSelected,
  lastIndex,
  result,
  resultLabel,
  startingNight,
  today,
  todayIndex,
  onGlidePhase,
  onPressPhase,
  onSelectEnd,
}: PhaseTimelineViewProps) {
  const [width, setWidth] = useState(0);
  const ended = result !== undefined;
  const columnCount = days.length + (ended ? 1 : 0);
  const glide = usePhaseGlide(
    activeIndex,
    (fraction) => getTimelinePhaseAt(fraction, days, lastIndex, ended),
    onGlidePhase,
  );

  function handleLayout(event: LayoutChangeEvent) {
    glide.onLayout(event);
    setWidth(event.nativeEvent.layout.width);
  }

  const points = width > 0 ? getPoints(days, lastIndex, ended, width / columnCount) : [];
  const activeDay = endSelected ? undefined : Math.floor(activeIndex / 2) + 1;

  return (
    <View style={styles.container}>
      <View style={styles.gutter}>
        <View style={styles.moon}>
          <Moon color={cardColors.gutterIcon} size={12} strokeWidth={2.6} />
        </View>
        <View style={styles.sun}>
          <Sun color={cardColors.gutterIcon} size={13} strokeWidth={2.6} />
        </View>
      </View>
      <GestureDetector gesture={glide.gesture}>
        <View onLayout={handleLayout} style={styles.columns}>
          <Svg height={DAY_Y + DOT_SLOT} style={styles.lines} width={width}>
            {points.slice(1).map((point, slot) => (
              <TimelineLine
                from={points[slot]}
                key={`${points[slot].index}-${point.index}`}
                lastIndex={lastIndex}
                to={point}
              />
            ))}
          </Svg>
          {days.map((day) => (
            <DayColumn
              activeDay={activeDay}
              activeIndex={endSelected ? -1 : activeIndex}
              day={day}
              deathsByPhase={deathsByPhase}
              ended={ended}
              key={`${day.earlier ? 'earlier' : 'day'}-${day.day}`}
              lastIndex={lastIndex}
              onPressPhase={onPressPhase}
              startingNight={startingNight}
              today={today}
              todayIndex={todayIndex}
            />
          ))}
          {result ? (
            <View style={styles.column}>
              <View style={styles.endNode}>
                <TimelineEndNode
                  label={resultLabel ?? result}
                  onPress={onSelectEnd}
                  result={result}
                  selected={endSelected}
                />
              </View>
            </View>
          ) : null}
        </View>
      </GestureDetector>
    </View>
  );
}

/** Where each drawn phase sits, in order, ending with the end node once there is a result. */
function getPoints(
  days: TimelineDay[],
  lastIndex: number,
  ended: boolean,
  columnWidth: number,
): Point[] {
  const points: Point[] = [];
  days.forEach((day, column) => {
    const x = columnWidth * (column + 0.5);
    const nightIndex = getEventPhaseIndex(day.day, 'night');
    const dayIndex = getEventPhaseIndex(day.day, 'day');
    if (day.earlier) {
      points.push({ index: dayIndex, x, y: MIDDLE_Y });
      return;
    }
    if (getTimelinePhaseState(nightIndex, lastIndex, ended) !== 'hidden') {
      points.push({ index: nightIndex, x, y: NIGHT_Y });
    }
    if (getTimelinePhaseState(dayIndex, lastIndex, ended) !== 'hidden') {
      points.push({ index: dayIndex, x, y: DAY_Y });
    }
  });
  if (ended) {
    points.push({ index: lastIndex + 1, x: columnWidth * (days.length + 0.5), y: MIDDLE_Y });
  }
  return points;
}

const styles = StyleSheet.create({
  column: { flex: 1, minWidth: 0 },
  columns: { flex: 1, flexDirection: 'row' },
  container: { alignSelf: 'stretch', flexDirection: 'row' },
  dayHalf: {
    alignItems: 'center',
    gap: MARK_GAP,
    height: HALF_HEIGHT,
    paddingTop: 5,
  },
  dotSlot: { alignItems: 'center', height: DOT_SLOT, justifyContent: 'center' },
  earlierSlot: {
    alignItems: 'center',
    height: HALF_HEIGHT * 2,
    justifyContent: 'center',
  },
  endNode: {
    alignItems: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: MIDDLE_Y - END_NODE_SLOT_SIZE / 2,
  },
  gutter: { height: HALF_HEIGHT * 2, width: GUTTER_WIDTH },
  label: {
    color: colors.gameTextMuted,
    fontSize: 11,
    fontWeight: '900',
    height: LABEL_HEIGHT,
    lineHeight: LABEL_HEIGHT,
    textAlign: 'center',
  },
  activeLabel: { color: cardColors.title },
  lines: { left: 0, position: 'absolute', top: 0 },
  moon: { left: 0, position: 'absolute', top: NIGHT_Y - 6 },
  nightHalf: { alignItems: 'center', gap: MARK_GAP, height: HALF_HEIGHT },
  pressed: { opacity: 0.6 },
  sun: { left: 0, position: 'absolute', top: DAY_Y - 6.5 },
  today: {
    backgroundColor: cardColors.todayBackground,
    borderColor: cardColors.todayBorder,
    borderRadius: TODAY_WIDTH / 2,
    borderWidth: 1.2,
    bottom: LABEL_HEIGHT - 2,
    left: '50%',
    marginLeft: -TODAY_WIDTH / 2,
    position: 'absolute',
    top: -2,
    width: TODAY_WIDTH,
  },
  todayLabel: { color: cardColors.badgeText, fontSize: 9 },
});

type TimelineLineProps = {
  from: Point;
  lastIndex: number;
  to: Point;
};

/** The link between two phases: gold once reached, dashed toward the upcoming phase. */
function TimelineLine({ from, lastIndex, to }: TimelineLineProps) {
  const reached = to.index <= lastIndex;
  const upcoming = to.y !== MIDDLE_Y && !reached;
  const sameDay = from.x === to.x;
  return (
    <Line
      stroke={reached ? cardColors.pastLine : cardColors.line}
      strokeDasharray={upcoming ? '3 3' : undefined}
      strokeWidth={sameDay ? 3 : 2}
      x1={from.x}
      x2={to.x}
      y1={from.y}
      y2={to.y}
    />
  );
}

type DayColumnProps = {
  activeDay?: number;
  activeIndex: number;
  day: TimelineDay;
  deathsByPhase: PhaseTimelineViewProps['deathsByPhase'];
  ended: boolean;
  lastIndex: number;
  startingNight: PhaseTimelineViewProps['startingNight'];
  today?: number;
  todayIndex?: number;
  onPressPhase: (index: number) => void;
};

/** One day: today's outline, the night and day dots with their marks, and the day number. */
function DayColumn({
  activeDay,
  activeIndex,
  day,
  deathsByPhase,
  ended,
  lastIndex,
  startingNight,
  today,
  todayIndex,
  onPressPhase,
}: DayColumnProps) {
  const nightIndex = getEventPhaseIndex(day.day, 'night');
  const dayIndex = getEventPhaseIndex(day.day, 'day');
  const isToday = !day.earlier && day.day === today;

  if (day.earlier) {
    return (
      <Pressable
        accessibilityLabel={`Go to Day ${day.day} and earlier`}
        accessibilityRole="button"
        onPress={() => onPressPhase(dayIndex)}
        style={({ pressed }) => [styles.column, pressed && styles.pressed]}
      >
        <View style={styles.earlierSlot}>
          <TimelineDot kind="earlier" night={false} />
        </View>
        <Text style={styles.label}>…</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.column}>
      {isToday ? <View style={styles.today} /> : null}
      <PhaseHalf
        activeIndex={activeIndex}
        deaths={deathsByPhase.get(nightIndex)}
        index={nightIndex}
        lastIndex={lastIndex}
        ended={ended}
        night
        onPressPhase={onPressPhase}
        startingNight={startingNight}
        todayIndex={todayIndex}
      />
      <PhaseHalf
        activeIndex={activeIndex}
        deaths={deathsByPhase.get(dayIndex)}
        index={dayIndex}
        lastIndex={lastIndex}
        ended={ended}
        night={false}
        onPressPhase={onPressPhase}
        startingNight={startingNight}
        todayIndex={todayIndex}
      />
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          day.day === activeDay && styles.activeLabel,
          isToday && styles.todayLabel,
        ]}
      >
        {isToday ? 'TODAY' : day.day}
      </Text>
    </View>
  );
}

type PhaseHalfProps = {
  activeIndex: number;
  deaths?: ReturnType<PhaseTimelineViewProps['deathsByPhase']['get']>;
  ended: boolean;
  index: number;
  lastIndex: number;
  night: boolean;
  startingNight: PhaseTimelineViewProps['startingNight'];
  todayIndex?: number;
  onPressPhase: (index: number) => void;
};

/** A night (marks above the dot) or a day (marks below the dot); empty when not drawn. */
function PhaseHalf({
  activeIndex,
  deaths,
  ended,
  index,
  lastIndex,
  night,
  startingNight,
  todayIndex,
  onPressPhase,
}: PhaseHalfProps) {
  const state = getTimelinePhaseState(index, lastIndex, ended);
  const halfStyle = night ? styles.nightHalf : styles.dayHalf;
  if (state === 'hidden') {
    return <View style={halfStyle} />;
  }

  const label = getPhaseLabel(getPhasePositionAtIndex(index), startingNight);
  const active = index === activeIndex;
  const marks = <PhaseDeathMarks deaths={state === 'past' ? deaths : undefined} />;
  const dot = (
    <View style={styles.dotSlot}>
      <TimelineDot
        kind={state}
        night={night}
        today={index === todayIndex && !active}
        viewed={active}
      />
    </View>
  );

  return (
    <Pressable
      accessibilityLabel={`Go to ${label}`}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      disabled={active}
      onPress={() => onPressPhase(index)}
      style={({ pressed }) => [halfStyle, pressed && styles.pressed]}
    >
      {night ? marks : null}
      {dot}
      {night ? null : marks}
    </Pressable>
  );
}
