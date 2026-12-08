import {
  getTimelineDays,
  getTimelinePhaseAt,
  getTimelinePhaseState,
} from '@/utils/phase-timeline-utils';

const days = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ day: index + 1, earlier: false }));

describe('getTimelineDays', () => {
  it('shows every day up to the next phase', () => {
    // Day 5 (index 9) is the last; Night 6 comes next.
    expect(getTimelineDays(5, 9, false)).toEqual(days(6));
  });

  it('stops at the last phase once the game has a result', () => {
    expect(getTimelineDays(5, 9, true)).toEqual(days(5));
  });

  it('folds the oldest days into an earlier column, keeping the active day', () => {
    // Day 9 is the last; Night 10 comes next: 10 days, 7 columns.
    const shown = getTimelineDays(9, 17, false);
    expect(shown).toHaveLength(7);
    expect(shown[0]).toEqual({ day: 4, earlier: true });
    expect(shown.at(-1)).toEqual({ day: 10, earlier: false });

    const early = getTimelineDays(2, 17, false);
    expect(early[0]).toEqual({ day: 1, earlier: true });
    expect(early[1]).toEqual({ day: 2, earlier: false });
  });
});

describe('getTimelinePhaseState', () => {
  it('marks the phase after the last one as upcoming, unless the game ended', () => {
    expect(getTimelinePhaseState(9, 9, false)).toBe('past');
    expect(getTimelinePhaseState(10, 9, false)).toBe('upcoming');
    expect(getTimelinePhaseState(11, 9, false)).toBe('hidden');
    expect(getTimelinePhaseState(10, 9, true)).toBe('hidden');
  });
});

describe('getTimelinePhaseAt', () => {
  it('splits each day column into its night and day', () => {
    const shown = days(3);
    expect(getTimelinePhaseAt(0.1, shown, 4, false)).toBe(0);
    expect(getTimelinePhaseAt(0.25, shown, 4, false)).toBe(1);
    expect(getTimelinePhaseAt(0.7, shown, 4, false)).toBe(4);
    // Day 3 (index 5) is the upcoming phase.
    expect(getTimelinePhaseAt(0.95, shown, 4, false)).toBe(5);
  });

  it('ignores the end node', () => {
    expect(getTimelinePhaseAt(0.99, days(3), 5, true)).toBeNull();
  });
});
