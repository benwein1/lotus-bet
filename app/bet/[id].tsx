import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, ZoomIn } from '@/components/animated';

import { BackHeader } from '@/components/back-header';
import { BetActions, betSocial } from '@/components/bet-actions';
import { betSlices, myOptionId, winningLabel } from '@/components/bet-card';
import { BetComments } from '@/components/bet-comments';
import { BetForm, MetBefore, VersusCard, type FormPerson } from '@/components/bet-form';
import { DoubleTapToLike } from '@/components/double-tap-like';
import { BetMediaView } from '@/components/bet-media';
import { BetProof } from '@/components/bet-proof';
import { ReportSheet, type ReportTarget } from '@/components/report-sheet';
import { splitMedia } from '@/lib/media';
import {
  AlertIcon,
  CheckIcon,
  ChevronRightIcon,
  LockIcon,
  TrophyIcon,
} from '@/components/icons';
import { OddsBar, type OddsSlice } from '@/components/odds-bar';
import { ContentWidth, Screen } from '@/components/screen';
import { BetSkeleton } from '@/components/skeletons';
import {
  AvatarStack,
  Button,
  ErrorNotice,
  Money,
  Panel,
  PressableScale,
  SectionLabel,
  tap,
  useConfirm,
} from '@/components/ui';
import { useAsync } from '@/hooks/use-async';
import { useForegroundRefresh } from '@/hooks/use-foreground-refresh';
import { useGoBack } from '@/hooks/use-go-back';
import { useGroupRealtime } from '@/hooks/use-group-realtime';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import type { BetWithPositions, UserRow } from '@/lib/database.types';
import { formatMoney, isForfeit } from '@/lib/currency';
import { formatCloses } from '@/lib/format';
import { shareBet } from '@/lib/invites';
import { previewShareAgorot } from '@/lib/payout';
import { shortNames } from '@/lib/names';
import {
  cancelBet,
  fetchBet,
  fetchGroupLedger,
  joinBetOption,
  leaveBet,
  lockBet,
  resolveBet,
  setBetLike,
} from '@/lib/queries';
import { useAuth } from '@/providers/auth-provider';
import { useColors, useScheme } from '@/providers/theme-provider';
import { motion, optionColor, optionInk, optionSoftColor, tabular } from '@/theme';

export default function BetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const betId = id ?? '';
  const { session, profile } = useAuth();
  const colors = useColors();
  const scheme = useScheme();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const userId = session?.user.id ?? '';

  // One request, not three. The group's members and the ledger rows used to be
  // their own `useAsync`, each keyed on something only the *first* response
  // could supply — the group id, the status — so opening a bet was a waterfall
  // three deep on a cold cache. `fetchBet` embeds both now.
  const bet = useAsync(() => fetchBet(betId), [betId]);
  const groupId = bet.data?.group_id;
  // Everybody's form, and the score between the two sides. A second read, and
  // the one thing here that waits on the first: it never holds the screen up,
  // it fills in a row of dots once the bet is already on it.
  const history = useAsync(
    () => (groupId ? fetchGroupLedger(groupId) : Promise.resolve([])),
    [groupId]
  );

  const [busy, setBusy] = useState(false);
  // The resolve sheet, opened from the row under the two options.
  const [calling, setCalling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  /** What the report/block sheet is pointed at, if anything. */
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const { ask, dialog } = useConfirm();

  // See the note in group/[id]/index.tsx: depend on the stable `reload`, not
  // on the state object, or the Realtime channel reopens every render.
  const { reload: reloadBet } = bet;

  const refresh = useCallback(() => {
    void reloadBet({ silent: true });
  }, [reloadBet]);

  useGroupRealtime(groupId, refresh);

  // Same reason as the feed: the hero photo is a signed URL with an hour on it,
  // and a screen nobody has touched never re-signs.
  useForegroundRefresh(refresh, Boolean(betId));

  // Same reason as the group screen: this one is still mounted under the
  // settle-up screen, so a balance settled there would otherwise be stale on
  // the way back.
  useFocusEffect(refresh);

  if (!bet.data) {
    // The back button is up while it loads, and stays up when it fails.
    return (
      <Screen>
        <Stack.Screen options={{ headerShown: false }} />
        <BackHeader label="" onBack={goBack} />
        <ContentWidth className="px-4 pt-2">
          {bet.loading ? (
            <BetSkeleton />
          ) : (
            <>
              <ErrorNotice message={bet.error ?? 'This bet is not available.'} />
              <Button title="Back to the feed" variant="tinted" onPress={goBack} />
            </>
          )}
        </ContentWidth>
      </Screen>
    );
  }

  const data = bet.data;
  const slices = betSlices(data);
  const social = betSocial(data, userId);
  const picked = myOptionId(data, userId);
  const isCreator = data.creator_id === userId;
  const closes = formatCloses(data.close_at, { time: true });
  const deadlinePassed = closes === 'closed';
  const canJoin = data.status === 'open' && !deadlinePassed;
  const isResolved = data.status === 'resolved';
  const isCancelled = data.status === 'cancelled';
  // The hero at the top of the screen is the bet's *illustration*; proof of
  // outcome is a separate gallery further down. Without the split, a photo
  // somebody added after the result would silently become the bet's face.
  const { attachments: media, proof } = splitMedia(data.media ?? []);

  // The same rule the RLS policy enforces, mirrored here only so the button is
  // absent rather than present-and-refused. The server is still the gate.
  const iHadASide = (data.positions ?? []).some((p) => p.user_id === userId);
  const canAddProof = isResolved && (isCreator || iHadASide);

  const myLedgerAmount =
    (data.ledger ?? []).find((entry) => entry.user_id === userId)?.amount_agorot ?? null;

  const usersById = new Map<string, UserRow>(
    (data.group?.members ?? []).map((m) => [m.user_id, m.user])
  );

  // Short in the lines and rows; `creatorName` stays whole for the report
  // sheet, where who exactly matters.
  const names = shortNames([
    ...[...usersById].map(([id, user]) => ({ id, name: user.display_name })),
    ...(data.positions ?? []).flatMap((position) =>
      position.user && !usersById.has(position.user_id)
        ? [{ id: position.user_id, name: position.user.display_name }]
        : []
    ),
  ]);
  const creatorName =
    usersById.get(data.creator_id)?.display_name ?? data.creator?.display_name ?? 'this person';

  // Everybody on a side, first in first. The order decides who stands for a
  // side on the card at the top: whoever got there before the others did.
  const roster: FormPerson[] = [...(data.positions ?? [])]
    .sort((x, y) => (x.joined_at < y.joined_at ? -1 : 1))
    .map((position) => {
      const user = usersById.get(position.user_id) ?? position.user;
      const optionIndex = slices.findIndex((slice) => slice.id === position.option_id);
      return {
        id: position.user_id,
        name: user?.display_name ?? 'Someone',
        shortName: names.get(position.user_id) ?? 'Someone',
        avatarUrl: user?.avatar_url ?? null,
        optionLabel: slices[optionIndex]?.label ?? '',
        optionIndex: Math.max(0, optionIndex),
      };
    });

  // You stand for your own side. Nobody opens a bet to see who else is
  // representing the thing they put themselves behind.
  const faceOf = (index: number) =>
    roster.find((person) => person.optionIndex === index && person.id === userId) ??
    roster.find((person) => person.optionIndex === index) ??
    null;

  const pair: readonly [OddsSlice, OddsSlice] | null =
    slices.length === 2 && slices[0] && slices[1] ? [slices[0], slices[1]] : null;
  const faceA = faceOf(0);
  const faceB = faceOf(1);
  const ledger = history.data ?? [];

  const stake = isForfeit(data)
    ? null
    : formatMoney(data.total_pot_agorot, data.group?.currency);
  const posted = `Posted by ${isCreator ? 'you' : (names.get(data.creator_id) ?? creatorName)}`;
  const state = isResolved
    ? 'called'
    : isCancelled
      ? 'cancelled'
      : data.status === 'locked'
        ? 'locked'
        : closes;

  /**
   * Like without re-reading the bet.
   *
   * `BetActions` has already moved the heart and will roll itself back if this
   * throws, so the only thing left is the write and a patch of the one field
   * that changed. Re-fetching the whole bet — options, positions, media,
   * ledger, the group's members — to move a number by one was most of why
   * liking felt heavier than it looks.
   */
  async function toggleLike(next: boolean) {
    await setBetLike(betId, userId, next);
    bet.setData((current) =>
      current
        ? {
            ...current,
            likes: next
              ? [...(current.likes ?? []), { user_id: userId }]
              : (current.likes ?? []).filter((like) => like.user_id !== userId),
          }
        : current
    );
  }

  /** Double-tap only ever adds a like; it never takes one away. */
  async function likeFromGesture() {
    if (social.liked) return;
    try {
      await toggleLike(true);
    } catch {
      // The heart animation has already played. A failed write is picked up by
      // the next refresh rather than yanked back under the finger.
    }
  }

  async function withBusy(action: () => Promise<void>) {
    setActionError(null);
    setBusy(true);
    try {
      await action();
      await bet.reload({ silent: true });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'That did not work.');
    } finally {
      setBusy(false);
    }
  }

  async function pickOption(next: string) {
    if (Platform.OS !== 'web') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    await withBusy(async () => {
      // Tapping the option you're already on withdraws you from the bet.
      if (picked === next) await leaveBet(betId);
      else await joinBetOption(betId, next);
    });
  }

  function confirmResolve(optionId: string) {
    const slice = slices.find((s) => s.id === optionId);
    const label = slice?.label ?? 'That option';
    const winners = slice?.count ?? 0;

    ask({
      title: `"${label}" won?`,
      message:
        winners === 0
          ? 'Nobody backed that side, so nothing will change hands. This cannot be undone.'
          : isForfeit(data)
            ? `Everybody else owes it: ${data.stake_text}. Nothing lands on a balance. This cannot be undone.`
            : `${winners} ${winners === 1 ? 'person splits' : 'people split'} ${formatMoney(
                data.total_pot_agorot,
                data.group?.currency
              )}. This cannot be undone.`,
      confirmLabel: 'Resolve',
      destructive: true,
      onConfirm: () =>
        void withBusy(async () => {
          await resolveBet(betId, optionId);
          if (Platform.OS !== 'web') {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
        }),
    });
  }

  function confirmCancel() {
    ask({
      title: 'Cancel this bet?',
      message: 'Nobody wins, nobody owes anything.',
      cancelLabel: 'Keep it',
      confirmLabel: 'Cancel bet',
      destructive: true,
      onConfirm: () => void withBusy(() => cancelBet(betId)),
    });
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Screen>
        {/* The comment composer lives at the bottom of a long scroll, so
            without this the keyboard covers the thing you are typing into. */}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1"
        >
        <BackHeader
          label={[data.group?.name, stake].filter(Boolean).join(' · ')}
          onBack={goBack}
        />
        <ScrollView
          contentContainerClassName="px-4"
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 16 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          refreshControl={
            <RefreshControl
              refreshing={bet.refreshing}
              onRefresh={() => {
                void bet.reload();
                void history.reload({ silent: true });
              }}
              tintColor={colors.textTertiary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <ContentWidth>
            <Animated.View entering={FadeIn.duration(motion.duration.base)}>
              {media.length > 0 && (
                // Double-tap to like, the gesture everyone already has in
                // their fingers. It belongs *here* and not on the feed card:
                // there a single tap opens the bet, and waiting to find out
                // whether a second is coming would make every navigation in
                // the app feel slow to buy one shortcut.
                <View className="mt-2">
                  <DoubleTapToLike enabled={!social.liked} onLike={() => void likeFromGesture()}>
                    <BetMediaView media={media} active radius={20} className="h-[240px] w-full" />
                  </DoubleTapToLike>
                </View>
              )}

              <Text
                accessibilityRole="header"
                className="mt-2 text-[24px] font-bold leading-[29px] tracking-[-0.48px] text-primary"
                style={media.length > 0 ? { marginTop: 16 } : undefined}
              >
                {data.title}
              </Text>
              <Text className="mt-[7px] text-sm text-secondary">
                {state ? `${posted} · ${state}` : posted}
              </Text>

              {/* A forfeit is a sentence, so it cannot sit in the header beside
                  the group's name the way a figure does. */}
              {isForfeit(data) && (
                <Text className="mt-2.5 text-callout font-semibold leading-[21px] text-primary">
                  {data.stake_text}
                </Text>
              )}
              {data.description && (
                <Text className="mt-2.5 text-subhead leading-[21px] text-secondary">
                  {data.description}
                </Text>
              )}
            </Animated.View>

            <Animated.View
              entering={FadeInDown.delay(60).duration(motion.duration.base)}
              className="mt-[18px]"
            >
              {pair ? (
                <VersusCard
                  slices={pair}
                  faces={[faceA, faceB]}
                  entries={ledger}
                  winningId={isResolved ? data.winning_option_id ?? null : null}
                />
              ) : (
                <Panel className="p-4">
                  <OddsBar
                    slices={slices}
                    winningId={isResolved ? data.winning_option_id ?? null : null}
                    compact
                    barPx={10}
                    gapPx={12}
                  />
                </Panel>
              )}
            </Animated.View>

            {actionError && (
              <View className="mt-3">
                <ErrorNotice message={actionError} />
              </View>
            )}

            {pair && canJoin && (
              <Animated.View entering={FadeInDown.delay(120).duration(motion.duration.base)}>
                <View className="mt-3 flex-row gap-2">
                  {pair.map((slice, index) => (
                    <BackButton
                      key={slice.id}
                      label={slice.label}
                      index={index}
                      // Until you have picked, the first side is the solid one,
                      // as drawn. After that the solid one is yours.
                      filled={picked ? picked === slice.id : index === 0}
                      selected={picked === slice.id}
                      disabled={busy}
                      onPress={() => void pickOption(slice.id)}
                    />
                  ))}
                </View>
                <PayoffLine
                  slices={pair}
                  picked={picked}
                  potAgorot={isForfeit(data) ? null : data.total_pot_agorot}
                  currency={data.group?.currency}
                />
              </Animated.View>
            )}

            {/* Past two there is no "either end" to put a face at, so the
                sides are squares: the tap target and its roster in one. */}
            {!pair && (
              <Animated.View
                entering={FadeInDown.delay(120).duration(motion.duration.base)}
                className="mt-3 flex-row flex-wrap gap-2.5"
              >
                {slices.map((slice, index) => (
                  <OptionCard
                    key={slice.id}
                    label={slice.label}
                    index={index}
                    count={slices.length}
                    selected={picked === slice.id}
                    pressable={canJoin}
                    disabled={busy}
                    // Joining makes that option one bigger, so preview against
                    // n+1 unless you are already on it. No preview once the bet
                    // is closed — the number would be a promise nobody can take.
                    currency={data.group?.currency}
                    // No payoff line on a forfeit: there is no pot to divide,
                    // and "+$0.00 each" is worse than saying nothing.
                    shareAgorot={
                      canJoin && !isForfeit(data)
                        ? previewShareAgorot(
                            data.total_pot_agorot,
                            picked === slice.id ? slice.count : slice.count + 1
                          )
                        : null
                    }
                    won={isResolved ? data.winning_option_id === slice.id : null}
                    people={roster.filter((person) => person.optionIndex === index)}
                    onPress={() => void pickOption(slice.id)}
                  />
                ))}
              </Animated.View>
            )}

            {/* Yours to call, said where the sides are, and asked with the
                same two labels. Blue because it is an action, and a full-width
                row with a chevron so it cannot be mistaken for a third side. */}
            {isCreator && !isResolved && !isCancelled && (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Call this bet. Pick the side that was right."
                disabled={busy}
                scaleTo={0.985}
                onPress={() => setCalling(true)}
                style={{ borderRadius: 18 }}
                className="mt-3 flex-row items-center gap-[11px] bg-accent-soft px-3.5 py-[13px]"
              >
                <View className="h-[30px] w-[30px] items-center justify-center rounded-[10px] bg-accent">
                  <CheckIcon size={16} color={colors.accentInk} />
                </View>
                <View className="flex-1">
                  <Text className="text-[14px] font-bold text-accent">Call it</Text>
                  <Text className="mt-px text-xs text-secondary">Pick the side that was right</Text>
                </View>
                <ChevronRightIcon size={16} color={colors.accent} />
              </PressableScale>
            )}

            {!canJoin && !isResolved && !isCancelled && (
              <Panel
                style={{ borderRadius: 18 }}
                className="mt-3 flex-row items-center gap-[11px] px-3.5 py-[13px]"
              >
                <LockIcon size={17} color={colors.textSecondary} />
                <Text className="flex-1 text-[14px] leading-5 text-secondary">
                  {isCreator
                    ? 'Nobody else can join. It is waiting on you.'
                    : deadlinePassed
                      ? `The deadline has passed. Waiting on ${creatorName} to call it.`
                      : `Locked, no more joining. Waiting on ${creatorName} to call it.`}
                </Text>
              </Panel>
            )}

            {isCancelled && (
              <Panel
                style={{ borderRadius: 18 }}
                className="mt-3 flex-row items-center gap-[11px] px-3.5 py-[13px]"
              >
                <AlertIcon size={17} color={colors.textSecondary} />
                <Text className="flex-1 text-[14px] leading-5 text-secondary">
                  This bet was cancelled. Nobody won and nobody owes anything.
                </Text>
              </Panel>
            )}

            {isResolved && (
              <ResolvedSummary bet={data} userId={userId} myAmountAgorot={myLedgerAmount} />
            )}

            {/* Proof sits directly under the result it is proof of, and above
                "Who's in" — the answer, then the evidence, then the roster. */}
            {isResolved && (
              <BetProof
                bet={data}
                proof={proof}
                currentUserId={userId}
                canAdd={canAddProof}
                usersById={usersById}
                onChanged={() => bet.reload({ silent: true })}
              />
            )}

            <BetForm
              people={roster}
              leads={pair ? [faceA?.id, faceB?.id] : []}
              you={
                userId
                  ? {
                      id: userId,
                      name: profile?.display_name ?? 'You',
                      avatarUrl: profile?.avatar_url ?? null,
                    }
                  : null
              }
              optionCount={slices.length}
              entries={ledger}
              open={canJoin}
            />

            {pair && faceA && faceB && (
              <MetBefore a={faceA} b={faceB} entries={ledger} currentUserId={userId} />
            )}

            <View className="mt-[22px] px-0.5">
              <BetActions
                liked={social.liked}
                likeCount={social.likeCount}
                commentCount={social.commentCount}
                onToggleLike={toggleLike}
                onPressShare={() => {
                  tap();
                  // Swallowed: a share sheet the user dismissed is not an
                  // error worth interrupting the bet for.
                  void shareBet(betId, data.title, data.group?.name).catch(() => {});
                }}
              />
            </View>

            <BetComments
              betId={betId}
              currentUserId={userId}
              currentUserName={profile?.display_name}
              currentUserAvatar={profile?.avatar_url}
              onReportComment={(comment) =>
                setReporting({
                  kind: 'comment',
                  id: comment.id,
                  authorId: comment.user_id,
                  authorName: comment.author?.display_name ?? 'this person',
                  noun: 'this comment',
                })
              }
            />

            {/* Reporting the bet itself, not a comment on it. Offered to
                everyone except its creator — who has lock, resolve and cancel
                instead, and does not need a way to report themselves. */}
            {!isCreator && (
              <PressableScale
                scaleTo={0.99}
                onPress={() =>
                  setReporting({
                    kind: 'bet',
                    id: betId,
                    authorId: data.creator_id,
                    authorName: creatorName,
                    noun: 'this bet',
                  })
                }
                accessibilityRole="button"
                accessibilityLabel="Report this bet"
                className="mt-7 flex-row items-center justify-center gap-2 py-2"
              >
                <AlertIcon size={15} color={colors.textTertiary} />
                <Text className="text-sm text-tertiary">Report this bet</Text>
              </PressableScale>
            )}

            {/* What is left of the creator's controls once calling it has
                moved up beside the sides. Locking and cancelling are rare and
                neither is the thing you came back to do, so they stay at the
                foot of the screen. */}
            {isCreator && !isResolved && !isCancelled && (
              <View className="mt-7">
                <SectionLabel>You created this bet</SectionLabel>
                <Panel className="p-4">
                  <Text className="mb-4 text-sm leading-[18px] text-secondary">
                    Bets can&apos;t be edited — only locked, called or cancelled.
                  </Text>
                  <View className="gap-3">
                    {data.status === 'open' && (
                      <Button
                        title="Lock — no more joining"
                        variant="plain"
                        disabled={busy}
                        icon={<LockIcon size={16} color={colors.accent} />}
                        onPress={() => void withBusy(() => lockBet(betId))}
                      />
                    )}
                    <Button
                      title="Cancel bet"
                      variant="destructive"
                      disabled={busy}
                      onPress={confirmCancel}
                    />
                  </View>
                </Panel>
              </View>
            )}
          </ContentWidth>
        </ScrollView>
        </KeyboardAvoidingView>

        {/* Which side was right, asked with the same two labels and the same
            two colours the options carry. Picking one here is the whole
            resolve: one tap from the row, rather than a scroll to a section
            and then a button. */}
        <Modal
          visible={calling}
          transparent
          animationType="fade"
          onRequestClose={() => setCalling(false)}
        >
          <Pressable
            className="flex-1 justify-end bg-scrim"
            onPress={() => setCalling(false)}
            accessibilityLabel="Close"
          >
            <View className="rounded-t-[30px] border-t border-hairline-strong bg-surface2 px-gutter pb-10 pt-3">
              <View className="mb-5 h-1 w-9 self-center rounded-full bg-hairline-strong" />
              <Text className="text-xl font-bold text-primary">Which side was right?</Text>
              <Text className="mt-1.5 text-subhead leading-5 text-secondary">
                Everybody is paid the moment you pick. This cannot be undone.
              </Text>
              <View className="mt-5 gap-3">
                {slices.map((slice, index) => (
                  <PressableScale
                    key={slice.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${slice.label} won`}
                    disabled={busy}
                    onPress={() => {
                      setCalling(false);
                      confirmResolve(slice.id);
                    }}
                    style={{ borderColor: optionColor(index, slices.length, scheme) }}
                    className="h-[52px] flex-row items-center justify-center gap-2 rounded-2xl border bg-surface"
                  >
                    <TrophyIcon size={16} color={optionColor(index, slices.length, scheme)} />
                    <Text
                      numberOfLines={1}
                      style={{ color: optionColor(index, slices.length, scheme) }}
                      className="text-callout font-bold"
                    >
                      {slice.label}
                    </Text>
                  </PressableScale>
                ))}
              </View>
            </View>
          </Pressable>
        </Modal>

        {/* Blocking hides the blocked person's comments at the policy level, so
            the screen has to re-read to see that happen. */}
        <ReportSheet
          target={reporting}
          onClose={() => setReporting(null)}
          onBlocked={() => void bet.reload({ silent: true })}
        />

        {dialog}
      </Screen>
    </>
  );
}

/**
 * One side of a two-sided bet, as a button.
 *
 * Solid or outlined, never tinted: there are two of them, one is always solid,
 * and once you have picked it is the one you are on. Pressing your own side
 * takes you back out, which the line underneath says.
 */
function BackButton({
  label,
  index,
  filled,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  index: number;
  filled: boolean;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const scheme = useScheme();
  const color = optionColor(index, 2, scheme);
  const ink = filled ? optionInk(scheme) : color;

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      grow
      scaleTo={0.96}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={selected ? `Withdraw from ${label}` : `Back ${label}`}
      style={{
        height: 50,
        borderRadius: 15,
        borderWidth: 2,
        borderColor: color,
        backgroundColor: filled ? color : colors.surface,
      }}
      className={`flex-row items-center justify-center gap-1.5 px-3 ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      {selected && <CheckIcon size={16} strokeWidth={2.4} color={ink} />}
      <Text numberOfLines={1} style={{ color: ink }} className="shrink text-subhead font-bold">
        {selected ? label : `Back ${label}`}
      </Text>
    </PressableScale>
  );
}

/**
 * What a side is worth, in one line under the two buttons.
 *
 * Joining makes a side one bigger, so the figure is worked out against that
 * and not against today's headcount: it is what you would actually get.
 */
function PayoffLine({
  slices,
  picked,
  potAgorot,
  currency,
}: {
  slices: readonly [OddsSlice, OddsSlice];
  picked: string | null;
  /** Null on a forfeit: there is no pot to divide. */
  potAgorot: number | null;
  currency?: string | null;
}) {
  const [a, b] = slices;
  const mine = slices.find((slice) => slice.id === picked);
  const worth = (slice: OddsSlice, joined: boolean) =>
    formatMoney(previewShareAgorot(potAgorot ?? 0, slice.count + (joined ? 0 : 1)), currency);

  const line = mine
    ? potAgorot === null
      ? 'You are in. Tap your side again to pull out.'
      : `You are in for ${worth(mine, true)}. Tap your side again to pull out.`
    : potAgorot === null
      ? null
      : `${a.label} would pay you ${worth(a, false)}, ${b.label} ${worth(b, false)}.`;
  if (!line) return null;

  return (
    <Text style={tabular} className="mt-2.5 px-2 text-center text-xs leading-4 text-secondary">
      {line}
    </Text>
  );
}

/**
 * One square per outcome, for a bet with three or more: the tap target *and*
 * the roster of who is on it.
 *
 * There used to be two rows — a row of buttons to pick a side, then a second
 * row underneath listing who had picked what. Two rows of the same N squares,
 * in the same order, in the same colours, saying different halves of one
 * thing. You picked "Yes" in the top row and then looked down to a *different*
 * "Yes" to see who else had.
 *
 * Merging them makes the square the whole object: its label, what you would
 * win, who is already on it, and pressing it puts you there. The roster is
 * what makes the choice interesting — you are not betting on an outcome so
 * much as against the people who took the other one — so it belongs on the
 * thing you press, not in a separate list below.
 *
 * The states it has to carry at once:
 * - open and joinable  → pressable, shows the payoff preview
 * - locked / past deadline → not pressable, still shows who is in
 * - resolved → winner outlined and badged, losers dimmed, nothing pressable
 */
function OptionCard({
  label,
  index,
  count,
  selected,
  pressable,
  disabled,
  shareAgorot,
  currency,
  won,
  people,
  onPress,
}: {
  label: string;
  index: number;
  count: number;
  selected: boolean;
  /** False once the bet is locked, past its deadline, resolved or cancelled. */
  pressable: boolean;
  disabled: boolean;
  /** Null while the bet is still joinable — there is no payoff to preview. */
  shareAgorot: number | null;
  /** The group's, since the pot is denominated by the group and not the bet. */
  currency?: string | null;
  /** Null while unresolved; true/false once a winner is declared. */
  won: boolean | null;
  people: { id: string; name: string; avatarUrl?: string | null }[];
  onPress: () => void;
}) {
  const colors = useColors();
  const scheme = useScheme();
  // With an arbitrary number of options there is no literal class name to
  // write, so the colour is an inline style. Tailwind cannot see an
  // interpolated class — see §4.
  const color = optionColor(index, count, scheme);
  const dimmed = won === false;

  const body = (
    <>
      <View className="flex-row items-center gap-1.5">
        <Text
          numberOfLines={1}
          style={dimmed ? undefined : { color }}
          className={`flex-1 text-base font-bold ${dimmed ? 'text-tertiary' : ''}`}
        >
          {label}
        </Text>
        {won === true && <TrophyIcon size={15} color={colors.positive} />}
      </View>

      {/* The payoff sits right under the label and in the side's own colour:
          it is the consequence of this square, not a footnote to it. Hidden
          once the bet closes, because the number would be a promise nobody
          can take. */}
      {shareAgorot !== null && (
        <Text
          style={dimmed ? undefined : { color }}
          className={`mt-[5px] text-sm ${dimmed ? 'text-tertiary' : ''}`}
        >
          {selected ? 'Tap to withdraw' : `+${formatMoney(shareAgorot, currency)} each`}
        </Text>
      )}

      <View className="flex-1" />

      {/* The roster as a stack, not a list of names. Four faces and a count
          fit on one line; four rows of name did not, and the card had to grow
          to a different height for every option. */}
      <View className="mt-3.5 flex-row items-center gap-2">
        {people.length === 0 ? (
          <Text className="text-xs text-tertiary">Nobody yet</Text>
        ) : (
          <>
            <AvatarStack people={people} size={22} max={4} />
            <Text style={tabular} className="text-xs text-secondary">
              {people.length}
            </Text>
          </>
        )}
      </View>
    </>
  );

  // Two fill the row; three or more take half and wrap.
  const sizing = { flexBasis: count === 2 ? 0 : ('47%' as const), flexGrow: 1 };

  if (!pressable) {
    return (
      <View
        style={sizing}
        className={`h-[114px] rounded-[18px] border bg-surface px-[15px] pb-[13px] pt-[15px] ${
          won === true ? 'border-positive' : 'border-card-edge'
        } ${dimmed ? 'opacity-60' : ''}`}
      >
        {body}
      </View>
    );
  }

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.955}
      accessibilityRole="button"
      accessibilityLabel={
        selected
          ? `Withdraw from ${label}. ${describeRoster(people)}`
          : `Back ${label}. ${describeRoster(people)}`
      }
      accessibilityState={{ selected, disabled }}
      // The side you are on is outlined *and* filled, in its own colour: a
      // 2pt rule alone over the same ground as the other square read as a
      // focus ring rather than as a choice already made.
      //
      // The whole box lives in this one object, radius included.
      // `PressableScale` puts `style` on the pressable and `className` on the
      // view inside it, so a border here with a radius in a class drew a
      // square rule around a rounded card.
      style={{
        ...sizing,
        height: 114,
        borderRadius: 18,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? color : colors.cardEdge,
        backgroundColor: selected
          ? optionSoftColor(index, count, scheme)
          : colors.surface,
      }}
      className={`h-full w-full px-[15px] pb-[13px] pt-[15px] ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      {body}
    </PressableScale>
  );
}

/**
 * The roster as a sentence, for the accessibility label.
 *
 * A screen reader announcing the button has to say who is on it too, or the
 * merge loses exactly the information it was meant to surface — the avatars
 * are decorative to it.
 */
function describeRoster(people: { name: string }[]): string {
  if (people.length === 0) return 'Nobody on this side yet.';
  if (people.length === 1) return `${people[0]!.name} is on this side.`;
  if (people.length <= 3) {
    const names = people.map((p) => p.name);
    const last = names.pop();
    return `${names.join(', ')} and ${last} are on this side.`;
  }
  return `${people[0]!.name} and ${people.length - 1} others are on this side.`;
}

/**
 * The payoff moment. A bet resolving is the emotional peak of the app, so it
 * gets a real entrance rather than a quiet re-render — the one place in the
 * product where a spring is allowed to overshoot.
 */
function ResolvedSummary({
  bet,
  userId,
  myAmountAgorot,
}: {
  bet: BetWithPositions;
  userId: string;
  /** The signed ledger line the resolve-bet function wrote for this user. */
  myAmountAgorot: number | null;
}) {
  const colors = useColors();
  const reduced = useReducedMotion();
  const slices = betSlices(bet);
  const side = myOptionId(bet, userId);
  const winners = slices.find((s) => s.id === bet.winning_option_id)?.count ?? 0;
  const winner = winningLabel(bet) ?? 'That option';

  if (winners === 0) {
    return (
      <Animated.View entering={FadeIn.delay(120).duration(motion.duration.slow)} className="mt-3">
        <View className="flex-row items-center gap-3 rounded-[20px] border border-card-edge bg-surface px-4 py-4">
          <AlertIcon size={18} color={colors.textSecondary} />
          <View className="flex-1">
            <Text className="text-subhead font-semibold text-primary">
              {winner} won — but nobody backed it.
            </Text>
            <Text className="mt-0.5 text-sm text-secondary">
              Nobody&apos;s balance changes on this one.
            </Text>
          </View>
        </View>
      </Animated.View>
    );
  }

  const iWon = side !== null && side === bet.winning_option_id;
  const watchedOnly = side === null;

  return (
    <Animated.View
      entering={
        reduced
          ? FadeIn.duration(motion.duration.fast)
          : ZoomIn.delay(140)
              .springify()
              .duration(motion.celebrate.duration)
              .dampingRatio(motion.celebrate.dampingRatio)
      }
      className="mt-3"
    >
      <View
        className={`items-center rounded-[20px] border px-5 py-6 ${
          watchedOnly
            ? 'border-card-edge bg-surface'
            : iWon
              ? 'border-positive bg-positive-soft'
              : 'border-negative bg-negative-soft'
        }`}
      >
        {!watchedOnly && (
          <Animated.View
            entering={
              // The badge lands after the card, and only overshoots on a win.
              // A loss gets the same layout and none of the bounce: animating
              // a defeat like a victory is the kind of thing that makes an app
              // feel like it is not paying attention.
              reduced
                ? FadeIn.duration(motion.duration.fast)
                : iWon
                  ? ZoomIn.delay(260)
                      .springify()
                      .duration(motion.celebrate.duration)
                      .dampingRatio(motion.celebrate.dampingRatio)
                  : FadeIn.delay(220).duration(motion.duration.base)
            }
            className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-surface"
          >
            <TrophyIcon size={26} color={iWon ? colors.positive : colors.negative} />
          </Animated.View>
        )}

        <Text className="text-subhead text-secondary">
          <Text className="font-semibold text-primary">{winner}</Text> took it
        </Text>

        {side !== null && myAmountAgorot !== null && (
          <>
            {/* The number is the payoff of the entire product, so it gets a
                subject and the one animation in the app that overshoots. */}
            <Text
              className={`mt-3 text-sm font-semibold ${
                iWon ? 'text-positive' : 'text-negative'
              }`}
            >
              {iWon ? 'You won' : 'You owe'}
            </Text>
            <Animated.View
              entering={
                reduced
                  ? FadeIn.duration(motion.duration.fast)
                  : iWon
                    ? ZoomIn.delay(340)
                        .springify()
                        .duration(motion.celebrate.duration)
                        .dampingRatio(motion.celebrate.dampingRatio)
                    : FadeInDown.delay(280).duration(motion.duration.base)
              }
              className="mt-0.5"
            >
              <Money agorot={myAmountAgorot} currency={bet.group?.currency} size="xl" sign />
            </Animated.View>
          </>
        )}

        <Text className="mt-3 text-center text-sm leading-[18px] text-secondary">
          {watchedOnly
            ? 'You sat this one out.'
            : 'Settle it on the group’s settle-up screen when you’re ready.'}
        </Text>
      </View>
    </Animated.View>
  );
}
