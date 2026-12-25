import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View, type LayoutRectangle } from 'react-native';

import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from '@/components/animated';
import { PressableScale, selectionTap } from '@/components/ui';
import { useColors } from '@/providers/theme-provider';

/**
 * A row of tabs with a rule under the current one.
 *
 * Underlines rather than a segmented control because there are four of them
 * and one is called "Live Bets": four equal slots give each label about 85px
 * and that one needs most of it. A row that scrolls can let every label keep
 * its own width, and the ramp says which is current without a filled pill
 * competing with the content below.
 *
 * The two variants are drawn differently as well as laid out differently.
 * `ramp`, on the group, carries the mark's green-to-blue under a label with no
 * frame around it. `even`, on the profile, is a plain black rule on a hairline
 * that runs the width of the row, because what hangs off it is a wall of solid
 * colour and a coloured underline would read as one more tile.
 */
export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
  variant = 'ramp',
  progress,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  /**
   * `ramp` lets labels keep their own width and scrolls, because the group has
   * four tabs and one is called "Live Bets"; `even` divides the width into
   * equal columns, because the profile has three short words.
   */
  variant?: 'ramp' | 'even';
  /**
   * Where the pager is, as a fractional tab index — 1.5 means halfway between
   * the second and third tabs. Supplied by `TabPager`, written on the UI
   * thread from the pager's own scroll, so the ramp travels with the finger
   * instead of jumping once the gesture is over.
   *
   * Optional: without it the ramp simply sits under `value`, which is what a
   * tab row with no pager under it wants.
   */
  progress?: SharedValue<number>;
}) {
  const colors = useColors();

  const even = variant === 'even';
  const index = Math.max(
    0,
    tabs.findIndex((tab) => tab.key === value)
  );

  // Where each tab sits in the row. The ramp interpolates between these, so a
  // half-finished swipe puts it half-way — and the figures have to be measured
  // rather than computed, because the `ramp` variant's labels are each as wide
  // as their own word.
  const [frames, setFrames] = useState<Record<number, LayoutRectangle>>({});
  const measured = tabs.every((_, i) => frames[i] !== undefined);

  // A fallback for the frames arriving a frame late, and for callers with no
  // pager: both leave the ramp under the current tab rather than at zero.
  const fallback = useSharedValue(index);
  useEffect(() => {
    fallback.value = index;
  }, [fallback, index]);
  const travel = progress ?? fallback;

  // Everything the ramp needs is in this one object, the static half
  // included. A Reanimated style and a `className` on the same component do
  // not both survive the merge on native (CLAUDE.md §4), and the half that
  // goes takes its layout with it.
  const ramp = useAnimatedStyle(() => {
    const base = {
      position: 'absolute' as const,
      bottom: 0,
      left: 0,
      height: 2,
      overflow: 'hidden' as const,
      borderRadius: 1,
    };
    if (!measured) return { ...base, opacity: 0, width: 0 };
    const xs = tabs.map((_, i) => frames[i]?.x ?? 0);
    const widths = tabs.map((_, i) => frames[i]?.width ?? 0);
    // `interpolate` needs two points to describe a line. One tab has nowhere
    // to travel, so it gets its own frame and no interpolation.
    if (tabs.length < 2) {
      return { ...base, opacity: 1, transform: [{ translateX: xs[0] ?? 0 }], width: widths[0] ?? 0 };
    }
    const input = tabs.map((_, i) => i);
    const clamped = Math.min(Math.max(travel.value, 0), tabs.length - 1);
    return {
      ...base,
      opacity: 1,
      transform: [{ translateX: interpolate(clamped, input, xs) }],
      width: interpolate(clamped, input, widths),
    };
  });

  // On the scrolling variant the current tab can be off the right edge — four
  // labels are wider than the screen. Bring it into view when it changes.
  const scroller = useRef<ScrollView>(null);
  useEffect(() => {
    if (even || !measured) return;
    const frame = frames[index];
    if (!frame) return;
    scroller.current?.scrollTo({ x: Math.max(0, frame.x - 24), animated: true });
    // `frames` is deliberately absent: it changes identity on every measure
    // pass, and re-running this would fight a scroll already in flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [even, index, measured]);

  const row = (
    <View className={`relative flex-row ${even ? 'border-b border-hairline' : 'gap-[22px] pr-6'}`}>
      {tabs.map((tab, i) => {
        const active = tab.key === value;
        return (
          <PressableScale
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            aria-selected={active}
            accessibilityLabel={tab.label}
            scaleTo={0.97}
            // Three equal columns is a claim about this tab's share of the
            // ROW, and the row sees the outer box — everything in `className`
            // lands on the inner one. Without this the three labels bunch at
            // the left instead of dividing the width.
            grow={even}
            onLayout={(e) => {
              const next = e.nativeEvent.layout;
              setFrames((prev) => {
                const old = prev[i];
                // Layout fires on every re-render with the same numbers;
                // storing them again would loop through the measure effect.
                if (old && old.x === next.x && old.width === next.width) return prev;
                return { ...prev, [i]: next };
              });
            }}
            onPress={() => {
              if (active) return;
              selectionTap();
              onChange(tab.key);
            }}
            className={`justify-center ${even ? 'h-[44px] items-center' : 'min-h-[44px] pb-[11px]'}`}
          >
            <Text
              className={
                even
                  ? `text-[14px] ${active ? 'font-bold text-primary' : 'font-semibold text-secondary'}`
                  : `text-subhead ${active ? 'font-semibold text-primary' : 'font-medium text-secondary'}`
              }
            >
              {tab.label}
            </Text>
          </PressableScale>
        );
      })}

      {/* One ramp for the whole row, travelling between the tabs, rather than
          one drawn inside whichever tab is current. A per-tab indicator can
          only appear and disappear; this one can be half-way. */}
      <Animated.View style={ramp}>
        {even ? (
          <View style={{ flex: 1, backgroundColor: colors.text }} />
        ) : (
          <LinearGradient
            colors={[colors.markFrom, colors.markTo]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ flex: 1 }}
          />
        )}
      </Animated.View>
    </View>
  );

  if (even) return row;

  return (
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false}>
      {row}
    </ScrollView>
  );
}
