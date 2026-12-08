import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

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

const MARK_HEIGHT = 12;
const ROW_GAP = 3;
const DOT_SLOT = 18;
const DOT_GAP = 2;
const CAPSULE_PADDING = 2;
const CAPSULE_HEIGHT = 24;
const CAPSULE_WIDTH = CAPSULE_PADDING * 2 + DOT_SLOT * 2 + DOT_GAP;
const LINE_Y = MARK_HEIGHT + ROW_GAP + CAPSULE_HEIGHT / 2;
const cardColors = colors.dayCard;

/**
 * The Day card timeline with each night and day paired in one capsule, labelled with the day.
 * The next night past today is the End day button.
 */
export function CapsuleTimeline({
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
  const ended = result !== undefined;
  const glide = usePhaseGlide(
    activeIndex,
    (fraction) => getTimelinePhaseAt(fraction, days, lastIndex, ended),
    onGlidePhase,
  );

  return (
    <GestureDetector gesture={glide.gesture}>
      <View onLayout={glide.onLayout} style={styles.container}>
        {days.map((day, column) => (
          <DayCapsule
            activeIndex={endSelected ? -1 : activeIndex}
            day={day}
            deathsByPhase={deathsByPhase}
            ended={ended}
            first={column === 0}
            key={`${day.earlier ? 'earlier' : 'day'}-${day.day}`}
            last={column === days.length - 1 && !ended}
            lastIndex={lastIndex}
            onPressPhase={onPressPhase}
            startingNight={startingNight}
            today={today}
            todayIndex={todayIndex}
          />
        ))}
        {result ? (
          <View style={styles.endColumn}>
            <View style={[styles.line, styles.leftLine, styles.upcomingLine]} />
            <TimelineEndNode
              label={resultLabel ?? result}
              onPress={onSelectEnd}
              result={result}
              selected={endSelected}
            />
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  capsule: {
    alignItems: 'center',
    backgroundColor: cardColors.capsule,
    borderColor: cardColors.capsuleBorder,
    borderRadius: CAPSULE_HEIGHT / 2,
    borderWidth: 1.2,
    flexDirection: 'row',
    gap: DOT_GAP,
    height: CAPSULE_HEIGHT,
    paddingHorizontal: CAPSULE_PADDING,
    width: CAPSULE_WIDTH,
  },
  column: { alignItems: 'center', flex: 1, gap: ROW_GAP, minWidth: 0 },
  container: { alignSelf: 'stretch', flexDirection: 'row' },
  dotSlot: {
    alignItems: 'center',
    height: DOT_SLOT,
    justifyContent: 'center',
    width: DOT_SLOT,
  },
  earlierCapsule: { borderStyle: 'dotted', justifyContent: 'center' },
  endColumn: {
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    paddingTop: LINE_Y - END_NODE_SLOT_SIZE / 2,
  },
  innerLine: {
    height: 3,
    left: CAPSULE_PADDING + DOT_SLOT / 2,
    position: 'absolute',
    top: CAPSULE_HEIGHT / 2 - 2.1,
    width: DOT_SLOT + DOT_GAP,
  },
  label: { color: colors.gameTextMuted, fontSize: 9.5, fontWeight: '800' },
  activeLabel: { color: cardColors.title },
  todayLabel: { color: cardColors.badgeText, fontWeight: '900' },
  leftLine: { left: 0 },
  line: {
    height: 2,
    position: 'absolute',
    top: LINE_Y - 1,
    width: '50%',
  },
  markCell: { alignItems: 'center', width: DOT_SLOT },
  marks: {
    flexDirection: 'row',
    gap: DOT_GAP,
    height: MARK_HEIGHT,
    width: CAPSULE_WIDTH - CAPSULE_PADDING * 2,
  },
  pastInnerLine: { backgroundColor: cardColors.pastLine },
  pastLine: { backgroundColor: cardColors.pastLine },
  pressed: { opacity: 0.6 },
  rightLine: { right: 0 },
  todayCapsule: {
    backgroundColor: cardColors.todayCapsule,
    borderColor: cardColors.todayBorder,
  },
  upcomingCapsule: { borderStyle: 'dashed' },
  upcomingInnerLine: { backgroundColor: cardColors.line },
  upcomingLine: { backgroundColor: cardColors.line },
});

type DayCapsuleProps = {
  activeIndex: number;
  day: TimelineDay;
  deathsByPhase: PhaseTimelineViewProps['deathsByPhase'];
  ended: boolean;
  first: boolean;
  last: boolean;
  lastIndex: number;
  startingNight: PhaseTimelineViewProps['startingNight'];
  today?: number;
  todayIndex?: number;
  onPressPhase: (index: number) => void;
};

/** One day: marks above each dot, the night and day dots in a capsule, and the day's label. */
function DayCapsule({
  activeIndex,
  day,
  deathsByPhase,
  ended,
  first,
  last,
  lastIndex,
  startingNight,
  today,
  todayIndex,
  onPressPhase,
}: DayCapsuleProps) {
  const nightIndex = getEventPhaseIndex(day.day, 'night');
  const dayIndex = getEventPhaseIndex(day.day, 'day');
  const nightState = getTimelinePhaseState(nightIndex, lastIndex, ended);
  const dayState = getTimelinePhaseState(dayIndex, lastIndex, ended);
  const isToday = !day.earlier && day.day === today;
  const nextNightIndex = getEventPhaseIndex(day.day + 1, 'night');
  const activeDay = Math.floor(activeIndex / 2) + 1;
  const lines = (
    <>
      {first ? null : (
        <View
          style={[
            styles.line,
            styles.leftLine,
            nightIndex <= lastIndex ? styles.pastLine : styles.upcomingLine,
          ]}
        />
      )}
      {last ? null : (
        <View
          style={[
            styles.line,
            styles.rightLine,
            nextNightIndex <= lastIndex ? styles.pastLine : styles.upcomingLine,
          ]}
        />
      )}
    </>
  );

  if (day.earlier) {
    return (
      <Pressable
        accessibilityLabel={`Go to Day ${day.day} and earlier`}
        accessibilityRole="button"
        onPress={() => onPressPhase(dayIndex)}
        style={({ pressed }) => [styles.column, pressed && styles.pressed]}
      >
        {lines}
        <View style={styles.marks} />
        <View style={[styles.capsule, styles.earlierCapsule]}>
          <TimelineDot kind="earlier" night={false} />
        </View>
        <Text style={styles.label}>…</Text>
      </Pressable>
    );
  }

  const nightOnly = dayState === 'hidden';
  const label = isToday
    ? 'Today'
    : nightState === 'upcoming'
      ? shortLabel(getPhaseLabel(getPhasePositionAtIndex(nightIndex), startingNight))
      : `Day ${day.day}`;

  return (
    <View style={styles.column}>
      {lines}
      <View style={styles.marks}>
        <View style={styles.markCell}>
          <PhaseDeathMarks deaths={deathsByPhase.get(nightIndex)} />
        </View>
        <View style={styles.markCell}>
          <PhaseDeathMarks deaths={deathsByPhase.get(dayIndex)} />
        </View>
      </View>
      <View
        style={[
          styles.capsule,
          isToday && styles.todayCapsule,
          nightState === 'upcoming' && styles.upcomingCapsule,
        ]}
      >
        {nightOnly ? null : (
          <View
            style={[
              styles.innerLine,
              dayState === 'past' ? styles.pastInnerLine : styles.upcomingInnerLine,
            ]}
          />
        )}
        <CapsuleDot
          activeIndex={activeIndex}
          endDay={nightState === 'upcoming' && today !== undefined && day.day === today + 1}
          index={nightIndex}
          onPressPhase={onPressPhase}
          startingNight={startingNight}
          state={nightState}
          todayIndex={todayIndex}
        />
        {nightOnly ? (
          <View style={styles.dotSlot} />
        ) : (
          <CapsuleDot
            activeIndex={activeIndex}
            index={dayIndex}
            onPressPhase={onPressPhase}
            startingNight={startingNight}
            state={dayState}
            todayIndex={todayIndex}
          />
        )}
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          day.day === activeDay && styles.activeLabel,
          isToday && styles.todayLabel,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

type CapsuleDotProps = {
  activeIndex: number;
  endDay?: boolean;
  index: number;
  startingNight: PhaseTimelineViewProps['startingNight'];
  state: 'past' | 'upcoming' | 'hidden';
  todayIndex?: number;
  onPressPhase: (index: number) => void;
};

function CapsuleDot({
  activeIndex,
  endDay,
  index,
  startingNight,
  state,
  todayIndex,
  onPressPhase,
}: CapsuleDotProps) {
  const label = getPhaseLabel(getPhasePositionAtIndex(index), startingNight);
  const active = index === activeIndex;
  if (state === 'hidden') return <View style={styles.dotSlot} />;
  return (
    <Pressable
      accessibilityLabel={endDay ? `End day and go to ${label}` : `Go to ${label}`}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      disabled={active}
      hitSlop={{ bottom: 10, left: 2, right: 2, top: 10 }}
      onPress={() => onPressPhase(index)}
      style={({ pressed }) => [styles.dotSlot, pressed && styles.pressed]}
    >
      <TimelineDot
        endDay={endDay}
        kind={state}
        night={index % 2 === 0}
        today={index === todayIndex && !active}
        viewed={active}
      />
    </Pressable>
  );
}

/** "Night 6" -> "N6". */
function shortLabel(label: string) {
  return `${label[0]}${label.split(' ')[1]}`;
}
