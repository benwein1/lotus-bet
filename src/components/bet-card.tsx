import { LinearGradient } from 'expo-linear-gradient';
import { Link, useRouter } from 'expo-router';
import { memo } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from '@/components/animated';

import { BetActions, betSocial } from '@/components/bet-actions';
import { BetCover } from '@/components/bet-cover';
import { BetMediaView } from '@/components/bet-media';
import { GroupChip } from '@/components/group-cover';
import { CheckIcon } from '@/components/icons';
import { OddsBar, type OddsSlice } from '@/components/odds-bar';
import { SplitBar } from '@/components/split-bar';
import { Avatar, Badge, LiveDot, Money, Panel, PressableScale, tap } from '@/components/ui';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { shareBet } from '@/lib/invites';
import type { BetStatus, BetWithPositions } from '@/lib/database.types';
import { attentionFor } from '@/lib/attention';
import { formatMoney, isForfeit } from '@/lib/currency';
import { feedBand } from '@/lib/feed-order';
import { formatCloses, formatCountdown, formatRelativeShort } from '@/lib/format';
import { percentages } from '@/lib/odds';
import { useScheme } from '@/providers/theme-provider';
import { elevation, motion, optionColor, optionInk, optionSoftColor, tabular } from '@/theme';

const STATUS_TONE: Record<BetStatus, 'open' | 'locked' | 'resolved' | 'cancelled'> = {
  open: 'open',
  locked: 'locked',
  resolved: 'resolved',
  cancelled: 'cancelled',
};

/**
 * A bet's options with a headcount each, in display order — what the odds bar
 * and every roster on the bet screen are drawn from.
 *
 * Defensive about `options` being empty: the database guarantees at least two
 * through a trigger, but a bet read by a client that has not refreshed since
 * the options migration would have none, and an empty odds bar is a better
 * outcome than a crash.
 */
export function betSlices(bet: BetWithPositions): OddsSlice[] {
  const positions = bet.positions ?? [];
  const options = [...(bet.options ?? [])].sort((a, b) => a.position - b.position);

  return options.map((option) => ({
    id: option.id,
    label: option.label,
    count: positions.filter((p) => p.option_id === option.id).length,
  }));
}

/** The option this user backed, if any. */
export function myOptionId(bet: BetWithPositions, userId: string): string | null {
  return (bet.positions ?? []).find((p) => p.user_id === userId)?.option_id ?? null;
}

/** The label of the option this user backed. */
export function myOptionLabel(bet: BetWithPositions, userId: string): string | null {
  const id = myOptionId(bet, userId);
  return (bet.options ?? []).find((o) => o.id === id)?.label ?? null;
}

/** The label of the option that won, once it has been called. */
export function winningLabel(bet: BetWithPositions): string | null {
  return (bet.options ?? []).find((o) => o.id === bet.winning_option_id)?.label ?? null;
}

/** Everything on a card with a photo that is not the photo, in points. */
const CARD_CHROME = 262;

/**
 * The feed card — one bet.
 *
 * Who put it up, the question, and how to answer it. A bet with a photo sets
 * its question over the photo; a bet without one sets the same question on its
 * own flat colour, in the same place — so the feed is one kind of card rather
 * than photographs alternating with pages of type.
 *
 * Cards are as tall as what they say, so rows are not a uniform height: the
 * feed measures them and snaps to running offsets. `onMeasured` is how it
 * finds out; see `snapOffsets` in the feed.
 */
function FeedCardImpl({
  bet,
  currentUserId,
  height,
  active = false,
  isNew = false,
  onPickOption,
  busyOptionId = null,
  onToggleLike,
  onOpenComments,
  onMeasured,
}: {
  bet: BetWithPositions;
  currentUserId: string;
  /** The full slot. A photo grows until its card fills this, and no further. */
  height: number;
  /** True when this is the card on screen — only that one plays its video. */
  active?: boolean;
  /** Posted since the user last looked at the feed. */
  isNew?: boolean;
  onPickOption?: (optionId: string) => void;
  busyOptionId?: string | null;
  onToggleLike?: (next: boolean) => Promise<void> | void;
  /**
   * Opens the thread as a sheet over the feed. Without it the card falls back
   * to pushing the bet screen, which is what every other entry point does.
   */
  onOpenComments?: () => void;
  /** Reports this card's real height, so the feed knows where the next starts. */
  onMeasured?: (betId: string, height: number) => void;
}) {
  const router = useRouter();
  const social = betSocial(bet, currentUserId);
  const slices = betSlices(bet);
  const picked = myOptionId(bet, currentUserId);
  const media = bet.media ?? [];
  const hasMedia = media.length > 0;
  const closes = bet.status === 'open' ? formatCloses(bet.close_at) : 'locked';
  // A deadline that has passed leaves the row `open` until its creator calls
  // it, and a button that the database is going to refuse is worse than none.
  const joinable = bet.status === 'open' && closes !== 'closed' && Boolean(onPickOption);
  const creator = bet.creator;

  // A sheet when the feed offers one, the bet screen otherwise. Reading three
  // sentences should not cost you the photo you were looking at, the scroll
  // position you were at, or the video that was playing.
  const openThread = () =>
    onOpenComments
      ? onOpenComments()
      : router.push({ pathname: '/bet/[id]', params: { id: bet.id } });

  return (
    <View
      onLayout={
        onMeasured
          ? (event) => onMeasured(bet.id, event.nativeEvent.layout.height)
          : undefined
      }
      className="px-4"
    >
      <Panel style={{ borderRadius: 22 }}>
        {/* The link stops at the bar. The side buttons and the action row sit
            *outside* it: nesting a button in a link is invalid markup, and on
            the web the inner press fires and then the browser's own anchor
            activation navigates the document. */}
        <Link href={{ pathname: '/bet/[id]', params: { id: bet.id } }} asChild>
          <PressableScale
            scaleTo={0.995}
            accessibilityRole="button"
            accessibilityLabel={`Bet: ${bet.title}`}
          >
            <View className="flex-row items-center gap-2.5 px-3.5 py-3">
              <Avatar
                id={bet.creator_id}
                name={creator?.display_name ?? '?'}
                uri={creator?.avatar_url}
                size={34}
              />
              <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="text-[14px] font-semibold text-primary">
                  {creator?.display_name ?? 'Someone'}
                </Text>
                <Text numberOfLines={1} className="mt-px text-xs text-secondary">
                  {bet.group ? `${bet.group.name} · ` : ''}
                  {formatRelativeShort(bet.created_at)}
                </Text>
              </View>
              <StatusPill bet={bet} viewerId={currentUserId} isNew={isNew} />
            </View>

            {hasMedia ? (
              <View
                style={{ height: Math.max(220, Math.min(400, height - CARD_CHROME)) }}
                className="overflow-hidden"
              >
                <BetMediaView media={media} active={active} className="absolute inset-0" />
                {/* Explicit rgba stops: an eight-digit hex that does not truly
                    reach zero leaves a hard seam across the photo. */}
                <LinearGradient
                  colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']}
                  pointerEvents="none"
                  style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 150 }}
                />
                <View pointerEvents="none" className="absolute inset-x-0 bottom-0 p-[18px]">
                  <Text
                    numberOfLines={3}
                    className="text-[23px] font-bold leading-[28px] tracking-[-0.46px] text-on-media"
                  >
                    {bet.title}
                  </Text>
                </View>
              </View>
            ) : (
              <BetCover betId={bet.id} title={bet.title} />
            )}

            <View className="px-3.5 pt-[13px]" style={{ gap: 11 }}>
              <View className="flex-row items-baseline" style={{ gap: 14 }}>
                {/* Neutral, not green. `positive` and `negative` mean money
                    owed to you and money you owe; a pot is neither. A forfeit
                    is a sentence rather than a figure, so it takes the line. */}
                {isForfeit(bet) ? (
                  <Text
                    numberOfLines={1}
                    className="shrink text-callout font-bold tracking-[-0.2px] text-primary"
                  >
                    {bet.stake_text}
                  </Text>
                ) : (
                  <Text className="text-sm text-secondary">
                    Pot{' '}
                    <Text style={tabular} className="text-callout font-bold text-primary">
                      {formatMoney(bet.total_pot_agorot, bet.group?.currency)}
                    </Text>
                  </Text>
                )}
                <Text numberOfLines={1} className="shrink text-sm text-secondary">
                  {(bet.positions ?? []).length} in{closes ? ` · ${closes}` : ''}
                </Text>
              </View>

              <FeedOdds slices={slices} />
            </View>
          </PressableScale>
        </Link>

        {joinable && (
          <View className="flex-row flex-wrap gap-2 px-3.5 pt-[11px]">
            {slices.map((slice, index) => (
              <SidePick
                key={slice.id}
                label={slice.label}
                index={index}
                count={slices.length}
                selected={picked === slice.id}
                busy={busyOptionId === slice.id}
                onPress={() => {
                  tap();
                  onPickOption?.(slice.id);
                }}
              />
            ))}
          </View>
        )}

        <View className="px-3.5 pb-3 pt-2.5">
          {onToggleLike && (
            <BetActions
              liked={social.liked}
              likeCount={social.likeCount}
              commentCount={social.commentCount}
              onToggleLike={onToggleLike}
              onPressComments={openThread}
              onPressShare={() => {
                tap();
                // Swallowed on purpose: a share sheet the user dismissed is
                // not an error worth interrupting the feed for.
                void shareBet(bet.id, bet.title, bet.group?.name).catch(() => {});
              }}
            />
          )}
        </View>
      </Panel>
    </View>
  );
}

/**
 * The one pill in the card's corner.
 *
 * "Call it" outranks everything because it is the only state that asks the
 * viewer for something the card has no button for. A bet you have not answered
 * does not say so here — the two buttons below are already asking.
 */
function StatusPill({
  bet,
  viewerId,
  isNew,
}: {
  bet: BetWithPositions;
  viewerId: string;
  isNew: boolean;
}) {
  if (attentionFor(bet, viewerId) === 'call') {
    return (
      <View className="rounded-full bg-accent px-[9px] py-1">
        <Text className="text-2xs font-bold text-accent-ink">Call it</Text>
      </View>
    );
  }

  if (feedBand(bet) === 0) {
    return (
      <View className="flex-row items-center gap-[5px] rounded-full bg-brand-soft px-[9px] py-1">
        <View className="h-[7px] w-[7px] rounded-full bg-brand" />
        <Text className="text-2xs font-bold text-positive">{isNew ? 'New' : 'Live'}</Text>
      </View>
    );
  }

  return (
    <View className="rounded-full bg-surface2 px-[9px] py-1">
      <Text className="text-2xs font-bold text-secondary">
        {bet.status === 'open' ? 'Closed' : 'Locked'}
      </Text>
    </View>
  );
}

/**
 * The split, with each side named under its own end of the bar.
 *
 * Past two options there are not two ends to name, so it hands over to
 * `OddsBar`, which stacks the bar and sets a legend under it.
 */
function FeedOdds({ slices }: { slices: OddsSlice[] }) {
  const [a, b] = slices;
  if (slices.length !== 2 || !a || !b) return <OddsBar slices={slices} compact barPx={7} gapPx={10} />;

  const [shareA = 50, shareB = 50] = percentages(slices);

  return (
    <View>
      <SplitBar
        share={shareA}
        height={7}
        gap={3}
        label={`${shareA} percent ${a.label}, ${shareB} percent ${b.label}`}
      />
      <View className="mt-[5px] flex-row justify-between gap-4">
        <Text numberOfLines={1} style={tabular} className="shrink text-xs font-semibold text-sideA">
          {a.label} {shareA}%
        </Text>
        <Text numberOfLines={1} style={tabular} className="shrink text-xs font-semibold text-sideB">
          {b.label} {shareB}%
        </Text>
      </View>
    </View>
  );
}

/**
 * The card is memoised on everything except its callbacks.
 *
 * Patching one bet's likes makes a new array, so without this every mounted
 * card re-renders — media, bar and all — because one number moved on one of
 * them. The callbacks are excluded deliberately: the feed writes them as
 * inline arrows, so their identity changes on every render and comparing them
 * would defeat the memo entirely. They close over nothing that is not also a
 * compared prop, so behaviour cannot go stale behind them.
 */
export const FeedCard = memo(FeedCardImpl, (prev, next) => {
  return (
    prev.bet === next.bet &&
    prev.currentUserId === next.currentUserId &&
    prev.height === next.height &&
    prev.active === next.active &&
    prev.isNew === next.isNew &&
    prev.busyOptionId === next.busyOptionId &&
    Boolean(prev.onToggleLike) === Boolean(next.onToggleLike) &&
    Boolean(prev.onPickOption) === Boolean(next.onPickOption) &&
    Boolean(prev.onOpenComments) === Boolean(next.onOpenComments)
  );
});

/**
 * Picking an option without leaving the feed.
 *
 * Both sides are tinted and neither is filled, so the card does not lean on
 * the reader. The one you are on fills with its own colour and takes a tick —
 * which is a bigger change than a border, and has to be, because it is the
 * only thing on the card that says you have already answered.
 *
 * The colour comes from `optionColor` as an inline style rather than a class:
 * with an arbitrary number of options there is no literal class name to write,
 * and Tailwind cannot see an interpolated one.
 */
function SidePick({
  label,
  index,
  count,
  selected,
  busy,
  onPress,
}: {
  label: string;
  index: number;
  count: number;
  selected: boolean;
  busy: boolean;
  onPress: () => void;
}) {
  const scheme = useScheme();
  const color = optionColor(index, count, scheme);
  const ink = optionInk(scheme);

  return (
    <PressableScale
      scaleTo={0.96}
      onPress={onPress}
      disabled={busy}
      // Two divide the row; three or more take half of it each and wrap. The
      // share has to be claimed on the outer box, which is the one the row
      // sees — see `GROW` in `ui.tsx`.
      grow={count === 2}
      basis={count === 2 ? undefined : '47%'}
      accessibilityRole="button"
      accessibilityState={{ selected, busy }}
      accessibilityLabel={selected ? `Withdraw from ${label}` : `Back ${label}`}
      // The whole box is one object on one layer, radius included: split
      // between `style` and `className` it draws a square fill behind a
      // rounded one on native.
      style={{
        height: 46,
        borderRadius: 14,
        backgroundColor: selected ? color : optionSoftColor(index, count, scheme),
      }}
      className={`flex-row items-center justify-center gap-1.5 px-3 ${busy ? 'opacity-60' : ''}`}
    >
      {selected && <CheckIcon size={15} strokeWidth={2.4} color={ink} />}
      <Text
        numberOfLines={1}
        style={{ color: selected ? ink : color }}
        className="shrink text-[14px] font-bold"
      >
        {label}
      </Text>
    </PressableScale>
  );
}

/**
 * The compact card, used inside a group where a list of bets has to be
 * scannable rather than immersive.
 */
export function BetCard({
  bet,
  currentUserId,
  showGroup = false,
  index = 0,
}: {
  bet: BetWithPositions;
  currentUserId: string;
  showGroup?: boolean;
  /** Position in the list, used to stagger the entrance. */
  index?: number;
}) {
  const compactWaitingOn = attentionFor(bet, currentUserId);
  const reduced = useReducedMotion();
  const slices = betSlices(bet);
  const picked = myOptionId(bet, currentUserId);
  const countdown = bet.status === 'open' ? formatCountdown(bet.close_at) : null;
  const isResolved = bet.status === 'resolved';
  const isCancelled = bet.status === 'cancelled';
  const iWon = isResolved && picked !== null && picked === bet.winning_option_id;
  const media = bet.media ?? [];

  const myLabel = myOptionLabel(bet, currentUserId);
  const winner = winningLabel(bet);

  return (
    <Animated.View
      entering={
        reduced
          ? FadeIn.duration(motion.duration.fast)
          : FadeInDown.delay(Math.min(index, 6) * motion.stagger).duration(motion.duration.base)
      }
    >
      <Link href={{ pathname: '/bet/[id]', params: { id: bet.id } }} asChild>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Bet: ${bet.title}`}
          style={elevation.card}
          className={`mb-3 overflow-hidden rounded-[20px] border border-hairline-strong bg-surface ${
            isCancelled ? 'opacity-50' : ''
          }`}
        >
          {media.length > 0 && <BetMediaView media={media} className="h-40 w-full" />}

          {/* One meta line above the question, then the question, then the
              bar. The amount sits up here beside the countdown rather than
              under the title: a row of small type reads as a caption, and
              putting the figure in it stops the title and the number competing
              for the same rank. */}
          <View className="p-[15px]">
            <View className="flex-row items-center gap-2">
              <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                {showGroup && bet.group ? (
                  <>
                    <GroupChip
                      id={bet.group.id}
                      avatarUrl={bet.group.avatar_url}
                      size={20}
                      radius={7}
                    />
                    <Text numberOfLines={1} className="min-w-0 flex-1 text-sm text-secondary">
                      {bet.group.name}
                    </Text>
                  </>
                ) : (
                  bet.status === 'open' && <LiveDot />
                )}

                {countdown && (
                  <Text style={tabular} numberOfLines={1} className="text-sm text-secondary">
                    {countdown.replace('Closes in ', '')}
                  </Text>
                )}
              </View>

              {/* Same precedence as the feed card: what is waiting on you
                  outranks what the bet merely is. */}
              {compactWaitingOn ? (
                <View className="rounded-full bg-accent px-2.5 py-1">
                  <Text className="text-xs font-semibold text-accent-ink">
                    {compactWaitingOn === 'answer' ? 'Your turn' : 'Call it'}
                  </Text>
                </View>
              ) : (
                bet.status !== 'open' && (
                  <Badge label={bet.status} tone={STATUS_TONE[bet.status]} />
                )
              )}

              <Money
                agorot={bet.total_pot_agorot}
                currency={bet.group?.currency}
                size="sm"
                tone="neutral"
              />
            </View>

            <Text numberOfLines={3} className="mt-2.5 text-base font-semibold leading-[22px] text-primary">
              {bet.title}
            </Text>

            <View className="mt-3.5">
              <OddsBar
                slices={slices}
                winningId={isResolved ? bet.winning_option_id ?? null : null}
                size="sm"
              />
            </View>
          </View>

          {picked && !isResolved && !isCancelled && (
            <View className="flex-row items-center gap-2 border-t border-hairline bg-accent-soft px-5 py-2.5">
              <Text className="text-sm text-accent">
                You&apos;re on <Text className="font-semibold">{myLabel}</Text>
              </Text>
            </View>
          )}

          {isResolved && picked && (
            <View
              className={`flex-row items-center justify-between gap-2 border-t border-hairline px-5 py-2.5 ${
                iWon ? 'bg-positive-soft' : 'bg-negative-soft'
              }`}
            >
              <Text className={`text-sm font-semibold ${iWon ? 'text-positive' : 'text-negative'}`}>
                {iWon ? 'You won' : 'You lost'}
              </Text>
              <Text className="text-sm text-secondary">{winner} took it</Text>
            </View>
          )}
        </PressableScale>
      </Link>
    </Animated.View>
  );
}
