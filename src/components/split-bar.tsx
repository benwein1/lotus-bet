import { useEffect, useState } from 'react';
import { View } from 'react-native';

import Animated, { useAnimatedStyle, useSharedValue, withSpring } from '@/components/animated';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useColors } from '@/providers/theme-provider';
import { motion } from '@/theme';

/**
 * The two-sided bar: green in favour, red against, meeting at the split.
 *
 * Both halves are full-width and slide, rather than being given a width. A
 * width animates by re-laying the row out every frame, and `scaleX` — what
 * `OddsBar` does — squashes a rounded end into an oval. Sliding a full-width
 * pill under a clipped track keeps the ends round and costs a composite.
 *
 * `gap` separates the two into pills, as the feed draws them; without it they
 * meet flat inside one rounded bar, as the bet screen does.
 */
export function SplitBar({
  share,
  height,
  gap = 0,
  winner = null,
  label,
}: {
  /** Side A's percentage, 0–100. Side B is the rest. */
  share: number;
  height: number;
  gap?: number;
  /** Once called, the side that lost gives its colour up. */
  winner?: 'a' | 'b' | 'other' | null;
  /** What the bar says, for a screen reader: names and percentages. */
  label: string;
}) {
  const colors = useColors();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);

  const split = useSharedValue(share / 100);
  useEffect(() => {
    split.value = reduced ? share / 100 : withSpring(share / 100, motion.settle);
  }, [share, reduced, split]);

  // The seam only exists while there are two sides to separate. At 100–0 half
  // a gap would leave a nick at the end of a bar that should be whole.
  const seam = share > 0 && share < 100 ? gap / 2 : 0;
  const radius = gap > 0 ? height / 2 : 0;

  // Each style is one object, static half included: a Reanimated style in an
  // array with a plain one loses the plain one on native. See `odds-bar.tsx`.
  const a = useAnimatedStyle(() => ({
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width,
    height,
    borderRadius: radius,
    backgroundColor: winner === null || winner === 'a' ? colors.sideA : colors.surface3,
    transform: [{ translateX: (split.value - 1) * width - seam }],
  }));
  const b = useAnimatedStyle(() => ({
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width,
    height,
    borderRadius: radius,
    backgroundColor: winner === null || winner === 'b' ? colors.sideB : colors.surface3,
    transform: [{ translateX: split.value * width + seam }],
  }));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height, borderRadius: height / 2 }}
      className="w-full overflow-hidden"
    >
      {width > 0 && (
        <>
          <Animated.View style={a} />
          <Animated.View style={b} />
        </>
      )}
    </View>
  );
}
