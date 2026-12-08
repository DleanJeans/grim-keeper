import 'expo-sqlite/localStorage/install';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { webStorage } from '@/utils/web-storage';

/** Stacked: nights above days, one column per day. Capsules: each night and day in one pill. */
export type TimelineStyle = 'capsules' | 'stacked';

type TimelineStyleState = {
  timelineStyle: TimelineStyle;
  setTimelineStyle: (style: TimelineStyle) => void;
};

/** How the Day card timeline looks; display only, kept per device. */
export const useTimelineStyleStore = create<TimelineStyleState>()(
  persist(
    (set) => ({
      timelineStyle: 'stacked',
      setTimelineStyle: (timelineStyle) => set({ timelineStyle }),
    }),
    {
      name: 'grim-keeper-timeline-style-v1',
      version: 1,
      storage: createJSONStorage(() => (process.env.EXPO_OS === 'web' ? webStorage : localStorage)),
      partialize: (state) => ({ timelineStyle: state.timelineStyle }),
    },
  ),
);
