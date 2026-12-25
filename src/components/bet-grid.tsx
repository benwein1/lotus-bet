import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { cssInterop } from 'nativewind';
import { useMemo, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { CloseIcon, LockIcon, TrophyIcon } from '@/components/icons';
import { PressableScale } from '@/components/ui';
import type { BetWithPositions } from '@/lib/database.types';
import { betGround } from '@/lib/bet-cover';
import { splitMedia } from '@/lib/media-rules';
import { useColors } from '@/providers/theme-provider';

// `Image` is from expo-image, which NativeWind does not know, so `className`
// would be dropped silently. `bet-media.tsx` registers it too and cssInterop is
// idempotent — this file registers it as well so it does not depend on which
// module happened to load first.
cssInterop(Image, { className: 'style' });

/** Three across, the proportion every photo grid has settled on. */
const COLUMNS = 3;

/** Hairline gutters and barely a corner, so it reads as one wall of colour. */
const GAP = 3;
const TILE_RADIUS = 4;

/**
 * Bets as a wall of squares. Profile draws two of them: the ones you started
 * and the ones you are in on.
 *
 * **Two kinds of tile, because half of these bets have no photo.** A photo grid
 * that only draws bets with media would be mostly holes, and a placeholder
 * image would be worse — so a bet without an attachment shows its own question
 * instead, on the same flat colour it has in the feed. The question is the bet;
 * a tile carrying it is not a fallback, it is the honest representation of what
 * was posted.
 *
 * A bet that is no longer running carries a small mark in its corner. It keeps
 * its colour: a profile is mostly finished bets, and dimming every one of them
 * would turn the wall grey for exactly the people who have used it most.
 */
export function BetGrid({ bets }: { bets: BetWithPositions[] }) {
  const router = useRouter();
  const [width, setWidth] = useState<number | null>(null);

  // Measured rather than computed from the window: this sits inside the
  // profile's content column, which is narrower than the screen on a tablet.
  const tile = width === null ? null : (width - GAP * (COLUMNS - 1)) / COLUMNS;

  function onLayout(event: LayoutChangeEvent) {
    const next = event.nativeEvent.layout.width;
    if (next > 0 && next !== width) setWidth(next);
  }

  return (
    <View
      onLayout={onLayout}
      className="flex-row flex-wrap"
      style={{ gap: GAP }}
    >
      {tile !== null &&
        bets.map((bet) => (
          <BetTile
            key={bet.id}
            bet={bet}
            size={tile}
            onPress={() => router.push({ pathname: '/bet/[id]', params: { id: bet.id } })}
          />
        ))}
    </View>
  );
}

function BetTile({
  bet,
  size,
  onPress,
}: {
  bet: BetWithPositions;
  size: number;
  onPress: () => void;
}) {
  const colors = useColors();

  // The bet's own illustration, never its proof of outcome. Proof is a receipt
  // somebody added after the result; letting it become the bet's face in a grid
  // is exactly the permissive mistake `splitMedia` exists to prevent.
  const cover = useMemo(() => {
    const { attachments } = splitMedia(bet.media ?? []);
    return attachments.find((item) => item.kind === 'image' && item.url) ?? null;
  }, [bet.media]);

  const ground = betGround(bet.id);
  const ink = cover || ground.ink === 'light' ? colors.onMedia : colors.markInk;
  const closed = bet.status === 'resolved' || bet.status === 'cancelled';
  const locked = bet.status === 'locked';

  return (
    <PressableScale
      scaleTo={0.97}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={describeTile(bet)}
      style={{ width: size, height: size }}
    >
      <View
        style={{ borderRadius: TILE_RADIUS, backgroundColor: colors[ground.token] }}
        className="h-full w-full overflow-hidden"
      >
        {cover && (
          <>
            <Image
              source={{ uri: cover.url }}
              contentFit="cover"
              transition={120}
              recyclingKey={cover.id}
              className="absolute inset-0"
            />
            {/* Only a photo needs it: the flat grounds are chosen to carry
                their caption without help. */}
            <LinearGradient
              colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.62)']}
              style={StyleSheet.absoluteFill}
            />
          </>
        )}

        {/* `zIndex` because the photo and its scrim are absolutely positioned,
            and CSS paints those over static content whatever the DOM order:
            without it the caption vanishes on the web. */}
        <View style={{ zIndex: 1 }} className="flex-1 justify-end p-[9px]">
          {/* Clamped rather than shrunk to fit: a title that ends in an
              ellipsis still reads as a question, one set at 9pt does not. */}
          <Text
            numberOfLines={4}
            style={{ color: ink }}
            className="text-xs font-bold leading-[15px]"
          >
            {bet.title}
          </Text>
        </View>

        {(closed || locked) && (
          <View style={{ zIndex: 1 }} className="absolute right-[7px] top-[7px]">
            {bet.status === 'resolved' ? (
              <TrophyIcon size={13} color={ink} />
            ) : bet.status === 'cancelled' ? (
              <CloseIcon size={13} color={ink} />
            ) : (
              <LockIcon size={13} color={ink} />
            )}
          </View>
        )}
      </View>
    </PressableScale>
  );
}

/**
 * What a screen reader hears.
 *
 * The tile is a photo or four words of a question, neither of which says what
 * the thing is — so the label carries the title and the state in a sentence,
 * the same way `OptionCard` names its roster rather than leaving the avatars to
 * speak for themselves.
 */
function describeTile(bet: BetWithPositions): string {
  const state =
    bet.status === 'resolved'
      ? 'called'
      : bet.status === 'cancelled'
        ? 'cancelled'
        : bet.status === 'locked'
          ? 'locked'
          : 'still open';
  return `${bet.title}, ${state}`;
}
