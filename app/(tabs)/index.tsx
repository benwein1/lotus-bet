import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  Text,
  View,
  useWindowDimensions,
  type ViewToken,
} from 'react-native';
import { AppMark } from '@/components/app-mark';
import Animated, { FadeIn, FadeInDown, FadeOut } from '@/components/animated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActivitySheet, type WaitingBet } from '@/components/activity-sheet';
import { FeedCard } from '@/components/bet-card';
import { BetCommentsSheet } from '@/components/bet-comments';
import { NotificationPrimer } from '@/components/notification-primer';
import { ReportSheet, type ReportTarget } from '@/components/report-sheet';
import { BetSuggestions } from '@/components/bet-suggestions';
import { LiveRail } from '@/components/live-rail';
import { BellIcon, ChevronUpIcon } from '@/components/icons';
import { ContentWidth, Screen } from '@/components/screen';
import { BetFeedSkeleton } from '@/components/skeletons';
import { ErrorNotice, PressableScale, tap } from '@/components/ui';
import { useAsync } from '@/hooks/use-async';
import { syncDeadlineReminders, toReminderBet } from '@/lib/reminders';
import { useForegroundRefresh } from '@/hooks/use-foreground-refresh';
import { useFeedRealtime, type PositionPayload } from '@/hooks/use-group-realtime';
import { isNewSince, useLastSeen } from '@/hooks/use-last-seen';
import { recentActivity } from '@/lib/activity';
import { attentionFor, countAttention, describeAttention, orderForViewer } from '@/lib/attention';
import { livePeople } from '@/lib/live-people';
import { setAttentionCount } from '@/lib/attention-store';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTabBarInset } from '@/hooks/use-tab-bar-inset';
import type { BetSide, BetWithPositions } from '@/lib/database.types';
import {
  fetchFeedBets,
  fetchMyGroups,
  joinBetOption,
  setBetLike,
} from '@/lib/queries';
import { useAuth } from '@/providers/auth-provider';
import { useColors } from '@/providers/theme-provider';
import { motion } from '@/theme';

/** How much of the next card shows under the current one. */
const SLIVER = 26;

/** The list's own top padding, which is where the first card starts. */
const LIST_TOP = 10;

/** The seam between two posts, as the board spaces them. */
const CARD_GAP = 12;

/**
 * Held outside the component because `FlatList` treats this as fixed after
 * mount — handing it a fresh object every render is both a warning in dev and
 * wasted work, since the value never actually changes.
 */
const VIEWABILITY = { itemVisiblePercentThreshold: 60 } as const;

/**
 * How much of the feed is mounted at once.
 *
 * Each card is most of a screen — media, a gradient, an odds bar and a roster
 * of avatars — so these numbers are unusually low on purpose. The default
 * `initialNumToRender` is 10, which meant the first paint built ten
 * full-screen cards and decoded ten photos before showing anything, to display
 * one. Two is what you can actually see (the card, plus the sliver of the next
 * one), and the rest arrive in small batches as you scroll.
 */
const INITIAL_CARDS = 2;
const BATCH_CARDS = 3;
const WINDOW_CARDS = 5;

/**
 * The feed. One bet fills most of the screen, and scrolling is how you get to
 * the next one — the bet, not a summary of your week, is the thing the app is
 * for. Bets you have already joined lead, then everything else still open.
 *
 * Cards snap so a scroll always lands on a whole bet, and only the card on
 * screen plays its video.
 *
 * Two things stop the feed being a wall you scroll once:
 *
 * - Anything posted since your last visit is marked, and a pill at the top
 *   says how many there are and takes you back to them.
 * - Reaching the end is not a dead stop. The bottom of the feed offers bets
 *   you could post into your own groups, so "nothing left to read" turns into
 *   "here is something to start".
 */
export default function FeedScreen() {
  const { session, profile } = useAuth();
  const colors = useColors();
  const { height } = useWindowDimensions();
  const tabInset = useTabBarInset();
  const reduced = useReducedMotion();
  const userId = session?.user.id ?? '';

  // Passed rather than read from the session inside the query, because the
  // feed's block filter has to know whose positions count as "mine".
  const feed = useAsync(() => fetchFeedBets(userId), [userId]);
  const groups = useAsync(fetchMyGroups, [userId]);
  const { since } = useLastSeen();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ betId: string; optionId: string } | null>(null);
  const [scrolledAway, setScrolledAway] = useState(false);
  /** The bet whose comments are open in the sheet, if any. */
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  /** The bell's sheet: what is waiting on you, and what friends just did. */
  const [activityOpen, setActivityOpen] = useState(false);
  /** What the report/block sheet is pointed at, if anything. */
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [listHeight, setListHeight] = useState<number | null>(null);
  const listRef = useRef<FlatList<BetWithPositions>>(null);

  // `feed` is a new object every render; `feed.reload` and `feed.setData` are
  // stable.
  const { reload: reloadFeed, setData: setFeedData } = feed;
  const { reload: reloadGroups } = groups;

  const refresh = useCallback(() => {
    void reloadFeed({ silent: true });
    void reloadGroups({ silent: true });
  }, [reloadFeed, reloadGroups]);

  // The groups the loaded bets belong to, which is what the position
  // subscription filters on. Derived from the bets rather than from
  // `fetchMyGroups`, because that one hides duels (CLAUDE.md section 6) and a
  // duel's positions are exactly as interesting as any other group's.
  const feedGroupIds = useMemo(
    () => (userId ? Array.from(new Set((feed.data ?? []).map((bet) => bet.group_id))) : null),
    [userId, feed.data]
  );

  // Which bets are actually on screen, kept as a set so the position handler
  // below can answer "do I know this bet?" without reading through a hundred
  // of them on every event.
  const loadedBetIds = useMemo(
    () => new Set((feed.data ?? []).map((bet) => bet.id)),
    [feed.data]
  );
  const loadedRef = useRef(loadedBetIds);
  loadedRef.current = loadedBetIds;

  /**
   * Apply a `bet_positions` change from the Realtime payload itself.
   *
   * Returns false for anything it cannot apply — a bet posted since the last
   * fetch, a payload missing the columns the card draws — and the subscription
   * falls back to a refetch. Being unable to patch is never being wrong.
   *
   * Deliberately decided from `loadedRef` rather than from inside the state
   * updater: React may call an updater later, or twice, so a value written
   * inside one is not a safe answer to return from here.
   */
  const patchPosition = useCallback(
    (payload: PositionPayload) => {
      const row = (payload.new ?? payload.old) as
        | { bet_id?: string; user_id?: string; side?: BetSide | null; option_id?: string }
        | null
        | undefined;
      const betId = row?.bet_id;
      const whose = row?.user_id;
      if (!betId || !whose || !loadedRef.current.has(betId)) return false;

      const removed = payload.eventType === 'DELETE';
      // An insert or update has to carry the option, because that is what the
      // odds bar and the side buttons are drawn from. A delete only carries the
      // primary key, which is all removing somebody needs.
      if (!removed && !row.option_id) return false;

      setFeedData((current) =>
        current
          ? current.map((bet) => {
              if (bet.id !== betId) return bet;
              // Switching sides arrives as an update, so the old row goes
              // whichever kind of event this is.
              const others = (bet.positions ?? []).filter((p) => p.user_id !== whose);
              return {
                ...bet,
                positions: removed
                  ? others
                  : [
                      ...others,
                      {
                        user_id: whose,
                        side: row.side ?? null,
                        option_id: row.option_id as string,
                        // Realtime hands over the row, not its embeds, so the
                        // footer's "who moved last" has a timestamp but no
                        // name until the next read fills it in. A nameless
                        // line is not drawn at all, which is better than one
                        // that says "Someone".
                        joined_at: new Date().toISOString(),
                        user: null,
                      },
                    ],
              };
            })
          : current
      );
      return true;
    },
    [setFeedData]
  );

  useFeedRealtime(feedGroupIds, refresh, patchPosition);

  // A feed left open on a locked phone comes back with expired signed URLs and
  // no error anywhere — it just renders broken tiles. Nothing failed, so
  // nothing retries; only a re-read re-signs.
  useForegroundRefresh(refresh, Boolean(userId));

  // Tab screens stay mounted, so without this the feed would still be showing
  // whatever it loaded at launch — a bet you just posted would not appear
  // until you pulled to refresh. Realtime covers other people's changes; this
  // covers your own.
  useFocusEffect(refresh);

  // The card is most of the screen, not all of it: the sliver of the next one
  // is what tells you there is more below.
  //
  // Measured, not derived from the window. `useWindowDimensions` reports the
  // whole screen including the status bar and the home indicator, so deriving
  // a card height from it was right in a browser — where both are zero — and
  // wrong on every phone, by the height of the notch. The list reports the box
  // it actually got; `height` is only the first-paint estimate before layout
  // lands.
  // The list's own box, minus the floating bar it scrolls under, minus a
  // sliver of the next card — that sliver is the whole reason the feed reads
  // as scrollable rather than as one screen.
  const available = listHeight ?? height - tabInset;
  // One bet, nearly the whole feed. What is subtracted is only the floating
  // bar the list scrolls under and a sliver of the next card — the sliver is
  // the whole reason the feed reads as scrollable rather than as one screen,
  // so it is small but never nothing.
  const cardHeight = Math.max(360, available - tabInset - SLIVER);
  // The gap between posts, and the only thing separating them now that the
  // cards have no border. Wide enough that two bets never visually merge,
  // narrow enough that it reads as a seam rather than a margin.
  /** Each card's real height once it has laid out. See `snapOffsets`. */
  const [heights, setHeights] = useState<Map<string, number>>(new Map());

  // What is waiting on you, first. See `attention.ts` — this replaces a
  // partition that put every bet you had *already answered* above every bet
  // you had not, which buried the only cards on the screen that needed a
  // human. `now` is pinned per pass so a deadline cannot expire between two
  // comparisons inside the same sort.
  const bets = useMemo(
    () => orderForViewer(feed.data ?? [], userId, Date.now()),
    [feed.data, userId]
  );

  // Who has something running, for the rail at the top. Derived from rows the
  // feed already holds — the creators and rosters embedded on every bet, plus
  // the members of the groups it read — so the faces cost no extra request.
  //
  // Keyed on `feed.data` rather than on `bets`: the ordering does not change
  // who is live, and this would otherwise rebuild on every re-sort.
  const rail = useMemo(
    () =>
      livePeople(
        feed.data ?? [],
        (groups.data ?? []).flatMap((group) => group.members ?? []),
        userId,
        Date.now()
      ),
    [feed.data, groups.data, userId]
  );

  // The bell's two lists. Built only while the sheet is open: the count above
  // is what the dot needs, and nothing else reads the rows.
  const waiting = useMemo<WaitingBet[]>(() => {
    if (!activityOpen) return [];
    const now = Date.now();
    return bets.flatMap((bet) => {
      const kind = attentionFor(bet, userId, now);
      return kind
        ? [
            {
              id: bet.id,
              title: bet.title,
              groupName: bet.group?.name ?? null,
              closeAt: bet.close_at,
              kind,
            },
          ]
        : [];
    });
  }, [activityOpen, bets, userId]);
  const recent = useMemo(
    () => (activityOpen ? recentActivity(bets, userId) : []),
    [activityOpen, bets, userId]
  );

  /** How much of the feed is waiting on this person, and for what. */
  const attention = useMemo(() => countAttention(bets, userId, Date.now()), [bets, userId]);
  const attentionLine = describeAttention(attention);

  // Published for the tab bar, which cannot see the feed's rows once you have
  // navigated away — and being right while the feed is unmounted is the
  // badge's whole job. See `attention-store.ts`.
  useEffect(() => {
    setAttentionCount(attention.total);
  }, [attention.total]);

  // Deadline reminders are local notifications, so the phone has to be told
  // what is currently outstanding. The feed already knows: it holds every open
  // bet in every group you are in, along with whether you have answered it.
  // Rebuilt on every feed change, which is also how a reminder goes away after
  // you pick a side.
  const wantsDeadlines = profile?.notify_deadlines ?? true;

  // Keyed on what a reminder is actually made of, not on the bets array.
  //
  // `bets` is a new array every time anything in the feed changes — a like, a
  // comment count, somebody else taking a side — and rescheduling means
  // cancelling every notification this module owns and scheduling them all
  // again, one bridge call at a time. Tapping a heart was doing that.
  //
  // `toReminderBet` reads exactly four things, so a signature of those four is
  // a complete answer to "would the schedule come out any different". A like
  // does not move it; picking a side does, which is what makes the reminder go
  // away.
  const reminderKey = useMemo(
    () =>
      bets
        .map((bet) => {
          const answered = (bet.positions ?? []).some((p) => p.user_id === userId);
          return `${bet.id}:${bet.close_at ?? ''}:${bet.status}:${answered ? 1 : 0}`;
        })
        .join('|'),
    [bets, userId]
  );

  const betsRef = useRef(bets);
  betsRef.current = bets;

  useEffect(() => {
    void syncDeadlineReminders(
      betsRef.current.map((bet) => toReminderBet(bet, userId || null)),
      wantsDeadlines
    );
  }, [reminderKey, userId, wantsDeadlines]);

  const newCount = useMemo(
    () => bets.filter((bet) => isNewSince(bet.created_at, since, bet.creator_id, userId)).length,
    [bets, since, userId]
  );

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first?.item && typeof first.item === 'object' && 'id' in first.item) {
      setActiveId((first.item as { id: string }).id);
    }
    // Anything past the first card counts as "away from the top".
    setScrolledAway((first?.index ?? 0) > 0);
  });

  async function pickOption(betId: string, optionId: string) {
    setBusy({ betId, optionId });
    try {
      await joinBetOption(betId, optionId);
      await reloadFeed({ silent: true });
    } catch {
      // The realtime refresh will put the card back the way it really is.
      await reloadFeed({ silent: true });
    } finally {
      setBusy(null);
    }
  }

  /**
   * The heart has already moved by the time this runs — `BetActions` owns the
   * optimistic state and rolls itself back if this throws.
   *
   * The write is followed by a **patch, not a refetch**. Re-reading the feed to
   * move one number meant a hundred bets and every one of their signed URLs,
   * which is absurd next to the one row that actually changed — and the card
   * would visibly restate itself a second later. Patching also survives the
   * card scrolling out of the window and remounting, which the row's own
   * optimistic state does not.
   */
  async function toggleLike(betId: string, next: boolean) {
    await setBetLike(betId, userId, next);
    setFeedData((current) =>
      current
        ? current.map((bet) =>
            bet.id === betId
              ? {
                  ...bet,
                  likes: next
                    ? [...(bet.likes ?? []), { user_id: userId }]
                    : (bet.likes ?? []).filter((like) => like.user_id !== userId),
                }
              : bet
          )
        : current
    );
  }

  /**
   * The same trade the like makes: patch the one number that moved rather than
   * re-reading a hundred bets and re-signing every media URL to change a count
   * by one. PostgREST hands an aggregate embed back as a one-row array, which
   * is the shape `betSocial` reads.
   */
  function patchCommentCount(betId: string, total: number) {
    setFeedData((current) =>
      current
        ? current.map((bet) => (bet.id === betId ? { ...bet, comments: [{ count: total }] } : bet))
        : current
    );
  }

  const myGroups = groups.data ?? [];

  /**
   * Where each card starts, measured rather than assumed.
   *
   * Rows used to be identical — one card was exactly one screenful — so
   * `getItemLayout` could hand the list an offset without it measuring
   * anything, and `snapToInterval` was that same number. A bet with no photo
   * is shorter than one with a photo now, so neither of those holds: a fixed
   * interval would drift further out of alignment with every card scrolled
   * past, and a fixed `getItemLayout` would place cells at coordinates they
   * are not at.
   *
   * So the cards report their own height on layout and the snap points are
   * the running total. It costs a measure per cell, which is what
   * `getItemLayout` existed to avoid — that is the price of two card shapes,
   * and the list is windowed to five, so it is a measure of five views rather
   * than of a hundred.
   *
   * A card that has not been measured yet counts as a full-height one: it is
   * the taller of the two, so an unmeasured run of cards snaps slightly long
   * rather than landing mid-card, and corrects as they mount.
   */
  const onCardLayout = useCallback((betId: string, measured: number) => {
    setHeights((current) =>
      current.get(betId) === measured ? current : new Map(current).set(betId, measured)
    );
  }, []);

  const snapOffsets = useMemo(() => {
    const offsets: number[] = [];
    let running = LIST_TOP;
    for (const bet of bets) {
      offsets.push(running);
      running += (heights.get(bet.id) ?? cardHeight) + CARD_GAP;
    }
    return offsets;
  }, [bets, heights, cardHeight]);

  // Hoisted out of the JSX so its identity only changes when something a card
  // actually draws from changes. As an inline arrow it was a new function on
  // every render — including every like and every realtime position patch —
  // which re-ran the cell renderer for every mounted card. `FeedCard`'s own
  // memo caught most of that, but the cheapest re-render is the one that is
  // never requested.
  const renderCard = useCallback(
    ({ item }: { item: BetWithPositions }) => (
      // The gap comes from the constant, not from a class, because the snap
      // offsets add the same number. When the two differed, every card you
      // scrolled past put the next one a few pixels further out.
      <ContentWidth style={{ marginBottom: CARD_GAP }}>
        <FeedCard
          bet={item}
          currentUserId={userId}
          height={cardHeight}
          onMeasured={onCardLayout}
          active={activeId === item.id}
          isNew={isNewSince(item.created_at, since, item.creator_id, userId)}
          onPickOption={(optionId) => pickOption(item.id, optionId)}
          busyOptionId={busy?.betId === item.id ? busy.optionId : null}
          onToggleLike={(next) => toggleLike(item.id, next)}
          onOpenComments={() => setCommentsFor(item.id)}
        />
      </ContentWidth>
    ),
    // `pickOption` and `toggleLike` are declared in this component and close
    // over nothing that is not already listed here, which is the same reason
    // `FeedCard`'s comparator skips its callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, cardHeight, activeId, since, busy, onCardLayout]
  );

  return (
    <Screen>
      <SafeAreaView edges={['top']} className="flex-1">
        {/* The app's own face, once, on the screen it opens onto — and the
            bell, which carries a red dot for as long as a bet needs you. */}
        <ContentWidth className="flex-row items-center justify-between px-5 pt-3">
          <View className="flex-row items-center gap-2">
            <AppMark size={26} />
            <Text className="text-xl font-bold tracking-[-0.44px] text-primary">Betta</Text>
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={attentionLine ? `Activity. ${attentionLine}.` : 'Activity'}
            onPress={() => {
              tap();
              setActivityOpen(true);
            }}
            scaleTo={0.92}
            style={{ width: 44, height: 44, marginRight: -8 }}
            className="items-center justify-center"
          >
            <BellIcon size={24} color={colors.text} />
            {attention.total > 0 && (
              <View className="absolute right-[9px] top-2 h-[13px] w-[13px] rounded-full border-2 border-canvas bg-negative" />
            )}
          </PressableScale>
        </ContentWidth>

        {/* Who has something running.

            Fixed above the list rather than handed to it as a header: the
            feed's snap offsets are a running total that starts at the list's
            own padding, so a header would put every snap point out by its
            height. */}
        {!feed.loading && myGroups.length > 0 && (
          <Animated.View
            entering={reduced ? FadeIn.duration(motion.duration.fast) : FadeInDown.duration(220)}
            className="pb-1 pt-2"
          >
            <ContentWidth>
              <LiveRail
                people={rail}
                groupCount={myGroups.length}
                onlyGroupId={myGroups.length === 1 ? (myGroups[0]?.id ?? null) : null}
              />
            </ContentWidth>
          </Animated.View>
        )}

        {feed.error && (
          <View className="px-4">
            <ErrorNotice message={feed.error} />
          </View>
        )}

        <View
          className="flex-1"
          onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
        >
          {feed.loading ? (
            <ContentWidth className="pt-2.5">
              <BetFeedSkeleton />
            </ContentWidth>
          ) : bets.length === 0 ? (
            <ContentWidth className="flex-1 justify-center px-4">
              {/* An empty feed used to be a sentence and a button to another
                  tab. Somebody with no bets does not need to be told they have
                  no bets — they need one to post. */}
              <BetSuggestions
                groups={myGroups}
                count={3}
                heading="Nothing running yet"
                subheading="Pick one to get started, or write your own. Everything stays editable."
              />
            </ContentWidth>
          ) : (
            <>
              <FlatList
                ref={listRef}
                data={bets}
                keyExtractor={(bet) => bet.id}
                // Offsets rather than one interval: a bet with no photo is a
                // shorter card, so there is no single number that lands every
                // flick on a whole bet. See `snapOffsets`.
                snapToOffsets={snapOffsets}
                decelerationRate="fast"
                snapToAlignment="start"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                  paddingTop: LIST_TOP,
                  paddingBottom: tabInset,
                }}
                onViewableItemsChanged={onViewableItemsChanged.current}
                viewabilityConfig={VIEWABILITY}
                initialNumToRender={INITIAL_CARDS}
                maxToRenderPerBatch={BATCH_CARDS}
                windowSize={WINDOW_CARDS}
                // Cards that have scrolled well away stop occupying the native
                // view tree. It is a no-op on iOS and a real saving on Android,
                // where a deep offscreen hierarchy still costs to traverse.
                removeClippedSubviews
                refreshControl={
                  <RefreshControl
                    refreshing={feed.refreshing}
                    onRefresh={() => feed.reload()}
                    tintColor={colors.textTertiary}
                  />
                }
                renderItem={renderCard}
                ListFooterComponent={
                  <ContentWidth className="px-4 pb-8 pt-6">
                    {/* The end of the feed is where people leave. Giving it
                        something to do is worth more than a full stop. */}
                    <BetSuggestions
                      groups={myGroups}
                      count={2}
                      heading="That's everything"
                      subheading="You're caught up. Start one of these in your groups and give them something to argue about."
                    />
                  </ContentWidth>
                }
              />

              {/* Back to the top, and how much you missed. Only once there is
                  somewhere to go back to. */}
              {scrolledAway && (
                <Animated.View
                  entering={reduced ? FadeIn.duration(motion.duration.fast) : FadeInDown.duration(220)}
                  exiting={FadeOut.duration(140)}
                  pointerEvents="box-none"
                  className="absolute inset-x-0 top-0 items-center pt-2"
                >
                  <PressableScale
                    scaleTo={0.94}
                    onPress={() => {
                      tap();
                      listRef.current?.scrollToOffset({ offset: 0, animated: true });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      newCount > 0
                        ? `${newCount} new ${newCount === 1 ? 'bet' : 'bets'}, back to the top`
                        : 'Back to the top'
                    }
                    className="flex-row items-center gap-1.5 rounded-full border border-chrome-edge bg-accent px-3.5 py-2"
                  >
                    <ChevronUpIcon size={15} color={colors.accentInk} />
                    <Text className="text-sm font-semibold text-accent-ink">
                      {newCount > 0
                        ? `${newCount} new ${newCount === 1 ? 'bet' : 'bets'}`
                        : 'Back to top'}
                    </Text>
                  </PressableScale>
                </Animated.View>
              )}
            </>
          )}
        </View>
      </SafeAreaView>

      <ActivitySheet
        open={activityOpen}
        waiting={waiting}
        recent={recent}
        onClose={() => setActivityOpen(false)}
      />

      {/* One sheet for the whole feed, pointed at whichever bet is open. A
          `FlatList` keeps several cards mounted, so a sheet per card would be
          several modals stacked on one screen. */}
      <BetCommentsSheet
        betId={commentsFor}
        onClose={() => setCommentsFor(null)}
        onTotalChange={patchCommentCount}
        onReportComment={(comment) =>
          setReporting({
            kind: 'comment',
            id: comment.id,
            authorId: comment.user_id,
            authorName: comment.author?.display_name ?? 'this person',
            noun: 'this comment',
          })
        }
        currentUserId={userId}
        currentUserName={profile?.display_name}
        currentUserAvatar={profile?.avatar_url}
      />

      {/* Asked here rather than on sign-in, and only once there is a bet on
          screen to be notified *about*. A cold permission prompt gets declined,
          and on iOS a declined prompt is effectively permanent. */}
      <NotificationPrimer ready={!feed.loading && bets.length > 0} />

      {/* Blocking changes what the feed may show, so a successful block has to
          re-read it rather than leave the blocked person's bets on screen. */}
      <ReportSheet
        target={reporting}
        onClose={() => setReporting(null)}
        onBlocked={() => {
          setCommentsFor(null);
          void reloadFeed({ silent: true });
        }}
      />
    </Screen>
  );
}
