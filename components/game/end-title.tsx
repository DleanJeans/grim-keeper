import { StyleSheet, View } from 'react-native';

import { END_RESULT_STYLES } from '@/components/game/end-result-style';
import { Text } from '@/components/text';
import { colors } from '@/theme/colors';
import type { GameResult } from '@/types/game';

type EndTitleProps = {
  /** The result as shown, such as "Won" or "Good won". */
  label: string;
  result: GameResult;
};

/** The Day card title while the end node is selected: "The End" and the result. */
export function EndTitle({ label, result }: EndTitleProps) {
  const { Icon, ring } = END_RESULT_STYLES[result];
  return (
    <View style={styles.container}>
      <Text style={styles.title}>The End</Text>
      <View style={[styles.badge, badgeStyles[result]]}>
        <Icon color={ring} size={12} strokeWidth={3.2} />
        <Text style={[styles.badgeText, labelStyles[result]]}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 11.5, fontWeight: '900' },
  container: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 10, minHeight: 32 },
  title: { color: colors.dayCard.title, fontFamily: 'IMFellEnglishSC', fontSize: 24 },
});

const badgeStyles = StyleSheet.create({
  draw: { backgroundColor: END_RESULT_STYLES.draw.background },
  lost: { backgroundColor: END_RESULT_STYLES.lost.background },
  won: { backgroundColor: END_RESULT_STYLES.won.background },
});

const labelStyles = StyleSheet.create({
  draw: { color: END_RESULT_STYLES.draw.ring },
  lost: { color: END_RESULT_STYLES.lost.ring },
  won: { color: END_RESULT_STYLES.won.ring },
});
