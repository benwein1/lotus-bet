import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Animated, { FadeInDown } from '@/components/animated';
import { BackHeader } from '@/components/back-header';
import { GroupChip } from '@/components/group-cover';
import { AlertIcon, ArrowRightIcon } from '@/components/icons';
import { PaymentSheet, type PendingPayment } from '@/components/payment-sheet';
import { ContentWidth, Screen } from '@/components/screen';
import { SettleSkeleton } from '@/components/skeletons';
import {
  Avatar,
  ErrorNotice,
  Panel,
  PressableScale,
  SectionLabel,
  selectionTap,
  tap,
} from '@/components/ui';
import { useAsync } from '@/hooks/use-async';
import { useGoBack } from '@/hooks/use-go-back';
import { useGroupRealtime } from '@/hooks/use-group-realtime';
import { useSettlement } from '@/hooks/use-settlement';
import { formatMoney } from '@/lib/currency';
import type { SettlementConfirmationRow, UserRow } from '@/lib/database.types';
import { formatRelativeShort } from '@/lib/format';
import { opponentIn } from '@/lib/group-summary';
import { remindToPay } from '@/lib/invites';
import { firstNameOf, shortNames } from '@/lib/names';
import {
  confirmSettlement,
  fetchGroup,
  fetchGroupBalances,
  fetchGroupSummaries,
  fetchMyGroups,
  fetchSettlementConfirmations,
  type GroupWithMembers,
} from '@/lib/queries';
import { describeSettlement, transactionKey } from '@/lib/settlement';
import { useAuth } from '@/providers/auth-provider';
import { useColors } from '@/providers/theme-provider';
import { motion, tabular } from '@/theme';

/** Payments shown under "Lately". It is a reminder of what happened, not a log. */
const LATELY = 5;

type Settlement = ReturnType<typeof useSettlement>;
type Payment = Settlement['transactions'][number];

/**
 * Settling a group up: the shortest list of payments that clears it.
 *
 * Nothing on this screen is persisted until somebody records a payment.
 * Balances and the suggested payments are recomputed from the ledger every
 * time it opens, which is cheap and cannot drift out of date.
 */
export default function SettleUpScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupId = id ?? '';
  const { session } = useAuth();
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const goBack = useGoBack({ pathname: '/group/[id]', params: { id: groupId } });
  const userId = session?.user.id ?? '';

  const group = useAsync(() => fetchGroup(groupId), [groupId]);
  const balances = useAsync(() => fetchGroupBalances(groupId), [groupId]);
  const confirmations = useAsync(() => fetchSettlementConfirmations(groupId), [groupId]);
  // What is still open elsewhere. Its own read, and never in the way: the
  // section simply is not there until it lands, or if it fails.
  const elsewhere = useAsync(async () => {
    const [groups, summaries] = await Promise.all([fetchMyGroups(), fetchGroupSummaries(userId)]);
    return groups.flatMap((other) => {
      const mine = summaries.get(other.id)?.mine ?? 0;
      return other.id !== groupId && mine !== 0 ? [{ group: other, mine }] : [];
    });
  }, [groupId, userId]);

  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPayment | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Stable `reload` references — see group/[id]/index.tsx.
  const { reload: reloadBalances } = balances;
  const { reload: reloadConfirmations } = confirmations;
  const { reload: reloadElsewhere } = elsewhere;

  const refresh = useCallback(() => {
    void reloadBalances({ silent: true });
    void reloadConfirmations({ silent: true });
  }, [reloadBalances, reloadConfirmations]);

  useGroupRealtime(groupId, refresh);

  // Settling another group from the list below pushes a second copy of this
  // screen, and the first one is still mounted underneath it.
  useFocusEffect(
    useCallback(() => {
      refresh();
      void reloadElsewhere({ silent: true });
    }, [refresh, reloadElsewhere])
  );

  // `group_balances` already nets confirmed payments in, so nothing extra is
  // layered on here — the third argument is for optimistic rows only.
  // Every figure on this screen is in the group's own minor units.
  const currency = group.data?.currency;
  const settlement = useSettlement(balances.data, group.data?.members ?? null, [], userId);
  const openPeople = settlement.balances.filter((line) => line.amountAgorot !== 0).length;
  const headline = describeSettlement(openPeople, settlement.transactions.length);
  const groupName = group.data ? nameOfGroup(group.data, userId) : '';

  const usersById = new Map(
    (group.data?.members ?? []).map((member) => [member.user_id, member.user])
  );
  const names = shortNames(
    [...usersById].map(([memberId, user]) => ({ id: memberId, name: user.display_name }))
  );

  /**
   * `amountAgorot` is whatever the sheet came back with, which may be less
   * than the suggestion. A part payment simply writes a smaller row; the
   * remainder stays outstanding and `group_balances` recomputes around it.
   */
  async function markPaid(amountAgorot: number) {
    if (!pending) return;
    const key = transactionKey(pending);
    setActionError(null);
    setPendingKey(key);
    try {
      await confirmSettlement({
        groupId,
        fromUserId: pending.fromUserId,
        toUserId: pending.toUserId,
        amountAgorot,
        confirmedBy: userId,
      });
      if (Platform.OS !== 'web') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setPending(null);
      refresh();
    } catch (err) {
      setPending(null);
      setActionError(err instanceof Error ? err.message : 'Could not record that payment.');
    } finally {
      setPendingKey(null);
    }
  }

  const loading = balances.loading || group.loading;
  const lately = (confirmations.data ?? []).slice(0, LATELY);
  const others = elsewhere.data ?? [];

  return (
    <Screen>
      <BackHeader label={groupName} onBack={goBack} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 16 }}
        contentContainerClassName="px-4"
        refreshControl={
          <RefreshControl
            refreshing={balances.refreshing}
            onRefresh={() => {
              void balances.reload();
              void reloadConfirmations({ silent: true });
              void reloadElsewhere({ silent: true });
            }}
            tintColor={colors.textTertiary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <ContentWidth>
          {loading ? (
            <SettleSkeleton />
          ) : (
            <Animated.View entering={FadeInDown.duration(motion.duration.base)}>
              {/* A failed read must not be reported as a settled group: "you
                  are square" is the one wrong answer this screen can give. */}
              {balances.error ? (
                <View className="mt-2">
                  <ErrorNotice message={balances.error} />
                </View>
              ) : (
                <>
                  <Text
                    accessibilityRole="header"
                    className="mt-2.5 text-[26px] font-bold leading-[31px] tracking-[-0.52px] text-primary"
                  >
                    {headline.title}
                  </Text>
                  <Text className="mt-2 text-[14px] leading-5 text-secondary">{headline.body}</Text>

                  {actionError && (
                    <View className="mt-3">
                      <ErrorNotice message={actionError} />
                    </View>
                  )}

                  {settlement.transactions.length > 0 && (
                    <Panel className="mt-[18px]">
                      {settlement.transactions.map((payment, i) => (
                        <PaymentRow
                          key={transactionKey(payment)}
                          payment={payment}
                          names={names}
                          currency={currency}
                          userId={userId}
                          first={i === 0}
                          busy={pendingKey !== null}
                          onRecord={setPending}
                          onRemind={(firstName, amount) =>
                            remindToPay({ groupId, groupName, firstName, amount })
                          }
                        />
                      ))}
                    </Panel>
                  )}
                </>
              )}

              {lately.length > 0 && (
                <>
                  <SectionLabel className="mt-6">Lately</SectionLabel>
                  <Panel>
                    {lately.map((row, i) => (
                      <LatelyRow
                        key={row.id}
                        row={row}
                        usersById={usersById}
                        names={names}
                        currency={currency}
                        userId={userId}
                        first={i === 0}
                      />
                    ))}
                  </Panel>
                </>
              )}

              {others.length > 0 && (
                <>
                  <SectionLabel className="mt-6">Open in your other groups</SectionLabel>
                  <Panel>
                    {others.map(({ group: other, mine }, i) => {
                      const opponent = opponentIn(other, userId);
                      return (
                        <PressableScale
                          key={other.id}
                          scaleTo={0.99}
                          accessibilityRole="button"
                          accessibilityLabel={`${nameOfGroup(other, userId)}, ${
                            mine > 0 ? 'you are owed' : 'you owe'
                          } ${formatMoney(Math.abs(mine), other.currency)}`}
                          onPress={() => {
                            selectionTap();
                            router.push({
                              pathname: '/group/[id]/settle',
                              params: { id: other.id },
                            });
                          }}
                          className={`flex-row items-center gap-[11px] px-3.5 py-[11px] ${
                            i === 0 ? '' : 'border-t border-divider'
                          }`}
                        >
                          {opponent ? (
                            <Avatar
                              id={opponent.id}
                              name={opponent.display_name}
                              uri={opponent.avatar_url}
                              size={30}
                            />
                          ) : (
                            <GroupChip
                              id={other.id}
                              avatarUrl={other.avatar_url}
                              size={30}
                              radius={10}
                            />
                          )}
                          <Text
                            numberOfLines={1}
                            className="min-w-0 flex-1 text-sm font-semibold text-primary"
                          >
                            {nameOfGroup(other, userId)}
                          </Text>
                          <Text
                            style={tabular}
                            className={`text-sm font-bold ${
                              mine > 0 ? 'text-positive' : 'text-negative'
                            }`}
                          >
                            {formatMoney(mine, other.currency, { sign: true })}
                          </Text>
                        </PressableScale>
                      );
                    })}
                  </Panel>
                </>
              )}

              {/* Only while something is open. Once the group is square this is
                  a column of people all reading "square", under a headline that
                  has just said so. */}
              {!balances.error && openPeople > 0 && (
                <>
                  <SectionLabel className="mt-6">Everyone&rsquo;s balance</SectionLabel>
                  <Panel>
                    {settlement.balances.map((line, i) => (
                      <BalanceRow
                        key={line.userId}
                        name={line.user?.display_name ?? 'Someone'}
                        isMe={line.userId === userId}
                        id={line.userId}
                        avatarUrl={line.user?.avatar_url ?? null}
                        amountAgorot={line.amountAgorot}
                        currency={currency}
                        first={i === 0}
                      />
                    ))}
                  </Panel>
                </>
              )}

              <View
                style={{ borderRadius: 18 }}
                className="mt-6 flex-row gap-[11px] bg-sunken p-3.5"
              >
                <AlertIcon size={20} color={colors.textSecondary} />
                <Text className="flex-1 text-xs leading-[18px] text-secondary">
                  Pay each other however you normally do, then mark it here so the books agree.
                </Text>
              </View>
            </Animated.View>
          )}
        </ContentWidth>
      </ScrollView>
      <PaymentSheet
        payment={pending}
        currency={currency}
        saving={pendingKey !== null}
        onCancel={() => setPending(null)}
        onConfirm={(amountAgorot) => void markPaid(amountAgorot)}
      />
    </Screen>
  );
}

/** A duel is named after the other person; its stored name is "You v Them". */
function nameOfGroup(group: GroupWithMembers, viewerId: string): string {
  const opponent = opponentIn(group, viewerId);
  return opponent ? `You and ${firstNameOf(opponent.display_name)}` : group.name;
}

/**
 * One suggested payment, and the one thing you can do about it.
 *
 * Yours to pay: mark it paid. Yours to receive: remind them, or record it
 * yourself if it already reached you, because the person who owes is the one
 * least likely to come back and tick a box. Neither: nothing, said plainly.
 */
function PaymentRow({
  payment,
  names,
  currency,
  userId,
  first,
  busy,
  onRecord,
  onRemind,
}: {
  payment: Payment;
  /** Short names: a whole one leaves no room for "pays you". */
  names: ReadonlyMap<string, string>;
  currency?: string | null;
  userId: string;
  first: boolean;
  busy: boolean;
  onRecord: (payment: PendingPayment) => void;
  onRemind: (firstName: string, amount: string) => Promise<{ copied?: boolean }>;
}) {
  const colors = useColors();
  const [copied, setCopied] = useState(false);

  const fromName = payment.fromUser?.display_name ?? 'Someone';
  const toName = payment.toUser?.display_name ?? 'Someone';
  const from = names.get(payment.fromUserId) ?? fromName;
  const to = names.get(payment.toUserId) ?? toName;
  const iPay = payment.fromUserId === userId;
  const paysMe = payment.toUserId === userId;
  const amount = formatMoney(payment.amountAgorot, currency);

  const record = () => {
    tap();
    onRecord({
      fromUserId: payment.fromUserId,
      toUserId: payment.toUserId,
      amountAgorot: payment.amountAgorot,
      fromName,
      toName,
      iPay,
    });
  };

  return (
    <View
      className={`flex-row items-center gap-[11px] p-3.5 ${first ? '' : 'border-t border-divider'}`}
    >
      <Avatar
        id={payment.fromUserId}
        name={fromName}
        uri={payment.fromUser?.avatar_url}
        size={40}
      />
      <ArrowRightIcon size={20} strokeWidth={2} color={colors.textSecondary} />
      <Avatar id={payment.toUserId} name={toName} uri={payment.toUser?.avatar_url} size={40} />

      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[14px] font-semibold text-primary">
          {iPay ? `You pay ${to}` : `${from} pays ${paysMe ? 'you' : to}`}
        </Text>
        <Text
          numberOfLines={1}
          style={tabular}
          className={`text-[18px] font-bold leading-[23px] ${
            iPay ? 'text-negative' : paysMe ? 'text-positive' : 'text-primary'
          }`}
        >
          {amount}
        </Text>
      </View>

      {iPay ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Mark ${amount} to ${toName} as paid`}
          disabled={busy}
          onPress={record}
          style={{ height: 44, borderRadius: 13 }}
          className="items-center justify-center bg-accent px-3.5"
        >
          <Text className="text-sm font-bold text-accent-ink">Mark paid</Text>
        </PressableScale>
      ) : paysMe ? (
        <View className="items-center">
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Remind ${fromName} about ${amount}`}
            onPress={() => {
              tap();
              void onRemind(firstNameOf(fromName), amount)
                .then((result) => setCopied(Boolean(result.copied)))
                // Dismissing a share sheet is a choice, not a failure.
                .catch(() => {});
            }}
            style={{ height: 44, borderRadius: 13 }}
            className="items-center justify-center bg-accent-soft px-3.5"
          >
            <Text className="text-sm font-bold text-accent">{copied ? 'Copied' : 'Remind'}</Text>
          </PressableScale>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Record that ${fromName} paid you`}
            disabled={busy}
            onPress={record}
            hitSlop={8}
            className="px-1 pt-[7px]"
          >
            <Text className="text-xs font-semibold text-secondary">Got paid</Text>
          </PressableScale>
        </View>
      ) : (
        <Text className="text-xs text-secondary">Not yours</Text>
      )}
    </View>
  );
}

/** "Dan paid you $13". Who, whom and how much is all a payment records. */
function LatelyRow({
  row,
  usersById,
  names,
  currency,
  userId,
  first,
}: {
  row: SettlementConfirmationRow;
  usersById: ReadonlyMap<string, UserRow>;
  names: ReadonlyMap<string, string>;
  currency?: string | null;
  userId: string;
  first: boolean;
}) {
  const from = usersById.get(row.from_user_id);
  const payer = row.from_user_id === userId ? 'You' : (names.get(row.from_user_id) ?? 'Someone');
  const payee = row.to_user_id === userId ? 'you' : (names.get(row.to_user_id) ?? 'someone');

  return (
    <View
      className={`flex-row items-center gap-[11px] px-3.5 py-3 ${
        first ? '' : 'border-t border-divider'
      }`}
    >
      <Avatar
        id={row.from_user_id}
        name={from?.display_name ?? '?'}
        uri={from?.avatar_url}
        size={34}
      />
      <Text numberOfLines={1} className="min-w-0 flex-1 text-sm text-secondary">
        <Text className="font-semibold text-primary">{payer}</Text> paid {payee}{' '}
        {formatMoney(row.amount_agorot, currency)}
      </Text>
      <Text className="text-2xs text-secondary">{formatRelativeShort(row.created_at)}</Text>
    </View>
  );
}

function BalanceRow({
  id,
  name,
  isMe,
  avatarUrl,
  amountAgorot,
  currency,
  first,
}: {
  id: string;
  name: string;
  isMe: boolean;
  avatarUrl: string | null;
  amountAgorot: number;
  currency?: string | null;
  first: boolean;
}) {
  return (
    <View
      className={`flex-row items-center gap-[11px] px-3.5 py-[11px] ${
        first ? '' : 'border-t border-divider'
      }`}
    >
      <Avatar id={id} name={name} uri={avatarUrl} size={30} />
      <Text numberOfLines={1} className="min-w-0 flex-1 text-sm font-semibold text-primary">
        {isMe ? 'You' : name}
      </Text>
      <Text
        style={tabular}
        className={`text-sm font-bold ${
          amountAgorot > 0
            ? 'text-positive'
            : amountAgorot < 0
              ? 'text-negative'
              : 'text-secondary'
        }`}
      >
        {amountAgorot === 0 ? 'square' : formatMoney(amountAgorot, currency, { sign: true })}
      </Text>
    </View>
  );
}
