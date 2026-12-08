import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

export const TIMELINE_DOT_SIZE = 14;
export const TIMELINE_CURRENT_DOT_SIZE = 20;
const cardColors = colors.dayCard;

type TimelineDotProps = {
  /** Gold dashed with a chevron: tapping it ends the day. */
  endDay?: boolean;
  kind: 'earlier' | 'past' | 'upcoming';
  night: boolean;
  /** Ringed in gold: today's latest phase while looking at another one. */
  today?: boolean;
  /** The phase being looked at. */
  viewed?: boolean;
};

/** One phase on the Day card timeline. Draws only the dot; the caller handles presses. */
export function TimelineDot({ endDay, kind, night, today, viewed }: TimelineDotProps) {
  if (viewed) {
    return <View style={styles.currentDot} />;
  }
  if (today) {
    return (
      <View style={styles.todayDot}>
        <View style={styles.todayCenter} />
      </View>
    );
  }
  if (kind === 'upcoming' && endDay) {
    return (
      <View style={[styles.dot, styles.upcomingDot, styles.endDayDot]}>
        <ChevronRight color={cardColors.currentDot} size={9} strokeWidth={3.4} />
      </View>
    );
  }
  return (
    <View
      style={[
        styles.dot,
        night ? styles.nightDot : styles.dayDot,
        kind === 'past' && styles.pastDot,
        kind === 'upcoming' && styles.upcomingDot,
        kind === 'earlier' && styles.earlierDot,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  currentDot: {
    backgroundColor: cardColors.currentDot,
    borderRadius: TIMELINE_CURRENT_DOT_SIZE / 2,
    boxShadow: `0 0 0 4px ${cardColors.currentHalo}`,
    height: TIMELINE_CURRENT_DOT_SIZE,
    width: TIMELINE_CURRENT_DOT_SIZE,
  },
  dayDot: { backgroundColor: cardColors.dayDot },
  dot: {
    alignItems: 'center',
    borderColor: cardColors.dotBorder,
    borderRadius: TIMELINE_DOT_SIZE / 2,
    borderWidth: 2,
    height: TIMELINE_DOT_SIZE,
    justifyContent: 'center',
    width: TIMELINE_DOT_SIZE,
  },
  earlierDot: { backgroundColor: 'transparent', borderStyle: 'dotted' },
  endDayDot: {
    borderColor: cardColors.currentDot,
    height: TIMELINE_DOT_SIZE + 2,
    width: TIMELINE_DOT_SIZE + 2,
  },
  nightDot: { backgroundColor: cardColors.nightDot },
  pastDot: { borderColor: cardColors.pastDotBorder },
  todayCenter: {
    backgroundColor: cardColors.currentDot,
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  todayDot: {
    alignItems: 'center',
    backgroundColor: cardColors.background,
    borderColor: cardColors.currentDot,
    borderRadius: TIMELINE_CURRENT_DOT_SIZE / 2,
    borderWidth: 2.5,
    height: TIMELINE_CURRENT_DOT_SIZE,
    justifyContent: 'center',
    width: TIMELINE_CURRENT_DOT_SIZE,
  },
  upcomingDot: { backgroundColor: 'transparent', borderStyle: 'dashed' },
});
