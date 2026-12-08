import { useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';

/**
 * Drag along a timeline to glide across phases. `getIndexAt` maps a fraction of the measured
 * width to a phase index (null to ignore); `onGlide` runs each time that phase changes.
 */
export function usePhaseGlide(
  activeIndex: number,
  getIndexAt: (fraction: number) => number | null,
  onGlide: (index: number) => void,
) {
  const width = useRef(0);
  const glideIndex = useRef(activeIndex);

  function glideTo(x: number) {
    if (width.current <= 0) return;
    const index = getIndexAt(x / width.current);
    if (index === null || index === glideIndex.current) return;
    glideIndex.current = index;
    onGlide(index);
  }

  // Horizontal drags glide across phases; vertical drags still scroll the screen.
  const gesture = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onStart((event) => {
      glideIndex.current = activeIndex;
      glideTo(event.x);
    })
    .onUpdate((event) => glideTo(event.x));

  function onLayout(event: LayoutChangeEvent) {
    width.current = event.nativeEvent.layout.width;
  }

  return { gesture, onLayout };
}
