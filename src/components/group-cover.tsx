import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { cssInterop } from 'nativewind';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { groupCover, type CoverMotif } from '@/lib/bet-cover';
import { useColors } from '@/providers/theme-provider';

// expo-image is not a component NativeWind knows, so `className` would be
// dropped in silence. Registered here as well as in `bet-media.tsx` and
// `bet-grid.tsx`, because cssInterop is idempotent and this file should not
// depend on which module happened to load first.
cssInterop(Image, { className: 'style' });

/**
 * The ground a group tile sits on: its photo if it has one, otherwise a flat
 * colour and a couple of shapes drawn from its id.
 *
 * Most groups have no photo and never will — a flat football chat does not
 * stop to pick an avatar. So every group has a face from the moment it exists,
 * and a photo simply replaces it.
 *
 * The shapes are plain `View`s rather than an SVG: four rectangles and circles
 * do not need a renderer, and keeping them as views means the whole tile is
 * one native layer tree.
 */
export function GroupCover({
  id,
  avatarUrl,
  children,
}: {
  /** The group's id. The artwork is a function of this, so it never changes. */
  id: string;
  avatarUrl?: string | null;
  /** Drawn over the scrim: the name and the line under it. */
  children?: React.ReactNode;
}) {
  const colors = useColors();
  const look = groupCover(id);

  return (
    <View
      style={{ borderRadius: 22, backgroundColor: colors[look.token] }}
      className="flex-1 overflow-hidden"
    >
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          // Without this a recycled cell keeps the previous group's photo until
          // the new one decodes — the flash of the wrong picture that makes a
          // fast scroll look broken.
          recyclingKey={id}
          cachePolicy="memory-disk"
          transition={120}
        />
      ) : (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, look.mirrored && MIRRORED]}
        >
          <Motif motif={look.motif} onGreen={look.token === 'coverGreen'} />
        </View>
      )}

      {/* Explicit rgba stops, never eight-digit hex: a stop that does not
          truly reach zero leaves a hard horizontal seam. See CLAUDE.md §4.
          A photo gets a deeper one, because its foot can be any colour. */}
      <LinearGradient
        colors={['rgba(0,0,0,0)', avatarUrl ? 'rgba(0,0,0,0.66)' : 'rgba(0,0,0,0.42)']}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 100 }}
      />

      {children}
    </View>
  );
}

/**
 * The same face at the size of a list row's leading square.
 *
 * Its own shapes rather than the tile's scaled down: at 38pt a 130pt ring
 * becomes an invisible arc in one corner, so the small ones are redrawn to be
 * recognisably the same group.
 */
export function GroupChip({
  id,
  avatarUrl,
  size = 38,
  radius = 11,
}: {
  id: string;
  avatarUrl?: string | null;
  size?: number;
  radius?: number;
}) {
  const colors = useColors();
  const look = groupCover(id);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: colors[look.token],
        overflow: 'hidden',
      }}
    >
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          recyclingKey={id}
          cachePolicy="memory-disk"
        />
      ) : (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, look.mirrored && MIRRORED]}
        >
          <ChipMotif motif={look.motif} onGreen={look.token === 'coverGreen'} size={size} />
        </View>
      )}
    </View>
  );
}

const MIRRORED: ViewStyle = { transform: [{ scaleX: -1 }] };

const WHITE = (alpha: number) => `rgba(255,255,255,${alpha})`;

/** One absolutely placed shape. Every motif is two of these. */
function Shape({ style }: { style: ViewStyle }) {
  return <View style={[{ position: 'absolute' }, style]} />;
}

/**
 * The four shapes a drawn cover can wear, at the boards' own measurements.
 *
 * White at a low alpha, so a motif works over any of the grounds without a
 * colour of its own. The one exception is the mint stripe on green, which is
 * how the board drew it and which would be a third colour on any other ground.
 */
function Motif({ motif, onGreen }: { motif: CoverMotif; onGreen: boolean }) {
  const colors = useColors();

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {motif === 'rings' && (
        <>
          <Shape
            style={{
              top: -40,
              right: -30,
              width: 162,
              height: 162,
              borderRadius: 999,
              borderWidth: 16,
              borderColor: WHITE(0.18),
            }}
          />
          <Shape
            style={{
              bottom: -30,
              left: -20,
              width: 90,
              height: 90,
              borderRadius: 999,
              // A darker cut of whatever the ground is.
              backgroundColor: 'rgba(0,0,0,0.16)',
            }}
          />
        </>
      )}

      {motif === 'stripes' && (
        <>
          <Shape
            style={{
              top: -30,
              left: 20,
              width: 34,
              height: 230,
              backgroundColor: onGreen ? colors.coverMint : WHITE(0.26),
              transform: [{ rotate: '22deg' }],
            }}
          />
          <Shape
            style={{
              top: -30,
              left: 76,
              width: 18,
              height: 230,
              backgroundColor: WHITE(0.2),
            }}
          />
        </>
      )}

      {motif === 'blocks' && (
        <>
          <Shape
            style={{ top: 22, left: 20, width: 44, height: 44, backgroundColor: WHITE(0.28) }}
          />
          <Shape
            style={{ top: 56, left: 74, width: 60, height: 60, backgroundColor: WHITE(0.16) }}
          />
        </>
      )}

      {motif === 'arc' && (
        <>
          <Shape
            style={{
              bottom: -50,
              left: -25,
              width: 150,
              height: 150,
              borderRadius: 999,
              backgroundColor: WHITE(0.22),
            }}
          />
          <Shape
            style={{
              top: 16,
              right: 18,
              width: 68,
              height: 68,
              borderRadius: 999,
              borderWidth: 9,
              borderColor: WHITE(0.3),
            }}
          />
        </>
      )}
    </View>
  );
}

function ChipMotif({
  motif,
  onGreen,
  size,
}: {
  motif: CoverMotif;
  onGreen: boolean;
  size: number;
}) {
  const colors = useColors();
  // Drawn at 38 and scaled, so the 30pt chip on settle-up is the same drawing.
  const s = (value: number) => (value * size) / 38;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {motif === 'rings' && (
        <Shape
          style={{
            top: s(-9),
            right: s(-9),
            width: s(36),
            height: s(36),
            borderRadius: 999,
            borderWidth: s(5),
            borderColor: WHITE(0.28),
          }}
        />
      )}
      {motif === 'stripes' && (
        <Shape
          style={{
            top: s(-6),
            left: s(9),
            width: s(9),
            height: s(60),
            backgroundColor: onGreen ? colors.coverMint : WHITE(0.3),
            transform: [{ rotate: '22deg' }],
          }}
        />
      )}
      {motif === 'blocks' && (
        <>
          <Shape
            style={{
              top: s(6),
              left: s(6),
              width: s(12),
              height: s(12),
              backgroundColor: WHITE(0.3),
            }}
          />
          <Shape
            style={{
              bottom: s(6),
              right: s(6),
              width: s(15),
              height: s(15),
              backgroundColor: WHITE(0.2),
            }}
          />
        </>
      )}
      {motif === 'arc' && (
        <Shape
          style={{
            bottom: s(-12),
            left: s(-8),
            width: s(36),
            height: s(36),
            borderRadius: 999,
            backgroundColor: WHITE(0.28),
          }}
        />
      )}
    </View>
  );
}
