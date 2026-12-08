import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { type TimelineStyle, useTimelineStyleStore } from '@/store/timeline-style-store';
import { colors } from '@/theme/colors';

const OPTIONS: { description: string; label: string; style: TimelineStyle }[] = [
  { description: 'Nights on top, days below', label: 'Stacked', style: 'stacked' },
  { description: 'Night and day in one pill', label: 'Capsules', style: 'capsules' },
];

/** Choose how the Day card timeline in a game looks. */
export function TimelineStyleSettingsCard() {
  const timelineStyle = useTimelineStyleStore((state) => state.timelineStyle);
  const setTimelineStyle = useTimelineStyleStore((state) => state.setTimelineStyle);

  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <Text selectable style={styles.title}>
          Day timeline
        </Text>
        <Text selectable style={styles.description}>
          How the nights and days look on the Day card in a game.
        </Text>
      </View>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {OPTIONS.map((option) => {
          const selected = option.style === timelineStyle;
          return (
            <Pressable
              accessibilityLabel={`${option.label} timeline`}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={option.style}
              onPress={() => setTimelineStyle(option.style)}
              style={({ pressed }) => [
                styles.option,
                pressed && styles.optionPressed,
                selected && styles.optionSelected,
              ]}
            >
              <Text style={styles.optionLabel}>{option.label}</Text>
              <Text style={styles.optionDescription}>{option.description}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderCurve: 'continuous',
    borderRadius: 10,
    borderWidth: 1,
    gap: 14,
    padding: 16,
  },
  copy: { gap: 6 },
  description: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  option: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  optionDescription: { color: colors.textMuted, fontSize: 12.5 },
  optionLabel: { color: colors.text, fontSize: 15, fontWeight: '700' },
  optionPressed: { backgroundColor: colors.surfacePressed },
  optionSelected: {
    borderColor: colors.primary,
    borderWidth: 2,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  options: { flexDirection: 'row', gap: 8 },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
});
