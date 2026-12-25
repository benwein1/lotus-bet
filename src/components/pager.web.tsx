import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import Animated, { runOnJS, useAnimatedScrollHandler } from '@/components/animated';

import type { PagerHandle, PagerProps } from './pager-types';

/** How long the scroll has to hold still before a page counts as arrived. */
const SETTLE_MS = 90;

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

  // Arrival is worked out from the scroll going quiet on a whole page.
  // react-native-web accepts `onMomentumScrollEnd` and never calls it, so a
  // swipe used to move the pages and leave the tab row, and the height of the
  // page under it, on the tab you had left.
  const settled = useRef(onSettled);
  const quiet = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    settled.current = onSettled;
  }, [onSettled]);
  useEffect(
    () => () => {
      if (quiet.current) clearTimeout(quiet.current);
    },
    []
  );
  const moved = useCallback((page: number) => {
    if (quiet.current) clearTimeout(quiet.current);
    const nearest = Math.round(page);
    if (Math.abs(page - nearest) > 0.02) return;
    quiet.current = setTimeout(() => settled.current(nearest), SETTLE_MS);
  }, []);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      if (e.layoutMeasurement.width > 0) {
        const page = e.contentOffset.x / e.layoutMeasurement.width;
        progress.value = page;
        runOnJS(moved)(page);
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
