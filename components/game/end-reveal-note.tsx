import { Eye } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { END_RESULT_STYLES } from '@/components/game/end-result-style';
import { Text } from '@/components/text';
import { colors } from '@/theme/colors';
import type { GameResult } from '@/types/game';

type EndRevealNoteProps = {
  /** Players with a confirmed role. */
  confirmedCount: number;
  playerCount: number;
  result: GameResult;
};

/** Under the timeline at the end of the game: confirm real roles as the Storyteller reveals them. */
export function EndRevealNote({ confirmedCount, playerCount, result }: EndRevealNoteProps) {
  const { ring } = END_RESULT_STYLES[result];
  const progress = playerCount === 0 ? 0 : Math.min(1, confirmedCount / playerCount);
  return (
    <View
      accessibilityLabel={`Storyteller's reveal: ${confirmedCount} of ${playerCount} real roles confirmed`}
      accessible
      style={[styles.note, noteStyles[result]]}
    >
      <Eye color={ring} size={16} strokeWidth={2.6} />
      <View style={styles.copy}>
        <Text style={[styles.text, textStyles[result]]}>
          Storyteller's reveal: tap each player to confirm their real role
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, fillStyles[result], { width: `${progress * 100}%` }]} />
        </View>
      </View>
      <Text style={[styles.count, textStyles[result]]}>
        {confirmedCount}/{playerCount}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  copy: { flex: 1, gap: 5 },
  count: { fontSize: 12, fontWeight: '900' },
  fill: { borderRadius: 3, height: '100%' },
  note: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  text: { fontSize: 12, fontWeight: '700' },
  track: {
    backgroundColor: colors.dayCard.nightDot,
    borderRadius: 3,
    height: 5,
    overflow: 'hidden',
  },
});

const noteStyles = StyleSheet.create({
  draw: {
    backgroundColor: END_RESULT_STYLES.draw.background,
    borderColor: END_RESULT_STYLES.draw.fill,
  },
  lost: {
    backgroundColor: END_RESULT_STYLES.lost.background,
    borderColor: END_RESULT_STYLES.lost.fill,
  },
  won: {
    backgroundColor: END_RESULT_STYLES.won.background,
    borderColor: END_RESULT_STYLES.won.fill,
  },
});

const textStyles = StyleSheet.create({
  draw: { color: END_RESULT_STYLES.draw.ring },
  lost: { color: END_RESULT_STYLES.lost.ring },
  won: { color: END_RESULT_STYLES.won.ring },
});

const fillStyles = StyleSheet.create({
  draw: { backgroundColor: END_RESULT_STYLES.draw.fill },
  lost: { backgroundColor: END_RESULT_STYLES.lost.fill },
  won: { backgroundColor: END_RESULT_STYLES.won.fill },
});
