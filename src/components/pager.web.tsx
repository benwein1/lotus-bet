import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import Animated, { useAnimatedScrollHandler } from '@/components/animated';

import type { PagerHandle, PagerProps } from './pager-types';

/**
 * Pages that move with the finger — the web half.
 *
 * `react-native-pager-view` is native-only and its import alone fails the web
 * bundle, so web gets a paging horizontal scroll view instead. It is the same
 * interaction by a different mechanism: the offset tracks the pointer, paging
 * snaps to a whole page, and the fractional position the tab row's ramp reads
 * comes off the scroll rather than off the pager.
 *
 * Everything around it — the collapsing header, the levelling, the tab row —
 * lives once in `tab-pager.tsx`. This file is only the part that could not be
 * shared.
 */
export const Pager = forwardRef<PagerHandle, PagerProps>(function Pager(
  { initialIndex, progress, onSettled, onGestureStart, style, children },
  ref
) {
  const view = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  // Scrolling to the initial page needs a width, which arrives a layout pass
  // later than the first render.
  const opened = useRef(false);

  const pages = Array.isArray(children) ? children : [children];

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      if (e.layoutMeasurement.width > 0) {
        progress.value = e.contentOffset.x / e.layoutMeasurement.width;
      }
    },
  });

  useImperativeHandle(
    ref,
    () => ({
      goTo: (index, animated) => {
        if (!width) return;
        view.current?.scrollTo({ x: index * width, animated });
      },
    }),
    [width]
  );

  return (
    <Animated.ScrollView
      ref={(node: ScrollView | null) => {
        view.current = node;
      }}
      style={style}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={onScroll}
      onScrollBeginDrag={onGestureStart}
      onMomentumScrollEnd={(e) => {
        const w = e.nativeEvent.layoutMeasurement.width;
        if (w > 0) onSettled(Math.round(e.nativeEvent.contentOffset.x / w));
      }}
      onLayout={(e) => {
        const next = e.nativeEvent.layout.width;
        setWidth(next);
        if (!opened.current && next > 0) {
          opened.current = true;
          // No animation: this is where the pager was asked to start, not
          // somewhere it travelled to.
          view.current?.scrollTo({ x: initialIndex * next, animated: false });
        }
      }}
    >
      {pages.map((page, i) => (
        // A paging scroll view needs each page to be exactly one viewport
        // wide, which the native pager works out for itself.
        <View key={i} style={{ width }}>
          {page}
        </View>
      ))}
    </Animated.ScrollView>
  );
});
