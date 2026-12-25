import { View } from 'react-native';

import { Skeleton } from '@/components/ui';

/**
 * Screen-shaped placeholders.
 *
 * These mirror the real layout closely enough that content does not jump when
 * it lands — which is the whole point of a skeleton over a spinner.
 */

/** One feed card: an author row, the question's colour block, the bar, two buttons. */
export function FeedCardSkeleton() {
  return (
    <View
      style={{ borderRadius: 22 }}
      className="mx-4 mb-3 overflow-hidden border border-card-edge bg-surface"
    >
      <View className="flex-row items-center gap-2.5 px-3.5 py-3">
        <Skeleton width={34} height={34} radius={17} />
        <View className="gap-1.5">
          <Skeleton width={84} height={12} />
          <Skeleton width={120} height={10} />
        </View>
      </View>
      <Skeleton height={136} radius={0} />
      <View className="px-3.5 pb-3.5 pt-[15px]" style={{ gap: 13 }}>
        <Skeleton width={170} height={14} />
        <Skeleton height={7} radius={4} />
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Skeleton height={46} radius={14} />
          </View>
          <View className="flex-1">
            <Skeleton height={46} radius={14} />
          </View>
        </View>
        <Skeleton width={96} height={18} />
      </View>
    </View>
  );
}

export function BetFeedSkeleton() {
  return (
    <View>
      <FeedCardSkeleton />
      <FeedCardSkeleton />
    </View>
  );
}

/** The compact card used inside a group, not the feed. */
export function BetCardSkeleton() {
  return (
    <View className="mb-3 rounded-3xl border border-hairline bg-surface px-4 py-4">
      <View className="mb-3 flex-row items-center justify-between">
        <Skeleton width={110} height={11} />
        <Skeleton width={58} height={18} radius={9} />
      </View>
      <Skeleton height={16} />
      <View className="mt-2">
        <Skeleton width="65%" height={16} />
      </View>
      <View className="mt-4 flex-row items-end justify-between">
        <Skeleton width={62} height={24} />
        <Skeleton width={62} height={24} />
      </View>
      <View className="mt-2.5">
        <Skeleton height={6} radius={3} />
      </View>
    </View>
  );
}

/**
 * The Groups tab's shape, which is a grid of covers rather than a list of rows.
 *
 * Four, not three: an even number fills both columns, and a grid with one
 * half-empty row at the bottom reads as a list that failed to load rather than
 * as a grid that is still loading.
 */
export function GroupListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View className="-mx-[5px] flex-row flex-wrap" style={{ rowGap: 10 }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} className="w-1/2 px-[5px]">
          <Skeleton width="100%" height={168} radius={22} />
        </View>
      ))}
    </View>
  );
}

/** The bet screen: a question, the two sides, two buttons, the roster. */
export function BetSkeleton() {
  return (
    <View>
      <Skeleton height={24} />
      <View className="mt-2">
        <Skeleton width="55%" height={24} />
      </View>
      <View className="mt-3">
        <Skeleton width={190} height={12} />
      </View>
      <View className="mt-[18px]">
        <Skeleton height={176} radius={20} />
      </View>
      <View className="mt-3 flex-row gap-2">
        <View className="flex-1">
          <Skeleton height={50} radius={15} />
        </View>
        <View className="flex-1">
          <Skeleton height={50} radius={15} />
        </View>
      </View>
      <View className="mt-14">
        <Skeleton height={200} radius={20} />
      </View>
    </View>
  );
}

/** Settle-up: a headline, its explanation, and a card of payments. */
/** Settle-up: a headline, its explanation, and a card of payments. */
export function SettleSkeleton() {
  return (
    <View className="mt-3">
      <Skeleton width="88%" height={26} />
      <View className="mt-2">
        <Skeleton width="46%" height={26} />
      </View>
      <View className="mt-3.5">
        <Skeleton width="76%" height={13} />
      </View>
      <View
        style={{ borderRadius: 20 }}
        className="mt-[22px] overflow-hidden border border-card-edge bg-surface"
      >
        {Array.from({ length: 3 }, (_, i) => (
          <View
            key={i}
            className={`flex-row items-center gap-[11px] p-3.5 ${
              i === 0 ? '' : 'border-t border-divider'
            }`}
          >
            <Skeleton width={40} height={40} radius={20} />
            <Skeleton width={40} height={40} radius={20} />
            <View className="flex-1 gap-2">
              <Skeleton width="80%" height={13} />
              <Skeleton width={52} height={17} />
            </View>
            <Skeleton width={84} height={44} radius={13} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** The profile's wall of squares, two rows of it. */
export function BetGridSkeleton() {
  return (
    <View className="flex-row flex-wrap" style={{ gap: 3 }}>
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={{ width: '32.6%' }}>
          <Skeleton height={118} radius={4} />
        </View>
      ))}
    </View>
  );
}

/** A card of person or history rows. */
export function LedgerSkeleton() {
  return (
    <View
      style={{ borderRadius: 20 }}
      className="overflow-hidden border border-card-edge bg-surface"
    >
      {Array.from({ length: 3 }, (_, i) => (
        <View
          key={i}
          className={`flex-row items-center gap-[11px] px-3.5 py-3 ${
            i === 0 ? '' : 'border-t border-divider'
          }`}
        >
          <Skeleton width={34} height={34} radius={17} />
          <View className="flex-1 gap-2">
            <Skeleton width="60%" height={13} />
            <Skeleton width="35%" height={10} />
          </View>
          <Skeleton width={44} height={14} />
        </View>
      ))}
    </View>
  );
}
