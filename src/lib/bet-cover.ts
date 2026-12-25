/**
 * The ground a bet or a group is drawn on when nobody attached a photo.
 *
 * ---------------------------------------------------------------------------
 * Flat colour, chosen by id
 * ---------------------------------------------------------------------------
 * Most bets have no photo and most groups never get one, so whatever stands in
 * for the picture is most of what the app looks like. It is one flat colour
 * from the app's own palette with the words set large on it — not a gradient,
 * not a placeholder glyph, and nothing that waits on somebody uploading
 * something.
 *
 * ---------------------------------------------------------------------------
 * The choice is deterministic, and that matters
 * ---------------------------------------------------------------------------
 * `Math.random()` would give a bet a different face on every render — and the
 * feed re-renders on every like, refetch and realtime event, so a card would
 * visibly change colour while you looked at it. Hashing the id means a bet has
 * *its* colour, permanently, on every device, and the same one on the feed
 * card as on the square in the Profile grid.
 *
 * The hash is FNV-1a: a few lines, no dependency, and well spread over short
 * ASCII keys like a UUID — which is all that is asked of it here. Nothing
 * security-related depends on it.
 *
 * ---------------------------------------------------------------------------
 * Red is one of them
 * ---------------------------------------------------------------------------
 * `negative` means money you owe everywhere a figure is printed, and an
 * earlier version of this file kept red out of the covers for that reason. The
 * approved boards draw red tiles, and in place it is not ambiguous: a cover
 * never carries a number, and the ledger's red never fills a tile.
 */

import type { Palette } from '@/theme';

/** What a ground is painted with, and the ink that reads on it. */
export interface CoverGround {
  /** The palette token, so a caller can go through `useColors()`. */
  token: keyof Palette;
  /** `light` is white type; `dark` is `markInk`. */
  ink: 'light' | 'dark';
}

/**
 * The six a bet can take, in the order the boards drew them.
 *
 * Sand and mint take dark ink. White on mint is 2.6:1, which is a caption
 * nobody can read outdoors.
 */
const BET_GROUNDS: readonly CoverGround[] = [
  { token: 'coverBlue', ink: 'light' },
  { token: 'coverGreen', ink: 'light' },
  { token: 'coverSand', ink: 'dark' },
  { token: 'coverDeep', ink: 'light' },
  { token: 'coverRed', ink: 'light' },
  { token: 'coverMint', ink: 'dark' },
];

/** How many distinct bet grounds exist. */
export const COVER_COUNT = BET_GROUNDS.length;

function hash(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    // The FNV prime, via shifts so it stays in 32-bit range without overflowing
    // into a float.
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  // FNV's low bits depend only on the input's low bits, and every caller takes
  // this modulo something small. Without mixing the high half down, a group's
  // ground, shape and direction all moved together and there were four covers
  // rather than thirty-two.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Deterministic index in `[0, COVER_COUNT)` for a bet. */
export function coverIndex(betId: string): number {
  return hash(betId) % COVER_COUNT;
}

/** The flat colour this bet wears wherever it has no photo. */
export function betGround(betId: string): CoverGround {
  // `noUncheckedIndexedAccess` is on, and the modulo above cannot go out of
  // range — but the compiler does not know that.
  return BET_GROUNDS[coverIndex(betId)] ?? BET_GROUNDS[0]!;
}

/** The shapes drawn over a group's ground. */
export type CoverMotif = 'rings' | 'stripes' | 'blocks' | 'arc';

export interface GroupCoverLook {
  token: keyof Palette;
  motif: CoverMotif;
  /** Drawn the other way round. */
  mirrored: boolean;
}

/**
 * Four grounds, all of which take white type: a group's name is always set
 * over the scrim at the foot of its tile, so there is no dark-ink case.
 */
const GROUP_GROUNDS: readonly (keyof Palette)[] = [
  'coverBlue',
  'coverGreen',
  'coverDeep',
  'coverRed',
];

const MOTIFS: readonly CoverMotif[] = ['rings', 'stripes', 'blocks', 'arc'];

/**
 * The face a group wears until it has a photo.
 *
 * Ground, shape and which way round are picked separately, so there are
 * thirty-two faces rather than four, and two groups that land on the same blue
 * still look different side by side.
 */
export function groupCover(groupId: string): GroupCoverLook {
  return {
    token: GROUP_GROUNDS[hash(`${groupId}group`) % GROUP_GROUNDS.length] ?? 'coverBlue',
    motif: MOTIFS[hash(`${groupId}motif`) % MOTIFS.length] ?? 'rings',
    mirrored: hash(`${groupId}mirror`) % 2 === 1,
  };
}
