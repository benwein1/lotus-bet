import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from '@/components/animated';

import { AvatarPicker } from '@/components/avatar-picker';
import { BetGrid } from '@/components/bet-grid';
import { SettingsIcon } from '@/components/icons';
import { ContentWidth, Screen } from '@/components/screen';
import { ScrollTabs } from '@/components/scroll-tabs';
import { SeasonCard, SeasonStats, StreakBanner, WeekAlive } from '@/components/season-header';
import { BetGridSkeleton, LedgerSkeleton } from '@/components/skeletons';
import { StatsSheet } from '@/components/stats-sheet';
import {
  Avatar,
  ErrorNotice,
  Loading,
  Money,
  Panel,
  PressableScale,
  SectionLabel,
  Skeleton,
} from '@/components/ui';
import { useAsync } from '@/hooks/use-async';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTabBarInset } from '@/hooks/use-tab-bar-inset';
import { waitingLines } from '@/lib/attention';
import { formatShortDate, formatSince } from '@/lib/format';
import { buildSeries, dominantCurrency } from '@/lib/profile-chart';
import {
  fetchBetsIJoined,
  fetchMyActivityTimes,
  fetchMyBets,
  fetchMyGroupCount,
  fetchMyHistory,
  fetchMyPersonBalances,
  fetchMyStats,
  fetchMyTotalsByCurrency,
  fetchUnsettledBets,
  type HistoryEntry,
} from '@/lib/queries';
import { buildSeason, dayStreak } from '@/lib/season';
import type { PersonBalance } from '@/lib/database.types';
import { useAuth } from '@/providers/auth-provider';
import { useColors } from '@/providers/theme-provider';
import { motion } from '@/theme';

type TabKey = 'started' | 'in' | 'ledger';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'started', label: 'Started' },
  { key: 'in', label: 'In on' },
  { key: 'ledger', label: 'Ledger' },
];

/**
 * You: how the last few weeks have gone, what is waiting, and every bet you
 * have been part of.
 *
 * Nothing here is about how the app works. Appearance, notifications, the
 * legal documents, sign out and delete all sit behind the control at the top
 * right, because a profile is a page you would show someone and a screen with
 * "Delete account" on it is not.
 *
 * The header is one long scroll above the tabs, not a fixed block: streak,
 * weeks, figures, then what needs you. All of it is derived from rows the app
 * already holds, so none of it can disagree with the ledger underneath.
 */
export default function ProfileScreen() {
  const { session, profile, updateProfile } = useAuth();
  const colors = useColors();
  const router = useRouter();
  const reduced = useReducedMotion();
  const tabInset = useTabBarInset();
  const userId = session?.user.id ?? '';

  const stats = useAsync(fetchMyStats, [userId]);
  const totals = useAsync(fetchMyTotalsByCurrency, [userId]);
  const history = useAsync(() => fetchMyHistory(userId), [userId]);
  const owed = useAsync(() => fetchMyPersonBalances(userId), [userId]);
  const mine = useAsync(() => fetchMyBets(userId), [userId]);
  const joined = useAsync(() => fetchBetsIJoined(userId), [userId]);
  const activity = useAsync(() => fetchMyActivityTimes(userId), [userId]);
  const unsettled = useAsync(fetchUnsettledBets, [userId]);
  const groupCount = useAsync(fetchMyGroupCount, [userId]);

  const [tab, setTab] = useState<TabKey>('started');
  const [statsOpen, setStatsOpen] = useState(false);
  const [pulling, setPulling] = useState(false);

  const { reload: reloadStats } = stats;
  const { reload: reloadTotals } = totals;
  const { reload: reloadHistory } = history;
  const { reload: reloadOwed } = owed;
  const { reload: reloadMine } = mine;
  const { reload: reloadJoined } = joined;
  const { reload: reloadActivity } = activity;
  const { reload: reloadUnsettled } = unsettled;
  const { reload: reloadGroupCount } = groupCount;

  const refreshAll = useCallback(
    () =>
      Promise.all(
        [
          reloadStats,
          reloadTotals,
          reloadHistory,
          reloadOwed,
          reloadMine,
          reloadJoined,
          reloadActivity,
          reloadUnsettled,
          reloadGroupCount,
        ].map((reload) => reload({ silent: true }))
      ),
    [
      reloadStats,
      reloadTotals,
      reloadHistory,
      reloadOwed,
      reloadMine,
      reloadJoined,
      reloadActivity,
      reloadUnsettled,
      reloadGroupCount,
    ]
  );

  useFocusEffect(
    useCallback(() => {
      void refreshAll();
    }, [refreshAll])
  );

  const entries = useMemo(
    () =>
      (history.data ?? []).map((entry) => ({
        amountAgorot: Number(entry.amount_agorot),
        at: entry.created_at,
        currency: entry.group?.currency ?? null,
      })),
    [history.data]
  );

  const currency = useMemo(() => dominantCurrency(entries), [entries]);
  const series = useMemo(() => buildSeries(entries, currency), [entries, currency]);
  const season = useMemo(() => buildSeason(entries, currency), [entries, currency]);
  const streak = useMemo(() => dayStreak(activity.data ?? []), [activity.data]);
  const waiting = useMemo(
    () => waitingLines(unsettled.data ?? [], userId),
    [unsettled.data, userId]
  );

  if (!profile) return <Loading label="Loading your profile…" />;

  const entering = (delay: number) =>
    reduced
      ? FadeIn.duration(motion.duration.fast)
      : FadeInDown.delay(delay).duration(motion.duration.base);

  const since = profile.created_at ? formatSince(profile.created_at) : null;
  const groups = groupCount.data;
  const about = [
    since ? `In Betta since ${since}` : null,
    groups ? `${groups} ${groups === 1 ? 'group' : 'groups'}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const openStats = () => setStatsOpen(true);
  // Each block waits for its own read and is left out if that read failed: a
  // streak of zero because the network dropped is a lie about somebody's week.
  const failed = history.error ?? activity.error ?? unsettled.error;

  return (
    <Screen>
      <SafeAreaView edges={['top']} className="flex-1">
        <ScrollTabs
          tabs={TABS}
          value={tab}
          onChange={setTab}
          bottomInset={tabInset}
          refreshing={pulling}
          onRefresh={() => {
            setPulling(true);
            void refreshAll().finally(() => setPulling(false));
          }}
          header={
            <ContentWidth className="px-4 pb-[18px] pt-3">
              <View className="h-10 flex-row items-center justify-between">
                {/* The handle is the one thing people need *from* you: it is
                    how somebody challenges you without sharing a group. */}
                <Text numberOfLines={1} className="shrink text-subhead font-semibold text-secondary">
                  {profile.username ? `@${profile.username}` : ''}
                </Text>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel="Settings"
                  onPress={() => router.push('/settings')}
                  scaleTo={0.92}
                  style={{ width: 40, height: 40 }}
                  className="items-center justify-center"
                >
                  <SettingsIcon size={22} color={colors.text} />
                </PressableScale>
              </View>

              <View className="mt-2 flex-row items-center gap-3.5">
                <AvatarPicker
                  quiet
                  name={profile.display_name}
                  id={profile.id}
                  uri={profile.avatar_url}
                  size={64}
                  owner={{ kind: 'users', id: profile.id }}
                  onChange={(url) => updateProfile({ avatar_url: url })}
                />
                <View className="min-w-0 flex-1">
                  <Text numberOfLines={1} className="text-[18px] font-bold leading-[23px] text-primary">
                    {profile.display_name}
                  </Text>
                  <Text numberOfLines={1} className="mt-[3px] text-sm text-secondary">
                    {about}
                  </Text>
                </View>
              </View>

              {failed && (
                <View className="mt-4">
                  <ErrorNotice message={failed} />
                </View>
              )}

              {activity.data ? (
                <Animated.View entering={entering(0)}>
                  <StreakBanner streak={streak} />
                </Animated.View>
              ) : activity.loading ? (
                <View className="mt-4">
                  <Skeleton height={82} radius={20} />
                </View>
              ) : null}

              {history.data ? (
                <Animated.View entering={entering(40)}>
                  <SectionLabel className="mt-[22px]">Week by week</SectionLabel>
                  <SeasonCard season={season} onPress={openStats} />
                  <SeasonStats season={season} streak={streak} onPress={openStats} />
                  {/* Only for an account that genuinely plays in more than
                      one. Without it, two currencies would read as one. */}
                  {(totals.data ?? []).filter((t) => t.netAgorot !== 0).length > 1 && (
                    <Text className="mt-2 px-1 text-xs text-secondary">
                      Counted in {season.currency}. Your other currencies are in the full record.
                    </Text>
                  )}
                </Animated.View>
              ) : history.loading ? (
                <View className="mt-14">
                  <Skeleton height={176} radius={20} />
                </View>
              ) : null}

              {unsettled.data ? (
                <Animated.View entering={entering(80)}>
                  <WeekAlive
                    lines={waiting}
                    onOpenBet={(id) => router.push({ pathname: '/bet/[id]', params: { id } })}
                    onOpenFeed={() => router.navigate('/')}
                    onPost={() => router.navigate('/groups')}
                  />
                </Animated.View>
              ) : null}
            </ContentWidth>
          }
          renderPage={(key) => (
            <ContentWidth className={key === 'ledger' ? 'px-4 pt-[18px]' : 'px-4 pt-1'}>
              {key === 'started' &&
                (mine.loading ? (
                  <BetGridSkeleton />
                ) : (mine.data ?? []).length === 0 ? (
                  // Authorship, not participation: a bet you created and never
                  // took a side on is still yours, and this is where it lives.
                  <EmptyWall text={mine.error ?? 'Bets you post land here.'} />
                ) : (
                  <BetGrid bets={mine.data ?? []} />
                ))}

              {key === 'in' &&
                (joined.loading ? (
                  <BetGridSkeleton />
                ) : (joined.data ?? []).length === 0 ? (
                  <EmptyWall text={joined.error ?? 'Take a side on something and it lands here.'} />
                ) : (
                  <BetGrid bets={joined.data ?? []} />
                ))}

              {key === 'ledger' && (
                <>
                  <PeopleLedger people={owed.data ?? []} loading={owed.loading} error={owed.error} />
                  <SectionLabel className="mt-[22px]">Bet history</SectionLabel>
                  {history.loading ? (
                    <LedgerSkeleton />
                  ) : (history.data ?? []).length === 0 ? (
                    <Text className="text-[14px] leading-5 text-secondary">
                      Nothing settled yet. Once a bet you joined gets called, it lands here.
                    </Text>
                  ) : (
                    <Panel>
                      {(history.data ?? []).map((entry, i) => (
                        <HistoryRow key={entry.id} entry={entry} first={i === 0} />
                      ))}
                    </Panel>
                  )}
                </>
              )}
            </ContentWidth>
          )}
        />
      </SafeAreaView>

      <StatsSheet
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        stats={stats.data}
        series={series}
        totals={totals.data ?? []}
      />
    </Screen>
  );
}

/** An empty tab, in the space the first row of squares would take. */
function EmptyWall({ text }: { text: string }) {
  return (
    <View className="h-[120px] items-center justify-center px-6">
      <Text className="text-center text-[14px] leading-5 text-secondary">{text}</Text>
    </View>
  );
}

/**
 * Who you owe, and who owes you, netted across every group.
 *
 * Two lists rather than one signed column, because the two directions are read
 * differently: what you are owed is news, what you owe is a to-do.
 *
 * The figures are the same ones settle-up would quote, computed by the same
 * `simplifyDebts`. They can move when somebody else settles, because who pays
 * whom is a suggestion the netting makes, not a debt anyone recorded — the
 * ledger only ever stores a balance per person per group.
 */
function PeopleLedger({
  people,
  loading,
  error,
}: {
  people: PersonBalance[];
  loading: boolean;
  error: string | null;
}) {
  const lists = [
    { title: 'Owes you', rows: people.filter((person) => person.amountAgorot > 0) },
    { title: 'You owe', rows: people.filter((person) => person.amountAgorot < 0) },
  ].filter((list) => list.rows.length > 0);

  if (loading || error || lists.length === 0) {
    return (
      <>
        <SectionLabel>Who owes who</SectionLabel>
        {loading ? (
          <LedgerSkeleton />
        ) : (
          <Text className="text-[14px] leading-5 text-secondary">
            {error ?? 'You are square with everyone. Nothing outstanding in any of your groups.'}
          </Text>
        )}
      </>
    );
  }

  return (
    <>
      {lists.map((list, i) => (
        <View key={list.title} className={i === 0 ? '' : 'mt-[22px]'}>
          <SectionLabel>{list.title}</SectionLabel>
          <Panel>
            {list.rows.map((person, index) => (
              <PersonRow
                // One person can appear once per currency.
                key={`${person.user.id}:${person.currency}`}
                person={person}
                first={index === 0}
              />
            ))}
          </Panel>
        </View>
      ))}
    </>
  );
}

function PersonRow({ person, first }: { person: PersonBalance; first: boolean }) {
  return (
    <View
      className={`flex-row items-center gap-[11px] px-3.5 py-[11px] ${
        first ? '' : 'border-t border-divider'
      }`}
    >
      <Avatar
        id={person.user.id}
        name={person.user.display_name}
        uri={person.user.avatar_url}
        size={34}
      />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[14px] font-semibold text-primary">
          {person.user.display_name}
        </Text>
        <Text numberOfLines={1} className="mt-px text-xs text-secondary">
          {person.groupNames.join(', ')}
        </Text>
      </View>
      <Money
        agorot={Math.abs(person.amountAgorot)}
        currency={person.currency}
        size="sm"
        tone={person.amountAgorot > 0 ? 'positive' : 'negative'}
      />
    </View>
  );
}

function HistoryRow({ entry, first }: { entry: HistoryEntry; first: boolean }) {
  const winningLabel =
    entry.bet.winning_option === 'a' ? entry.bet.option_a_label : entry.bet.option_b_label;

  return (
    <View
      className={`flex-row items-center gap-[11px] px-3.5 py-3 ${
        first ? '' : 'border-t border-divider'
      }`}
    >
      <View className="min-w-0 flex-1">
        <Text numberOfLines={2} className="text-[14px] font-semibold leading-[19px] text-primary">
          {entry.bet.title}
        </Text>
        <Text numberOfLines={1} className="mt-px text-xs text-secondary">
          {winningLabel} won in {entry.group.name}, {formatShortDate(entry.created_at)}
        </Text>
      </View>
      <Money agorot={entry.amount_agorot} currency={entry.group.currency} size="sm" sign />
    </View>
  );
}
