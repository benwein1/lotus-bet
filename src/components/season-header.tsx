import { Text, View } from 'react-native';

import { CheckIcon, ClockIcon, FlameIcon, PlusIcon, TrophyIcon } from '@/components/icons';
import { Panel, PressableScale, SectionLabel, selectionTap } from '@/components/ui';
import type { WaitingLine } from '@/lib/attention';
import { formatMoney } from '@/lib/currency';
import {
  describeDayStreak,
  describeSeason,
  weekBars,
  weekName,
  type DayStreak,
  type Season,
  type WeekTone,
} from '@/lib/season';
import { useColors } from '@/providers/theme-provider';
import { tabular } from '@/theme';

/**
 * How many days running you have posted a bet or taken a side.
 *
 * The loudest thing on the screen, because it is the only figure here that
 * today can change.
 */
export function StreakBanner({ streak }: { streak: DayStreak }) {
  const colors = useColors();
  const { title, body } = describeDayStreak(streak);

  return (
    <View
      accessible
      accessibilityLabel={`${title}. ${body}.`}
      style={{ borderRadius: 20 }}
      className="mt-4 flex-row items-center gap-3.5 bg-cover-green p-4"
    >
      <FlameIcon size={30} color={colors.onMedia} />
      <View className="min-w-0 flex-1">
        <Text className="text-[24px] font-bold leading-[29px] tracking-[-0.48px] text-on-media">
          {title}
        </Text>
        <Text className="mt-0.5 text-sm text-on-media">{body}</Text>
      </View>
    </View>
  );
}

/** The plot's height, and the least a week can be drawn at. */
const PLOT = 72;
const STUB = 6;

const BAR_CLASS: Record<WeekTone, string> = {
  quiet: 'bg-surface3',
  lost: 'bg-negative-muted',
  won: 'bg-positive-muted',
  best: 'bg-positive',
};

/**
 * The last eight weeks as eight bars, and the sentence they add up to.
 *
 * Every bar stands on the same floor, its height how much moved that week and
 * its colour which way: a losing week is a red bar, not one hanging below an
 * axis. Colour is not left to say it alone — the sentence underneath names the
 * run, each bar is labelled, and pressing the card opens the figures.
 */
export function SeasonCard({ season, onPress }: { season: Season; onPress: () => void }) {
  const bars = weekBars(season);
  const caption = describeSeason(season);

  return (
    <Panel>
      <PressableScale
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={`Week by week. ${caption} Opens your full record.`}
        onPress={() => {
          selectionTap();
          onPress();
        }}
        className="p-[15px]"
      >
        <View className="flex-row items-end" style={{ height: PLOT, gap: 6 }}>
          {bars.map((bar) => (
            <View
              key={bar.ago}
              accessibilityLabel={`${weekName(bar.ago)}: ${
                bar.settled === 0
                  ? 'nothing settled'
                  : formatMoney(bar.net, season.currency, { sign: true })
              }`}
              style={{ height: Math.max(STUB, Math.round(bar.height * PLOT)), borderRadius: 4 }}
              className={`flex-1 ${BAR_CLASS[bar.tone]}`}
            />
          ))}
        </View>
        <View className="mt-[9px] flex-row justify-between">
          <Text className="text-2xs text-secondary">8 weeks ago</Text>
          <Text className="text-2xs font-bold text-primary">this week</Text>
        </View>
        <Text className="mt-[11px] text-sm leading-5 text-secondary">{caption}</Text>
      </PressableScale>
    </Panel>
  );
}

/** The same eight weeks as three figures. */
export function SeasonStats({
  season,
  streak,
  onPress,
}: {
  season: Season;
  streak: DayStreak;
  onPress: () => void;
}) {
  const net =
    season.net > 0 ? 'text-positive' : season.net < 0 ? 'text-negative' : 'text-primary';

  return (
    <PressableScale
      scaleTo={0.99}
      accessibilityRole="button"
      accessibilityLabel={`This season ${formatMoney(season.net, season.currency, {
        sign: true,
      })}, won ${season.won} of ${season.settled}, ${streak.current} day streak. Opens your full record.`}
      onPress={() => {
        selectionTap();
        onPress();
      }}
      className="mt-3 flex-row gap-2"
    >
      <StatTile
        value={formatMoney(season.net, season.currency, { sign: true })}
        label="season"
        tone={net}
      />
      <StatTile value={`${season.won}/${season.settled}`} label="won" />
      <StatTile value={String(streak.current)} label="day streak" />
    </PressableScale>
  );
}

function StatTile({
  value,
  label,
  tone = 'text-primary',
}: {
  value: string;
  label: string;
  tone?: string;
}) {
  return (
    <View
      style={{ borderRadius: 16 }}
      className="min-w-0 flex-1 border border-card-edge bg-surface px-[11px] py-3"
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={tabular}
        className={`text-[19px] font-bold leading-[23px] ${tone}`}
      >
        {value}
      </Text>
      <Text className="mt-0.5 text-2xs text-secondary">{label}</Text>
    </View>
  );
}

/** What is waiting on you, or the way to start something when nothing is. */
export function WeekAlive({
  lines,
  onOpenBet,
  onOpenFeed,
  onPost,
}: {
  lines: WaitingLine[];
  onOpenBet: (betId: string) => void;
  onOpenFeed: () => void;
  onPost: () => void;
}) {
  const colors = useColors();

  return (
    <>
      <SectionLabel className="mt-[22px]">Keeping the week alive</SectionLabel>
      <Panel>
        {lines.map((line, i) => (
          <AliveRow
            key={line.kind}
            first={i === 0}
            text={line.text}
            ground={line.kind === 'call' ? 'bg-accent-soft' : 'bg-negative-soft'}
            icon={
              line.kind === 'call' ? (
                <TrophyIcon size={16} color={colors.accent} />
              ) : (
                <ClockIcon size={16} color={colors.negative} />
              )
            }
            onPress={() => (line.betId ? onOpenBet(line.betId) : onOpenFeed())}
          />
        ))}
        {lines.length === 0 && (
          <>
            <View className="flex-row items-center gap-[11px] px-3.5 py-[13px]">
              <IconSquare ground="bg-positive-soft">
                <CheckIcon size={16} color={colors.positive} />
              </IconSquare>
              <Text className="flex-1 text-[14px] leading-5 text-primary">
                Nothing is waiting on you
              </Text>
            </View>
            <AliveRow
              first={false}
              text="Post one and give them something to answer"
              ground="bg-accent-soft"
              icon={<PlusIcon size={16} strokeWidth={2.2} color={colors.accent} />}
              onPress={onPost}
            />
          </>
        )}
      </Panel>
    </>
  );
}

function AliveRow({
  first,
  text,
  ground,
  icon,
  onPress,
}: {
  first: boolean;
  text: string;
  ground: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <PressableScale
      scaleTo={0.99}
      accessibilityRole="button"
      onPress={() => {
        selectionTap();
        onPress();
      }}
      className={`flex-row items-center gap-[11px] px-3.5 py-[13px] ${
        first ? '' : 'border-t border-divider'
      }`}
    >
      <IconSquare ground={ground}>{icon}</IconSquare>
      <Text className="flex-1 text-[14px] leading-5 text-primary">{text}</Text>
    </PressableScale>
  );
}

function IconSquare({ ground, children }: { ground: string; children: React.ReactNode }) {
  return (
    <View className={`h-[30px] w-[30px] items-center justify-center rounded-[10px] ${ground}`}>
      {children}
    </View>
  );
}
