import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  View,
  type RefreshControlProps,
} from 'react-native';
import PagerView, {
  type PageScrollStateChangedNativeEvent,
  type PagerViewOnPageScrollEventData,
  type PagerViewOnPageSelectedEvent,
} from 'react-native-pager-view';

import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useEvent,
  useHandler,
  useSharedValue,
  type SharedValue,
} from '@/components/animated';
import { ContentWidth } from '@/components/screen';
import { UnderlineTabs } from '@/components/underline-tabs';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useColors } from '@/providers/theme-provider';

const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

/**
 * A header, a tab row that sticks, and pages that move with the finger.
 *
 * Profile and group detail were the same screen twice — a header, a row of
 * tabs, and one of N bodies picked by `useState` — so this is one component
 * rather than two implementations of the same gesture.
 *
 * **Three things move independently, and that separation is the point.** The
 * pager moves *horizontally* and nothing else does, so changing tabs cannot
 * drag the header or the tab row sideways. The header moves *vertically*, out
 * of the way as you scroll, because Profile's is some 320px and a screen that
 * spends that permanently has no room left for the grid. The tab row moves
 * vertically only until it reaches the top, and then stays.
 *
 * The horizontal gesture belongs to the pager, and on Profile that had to be
 * taken off the navigator first: the three root tabs are a pager too, so a
 * drag there used to pull the whole screen toward Groups. See
 * `app/(tabs)/_layout.tsx`.
 */
export function TabPager<T extends string>({
  tabs,
  value,
  onChange,
  variant = 'ramp',
  header,
  renderPage,
  bottomInset = 0,
  stickyTop = 0,
  refreshing = false,
  onRefresh,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  variant?: 'ramp' | 'even';
  /** Scrolls away vertically; never moves horizontally. */
  header: React.ReactNode;
  /** One page per tab. Each gets its own vertical scroll. */
  renderPage: (key: T, index: number) => React.ReactNode;
  /** Room for the floating tab bar, from `useTabBarInset()`. */
  bottomInset?: number;
  /**
   * How much to leave above the tab row once it has come to rest.
   *
   * Group detail floats a `DetailTopBar` over its top at a higher `zIndex`,
   * so a row that collapsed all the way to zero would end up underneath the
   * back chevron. Profile sits inside a top safe area and reserves nothing.
   */
  stickyTop?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const colors = useColors();
  const reduced = useReducedMotion();
  const { height: viewport } = useWindowDimensions();

  const pager = useRef<PagerView>(null);
  const index = Math.max(
    0,
    tabs.findIndex((tab) => tab.key === value)
  );

  // Where the pager is, as a fractional tab index — 1.5 is halfway between the
  // second and third tabs. Written on the UI thread from the pager's own
  // scroll, because a JS callback per frame arrives late and the ramp would
  // visibly trail the content it is describing.
  const progress = useSharedValue(index);
  const onPagerScroll = usePagerScrollHandler((e) => {
    'worklet';
    progress.value = e.position + e.offset;
  });

  // How far the active page has scrolled, and so how far the header has
  // travelled up. One value rather than one per page: the header is a single
  // object and must not jump when the pager settles on a neighbour.
  const scrollY = useSharedValue(0);
  const active = useSharedValue(index);

  const [headerHeight, setHeaderHeight] = useState(0);
  const [tabsHeight, setTabsHeight] = useState(0);
  const topInset = headerHeight + tabsHeight;
  // How far the header may travel: all of its own height, less whatever has
  // to stay clear at the top.
  const collapse = Math.max(0, headerHeight - stickyTop);

  // Each page registers itself so a neighbour can be brought level with the
  // active one before it slides into view.
  const pages = useRef<Record<number, PageHandle>>({});
  const register = useCallback((i: number, handle: PageHandle | null) => {
    if (handle) pages.current[i] = handle;
    else delete pages.current[i];
  }, []);

  /**
   * Bring the other pages level with this one, so the header does not drop
   * back down when the pager settles somewhere new.
   *
   * Only pages *behind* the current collapse are moved. One already scrolled
   * further keeps its place — losing where somebody had read to is worse than
   * a header that is already out of the way staying there.
   */
  const levelPages = useCallback(() => {
    if (!collapse) return;
    const collapsed = Math.min(scrollY.value, collapse);
    Object.entries(pages.current).forEach(([key, page]) => {
      if (Number(key) === active.value) return;
      if (page.offset() < collapsed) page.scrollTo(collapsed);
    });
  }, [active, collapse, scrollY]);

  const settle = useCallback(
    (next: number) => {
      active.value = next;
      const key = tabs[next]?.key;
      if (key !== undefined && key !== value) onChange(key);
    },
    [active, onChange, tabs, value]
  );

  // Which page the pager is actually showing. `value` can also change from
  // outside — a screen restoring a tab, say — and only a genuine mismatch
  // should move the pager, or every settle would bounce it back.
  const shown = useRef(index);

  const goTo = useCallback(
    (next: number) => {
      // Level first, then move: the destination has to be in the right place
      // before it slides in, or it arrives and then corrects itself.
      levelPages();
      shown.current = next;
      // Motion is neutralised rather than removed: the page still changes, it
      // just stops travelling to get there.
      if (reduced) pager.current?.setPageWithoutAnimation(next);
      else pager.current?.setPage(next);
      // The pager reports `onPageSelected` for a programmatic move too, but
      // only on arrival. Settling now keeps the label and the ramp from
      // waiting out the animation.
      settle(next);
    },
    [levelPages, reduced, settle]
  );

  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    pager.current?.setPage(index);
    active.value = index;
  }, [active, index]);

  const headerStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    // The header slides over the pages, so it needs a ground of its own.
    backgroundColor: colors.canvas,
    // Up by as much as has been scrolled and no further than `collapse`,
    // which is what leaves the tab row resting at the top.
    transform: [{ translateY: -Math.min(scrollY.value, collapse) }],
  }));

  return (
    <View className="flex-1">
      <AnimatedPagerView
        ref={pager as never}
        // Until the header has been measured the pages have no top inset, and
        // showing them would mean one frame of content under the header
        // followed by a jump. It is measured on the first layout pass.
        style={{ flex: 1, opacity: topInset ? 1 : 0 }}
        initialPage={index}
        onPageScroll={onPagerScroll}
        onPageSelected={(e: PagerViewOnPageSelectedEvent) => {
          shown.current = e.nativeEvent.position;
          settle(e.nativeEvent.position);
        }}
        onPageScrollStateChanged={(e: PageScrollStateChangedNativeEvent) => {
          // The one moment worth levelling on: a gesture has started, but no
          // neighbour is meaningfully visible yet.
          if (e.nativeEvent.pageScrollState === 'dragging') levelPages();
        }}
      >
        {tabs.map((tab, i) => (
          <View key={tab.key} collapsable={false} className="flex-1">
            <Page
              index={i}
              active={active}
              scrollY={scrollY}
              register={register}
              topInset={topInset}
              bottomInset={bottomInset}
              // Every page must be able to scroll the header away, or the
              // header pops back down on a tab whose content is short.
              minHeight={viewport + collapse}
              refreshControl={
                onRefresh ? (
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    tintColor={colors.textTertiary}
                    // Otherwise the spinner comes down behind the header.
                    progressViewOffset={topInset}
                  />
                ) : undefined
              }
            >
              {renderPage(tab.key, i)}
            </Page>
          </View>
        ))}
      </AnimatedPagerView>

      {/* After the pager in paint order as well as above it in `zIndex`, so it
          sits over the content on every platform. */}
      <Animated.View style={headerStyle}>
        <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>{header}</View>
        {/* The row carries the screen gutter and one gap for both callers.
            Profile used 18px above it and group detail 22px, which is the
            kind of drift a shared component exists to end. */}
        <View onLayout={(e) => setTabsHeight(e.nativeEvent.layout.height)} className="pt-[18px]">
          <ContentWidth className="px-gutter">
            <UnderlineTabs
              tabs={tabs}
              value={value}
              variant={variant}
              progress={progress}
              onChange={(key) => {
                const next = tabs.findIndex((tab) => tab.key === key);
                if (next >= 0) goTo(next);
              }}
            />
          </ContentWidth>
        </View>
      </Animated.View>
    </View>
  );
}

interface PageHandle {
  /** This page's offset, read from JS when levelling. */
  offset: () => number;
  scrollTo: (y: number) => void;
}

/**
 * One page's vertical scroll.
 *
 * Its own component so it can own its own scroll handler: that handler has to
 * run on the UI thread to keep the header smooth, and a hook cannot be called
 * in a loop over the tabs.
 */
function Page({
  index,
  active,
  scrollY,
  register,
  topInset,
  bottomInset,
  minHeight,
  refreshControl,
  children,
}: {
  index: number;
  active: SharedValue<number>;
  scrollY: SharedValue<number>;
  register: (i: number, handle: PageHandle | null) => void;
  topInset: number;
  bottomInset: number;
  minHeight: number;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  children: React.ReactNode;
}) {
  const own = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      own.value = e.contentOffset.y;
      // Only the page somebody is looking at drives the header. Without this
      // guard a levelling scroll on a neighbour would move it.
      if (active.value === index) scrollY.value = e.contentOffset.y;
    },
  });

  return (
    <Animated.ScrollView
      ref={(node: ScrollView | null) =>
        register(
          index,
          node
            ? {
                offset: () => own.value,
                scrollTo: (y) => node.scrollTo({ y, animated: false }),
              }
            : null
        )
      }
      onScroll={onScroll}
      scrollEventThrottle={16}
      refreshControl={refreshControl}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: topInset, paddingBottom: bottomInset, minHeight }}
    >
      {children}
    </Animated.ScrollView>
  );
}

/**
 * The pager's scroll as a Reanimated event handler.
 *
 * `onPageScroll` is a native direct event, so it can be handled on the UI
 * thread the same way a scroll can — which is the difference between a ramp
 * that tracks the finger and one that trails it.
 */
function usePagerScrollHandler(onPageScroll: (e: PagerViewOnPageScrollEventData) => void) {
  const handlers = { onPageScroll };
  const { doDependenciesDiffer } = useHandler(handlers as never);

  return useEvent(
    (event: PagerViewOnPageScrollEventData & { eventName: string }) => {
      'worklet';
      if (event.eventName.endsWith('onPageScroll')) onPageScroll(event);
    },
    ['onPageScroll'],
    doDependenciesDiffer
  ) as never;
}
