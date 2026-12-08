import { FlameKindling, HeartPulse, Skull } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { colors } from '@/theme/colors';
import type { PhaseDeaths } from '@/utils/phase-timeline-utils';

const DEATH_ICON_SIZE = 12;

type PhaseDeathMarksProps = {
  deaths?: PhaseDeaths;
};

/** The kills, executions and revives of one phase as small icons in a row, centered. */
export function PhaseDeathMarks({ deaths }: PhaseDeathMarksProps) {
  return (
    <View style={styles.row}>
      {deaths?.kills ? <DeathMark count={deaths.kills} kind="kill" /> : null}
      {deaths?.executions ? <DeathMark count={deaths.executions} kind="execution" /> : null}
      {deaths?.revives ? <DeathMark count={deaths.revives} kind="revive" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  count: { fontSize: 8.5, fontWeight: '900', lineHeight: DEATH_ICON_SIZE },
  executionCount: { color: colors.deathExecution },
  killCount: { color: colors.deathNight },
  mark: { alignItems: 'center', flexDirection: 'row' },
  reviveCount: { color: colors.reviveBorder },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 1,
    height: DEATH_ICON_SIZE,
    justifyContent: 'center',
  },
});

type DeathMarkProps = {
  count: number;
  kind: 'execution' | 'kill' | 'revive';
};

/** One icon for the executions, kills or revives in a phase, with a count when several. */
function DeathMark({ count, kind }: DeathMarkProps) {
  const execution = kind === 'execution';
  const revive = kind === 'revive';
  const Icon = revive ? HeartPulse : execution ? FlameKindling : Skull;
  const countStyle = revive
    ? styles.reviveCount
    : execution
      ? styles.executionCount
      : styles.killCount;
  const color = revive
    ? colors.reviveBorder
    : execution
      ? colors.deathExecution
      : colors.deathNight;
  return (
    <View
      accessibilityLabel={`${count} ${revive ? 'revived' : execution ? 'executed' : 'killed'}`}
      style={styles.mark}
    >
      <Icon color={color} size={DEATH_ICON_SIZE} strokeWidth={2.6} />
      {count > 1 ? <Text style={[styles.count, countStyle]}>{count}</Text> : null}
    </View>
  );
}
