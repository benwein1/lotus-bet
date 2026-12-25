import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { useSharedValue } from '@/components/animated';
import { Pager } from '@/components/pager';
import type { PagerHandle } from '@/components/pager-types';
import { ContentWidth } from '@/components/screen';
import { UnderlineTabs } from '@/components/underline-tabs';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useColors } from '@/providers/theme-provider';

/**
 * One long page whose last part is a set of tabs.
 *
 * Profile's header is most of a screen tall. `TabPager` floats its header over
 * the pages, so a drag that starts on the header scrolls nothing, and at this
 * height that is a screen that does not scroll wherever you put your thumb.
 * Here the header is ordinary content in an ordinary scroll: it moves because
 * the page moves, the tab row sticks when it reaches the top, and the pager
 * under it is exactly as tall as the tab you are on.
 *
 * The cost is that the tabs share one scroll position, which on a grid of
 * squares nobody notices.
 */
export function ScrollTabs<T extends string>({
  tabs,
  value,
  onChange,
  header,
  renderPage,
  bottomInset = 0,
  refreshing = false,
  onRefresh,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  header: React.ReactNode;
  renderPage: (key: T) => React.ReactNode;
  /** Room for the floating tab bar, from `useTabBarInset()`. */
  bottomInset?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const colors = useColors();
  const reduced = useReducedMotion();
  const pager = useRef<PagerHandle>(null);
  const index = Math.max(
    0,
    tabs.findIndex((tab) => tab.key === value)
  );
  const progress = useSharedValue(index);

  const [viewport, setViewport] = useState(0);
  const [tabsHeight, setTabsHeight] = useState(0);
  const [heights, setHeights] = useState<Record<number, number>>({});

  // Never shorter than what is left under a stuck tab row. Without the floor,
  // moving from a long tab to an empty one shortens the page, the scroll is
  // clamped, and the header falls back into view under your finger.
  const floor = Math.max(0, viewport - tabsHeight - bottomInset);
  const height = Math.max(floor, heights[index] ?? 0);

  // Which page the pager is showing. Only a genuine mismatch moves it, or
  // every settle would bounce it back.
  const shown = useRef(index);
  const settle = useCallback(
    (next: number) => {
      shown.current = next;
      const key = tabs[next]?.key;
      if (key !== undefined && key !== value) onChange(key);
    },
    [onChange, tabs, value]
  );

  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    pager.current?.goTo(index, !reduced);
  }, [index, reduced]);

  return (
    <ScrollView
      onLayout={(event) => setViewport(event.nativeEvent.layout.height)}
      stickyHeaderIndices={[1]}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: bottomInset }}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.textTertiary}
          />
        ) : undefined
      }
    >
      <View>{header}</View>

      <View
        onLayout={(event) => setTabsHeight(event.nativeEvent.layout.height)}
        // Stuck, it has the page passing underneath, so it needs a ground.
        className="bg-canvas"
      >
        <ContentWidth className="px-4">
          <UnderlineTabs
            tabs={tabs}
            value={value}
            variant="even"
            progress={progress}
            onChange={(key) => {
              const next = tabs.findIndex((tab) => tab.key === key);
              if (next < 0) return;
              pager.current?.goTo(next, !reduced);
              // Settled now rather than on arrival, so the label and the
              // page's height do not wait out the animation.
              settle(next);
            }}
          />
        </ContentWidth>
      </View>

      <Pager
        ref={pager}
        initialIndex={index}
        progress={progress}
        style={{ height }}
        onSettled={settle}
        onGestureStart={() => {}}
      >
        {tabs.map((tab, i) => (
          <View
            key={tab.key}
            onLayout={(event) => {
              const next = Math.ceil(event.nativeEvent.layout.height);
              setHeights((was) => (was[i] === next ? was : { ...was, [i]: next }));
            }}
          >
            {renderPage(tab.key)}
          </View>
        ))}
      </Pager>
    </ScrollView>
  );
}
