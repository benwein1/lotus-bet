import { forwardRef, useImperativeHandle, useRef } from 'react';
import { View } from 'react-native';
import PagerView, {
  type PageScrollStateChangedNativeEvent,
  type PagerViewOnPageScrollEventData,
  type PagerViewOnPageSelectedEvent,
} from 'react-native-pager-view';

import Animated, { useEvent, useHandler } from '@/components/animated';

import type { PagerHandle, PagerProps } from './pager-types';

const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

/**
 * Pages that move with the finger — the native half.
 *
 * `react-native-pager-view` is native-only: it imports
 * `react-native/Libraries/Utilities/codegenNativeCommands`, which does not
 * exist on web, and the import alone fails the whole web bundle. So this is
 * the smallest piece that genuinely differs per platform, split off rather
 * than guarded, with `pager.web.tsx` beside it.
 *
 * Everything around it — the collapsing header, the levelling, the tab row —
 * lives once in `tab-pager.tsx`.
 */
export const Pager = forwardRef<PagerHandle, PagerProps>(function Pager(
  { initialIndex, progress, onSettled, onGestureStart, style, children },
  ref
) {
  const pager = useRef<PagerView>(null);

  const onPageScroll = usePagerScrollHandler((e) => {
    'worklet';
    progress.value = e.position + e.offset;
  });

  useImperativeHandle(
    ref,
    () => ({
      goTo: (index, animated) => {
        if (animated) pager.current?.setPage(index);
        else pager.current?.setPageWithoutAnimation(index);
      },
    }),
    []
  );

  return (
    <AnimatedPagerView
      ref={pager as never}
      style={style}
      initialPage={initialIndex}
      onPageScroll={onPageScroll}
      onPageSelected={(e: PagerViewOnPageSelectedEvent) => onSettled(e.nativeEvent.position)}
      onPageScrollStateChanged={(e: PageScrollStateChangedNativeEvent) => {
        if (e.nativeEvent.pageScrollState === 'dragging') onGestureStart();
      }}
    >
      {/* The pager lays each child out at its own size, and Android would
          otherwise flatten a view this plain out of the hierarchy. */}
      {mapPages(children, (page, i) => (
        <View key={i} collapsable={false} className="flex-1">
          {page}
        </View>
      ))}
    </AnimatedPagerView>
  );
});

/** `React.Children.map` without its key-prefixing, which the pager dislikes. */
function mapPages(
  children: React.ReactNode,
  render: (page: React.ReactNode, index: number) => React.ReactNode
) {
  return (Array.isArray(children) ? children : [children]).map(render);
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
