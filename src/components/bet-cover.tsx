import { Text, View } from 'react-native';

import { betGround } from '@/lib/bet-cover';
import { useColors } from '@/providers/theme-provider';

/**
 * A bet with no photo: its question, set large on the bet's own flat colour.
 *
 * Most bets have no attachment, so this is what the feed mostly looks like. It
 * is a block of colour with words on it rather than a picture of nothing —
 * there is no placeholder glyph and nothing that reads as an image that failed
 * to load.
 *
 * `minHeight`, not `height`. 136 is the board's block with a two-line question
 * in it; a longer one makes the block taller instead of losing its last line.
 */
export function BetCover({
  betId,
  title,
  minHeight = 136,
}: {
  betId: string;
  title: string;
  minHeight?: number;
}) {
  const colors = useColors();
  const ground = betGround(betId);

  return (
    <View
      style={{ minHeight, backgroundColor: colors[ground.token] }}
      className="justify-end p-[18px]"
    >
      <Text
        numberOfLines={4}
        className={`text-[23px] font-bold leading-[28px] tracking-[-0.46px] ${
          ground.ink === 'light' ? 'text-on-media' : 'text-mark-ink'
        }`}
      >
        {title}
      </Text>
    </View>
  );
}
