import type { StyleProp, ViewStyle } from 'react-native';

import type { SharedValue } from '@/components/animated';

/**
 * The contract between `tab-pager.tsx` and whichever pager the platform has.
 *
 * Its own file because both `pager.tsx` and `pager.web.tsx` need it, and a
 * platform-split module cannot import the types from its own sibling — on web
 * `./pager` resolves to `pager.web.tsx`, which is to say to itself.
 */
export interface PagerHandle {
  goTo: (index: number, animated: boolean) => void;
}

export interface PagerProps {
  /** Which page to open on. */
  initialIndex: number;
  /**
   * Where the pager is, as a fractional page index — 1.5 is halfway between
   * the second and third pages. Written on the UI thread, which is what lets
   * the tab row's ramp track the finger rather than trail it.
   */
  progress: SharedValue<number>;
  /** A page has arrived and is now the current one. */
  onSettled: (index: number) => void;
  /** A drag has begun, before a neighbour is meaningfully visible. */
  onGestureStart: () => void;
  style?: StyleProp<ViewStyle>;
  /** One child per page. */
  children: React.ReactNode;
}
