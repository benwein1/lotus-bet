import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

/**
 * Back, with somewhere to go when there is no history.
 *
 * A shared link or a refreshed tab opens a screen with nothing underneath it,
 * and `router.back()` there does nothing at all: a back button that is drawn,
 * pressed, and dead. Every screen that hides the navigation bar uses this.
 */
export function useGoBack(fallback: Href = '/(tabs)') {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  }, [fallback, router]);
}
