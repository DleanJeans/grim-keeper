import { Pressable, StyleSheet, View } from 'react-native';

import { END_RESULT_STYLES } from '@/components/game/end-result-style';
import { Text } from '@/components/text';
import { colors } from '@/theme/colors';
import type { GameResult } from '@/types/game';

const NODE_SIZE = 22;
export const END_NODE_SLOT_SIZE = 26;
const SELECTED_NODE_SIZE = END_NODE_SLOT_SIZE;

type TimelineEndNodeProps = {
  /** Shown under the node, such as "Won". */
  label: string;
  result: GameResult;
  selected: boolean;
  onPress: () => void;
};

/**
 * The node after the last phase once the game has a result: a green tick, red cross or yellow
 * equals. Selecting it opens the end of the game, for confirming everyone's real role.
 */
export function TimelineEndNode({ label, result, selected, onPress }: TimelineEndNodeProps) {
  const { Icon } = END_RESULT_STYLES[result];
  const size = selected ? SELECTED_NODE_SIZE : NODE_SIZE;

  return (
    <Pressable
      accessibilityLabel={`End of game: ${label}`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.container, pressed && styles.pressed]}
    >
      <View style={styles.nodeSlot}>
        <View style={[styles.node, nodeStyles[result], selected && haloStyles[result]]}>
          <Icon color={colors.dayCard.endIcon} size={size * 0.62} strokeWidth={3.4} />
        </View>
      </View>
      <Text numberOfLines={1} style={[styles.label, labelStyles[result]]}>
        {label.toUpperCase()}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 4 },
  label: { fontSize: 9, fontWeight: '900' },
  node: {
    alignItems: 'center',
    borderRadius: SELECTED_NODE_SIZE / 2,
    borderWidth: 1.5,
    height: NODE_SIZE,
    justifyContent: 'center',
    width: NODE_SIZE,
  },
  nodeSlot: { alignItems: 'center', height: SELECTED_NODE_SIZE, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});

const nodeStyles = StyleSheet.create({
  draw: {
    backgroundColor: END_RESULT_STYLES.draw.fill,
    borderColor: END_RESULT_STYLES.draw.ring,
  },
  lost: {
    backgroundColor: END_RESULT_STYLES.lost.fill,
    borderColor: END_RESULT_STYLES.lost.ring,
  },
  won: {
    backgroundColor: END_RESULT_STYLES.won.fill,
    borderColor: END_RESULT_STYLES.won.ring,
  },
});

const haloStyles = StyleSheet.create({
  draw: {
    boxShadow: `0 0 0 4px ${END_RESULT_STYLES.draw.background}`,
    height: SELECTED_NODE_SIZE,
    width: SELECTED_NODE_SIZE,
  },
  lost: {
    boxShadow: `0 0 0 4px ${END_RESULT_STYLES.lost.background}`,
    height: SELECTED_NODE_SIZE,
    width: SELECTED_NODE_SIZE,
  },
  won: {
    boxShadow: `0 0 0 4px ${END_RESULT_STYLES.won.background}`,
    height: SELECTED_NODE_SIZE,
    width: SELECTED_NODE_SIZE,
  },
});

const labelStyles = StyleSheet.create({
  draw: { color: END_RESULT_STYLES.draw.ring },
  lost: { color: END_RESULT_STYLES.lost.ring },
  won: { color: END_RESULT_STYLES.won.ring },
});
