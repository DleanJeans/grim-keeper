import { ChevronRight, Undo2 } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { DayChipButton } from '@/components/game/day-chip-button';
import { Text } from '@/components/text';
import { colors } from '@/theme/colors';

const cardColors = colors.dayCard;

type DayControlsProps = {
  canUndo: boolean;
  /** Today's day number. */
  today: number;
  viewingToday: boolean;
  onEndDay: () => void;
  onGoToToday: () => void;
  onUndo: () => void;
};

/** The bar under the stacked timeline: Undo, which day is today, and End day. */
export function DayControls({
  canUndo,
  today,
  viewingToday,
  onEndDay,
  onGoToToday,
  onUndo,
}: DayControlsProps) {
  return (
    <View style={styles.bar}>
      <DayChipButton
        disabled={!canUndo}
        icon={Undo2}
        label="Undo"
        onPress={onUndo}
        variant="ghost"
      />
      {viewingToday ? (
        <Text numberOfLines={1} style={styles.today}>
          Today is <Text style={styles.todayDay}>Day {today}</Text>
        </Text>
      ) : (
        <Pressable
          accessibilityLabel={`Back to today, Day ${today}`}
          accessibilityRole="button"
          hitSlop={8}
          onPress={onGoToToday}
          style={({ pressed }) => [styles.todayButton, pressed && styles.pressed]}
        >
          <Text numberOfLines={1} style={[styles.today, styles.todayLink]}>
            Back to Day {today}
          </Text>
        </Pressable>
      )}
      <DayChipButton
        icon={ChevronRight}
        iconAfter
        label="End day"
        onPress={onEndDay}
        variant="gold"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    borderTopColor: cardColors.controlDivider,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingTop: 9,
  },
  pressed: { opacity: 0.65 },
  today: {
    color: colors.gameTextMuted,
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  todayButton: { flex: 1 },
  todayDay: { color: cardColors.badgeText },
  todayLink: { color: cardColors.badgeText, textDecorationLine: 'underline' },
});
