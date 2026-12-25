/**
 * Balances, and the payments people tick off against them.
 *
 * Part of `lib/queries` — see `./index.ts` for why the client’s Supabase
 * access is one place, and `./core.ts` for the shared helpers.
 */
import type {
  GroupBalanceRow,
  SettlementConfirmationRow,
} from '../database.types';
import {
  summariseGroups,
  type GroupBetLine,
  type GroupPaymentLine,
  type GroupSummary,
} from '../group-summary';
import { supabase } from '../supabase';

// --- Settlement ------------------------------------------------------------

export async function fetchGroupBalances(groupId: string): Promise<GroupBalanceRow[]> {
  const { data, error } = await supabase.rpc('group_balances', { p_group_id: groupId });
  if (error) throw new Error(error.message);
  return (data ?? []) as GroupBalanceRow[];
}

/**
 * Every group you are in, summed up in three flat reads.
 *
 * The balances have to land; the other two are colour. A failed count of live
 * bets or a failed read of recent payments leaves a tile saying less, which is
 * better than a Groups tab that says nothing.
 */
export async function fetchGroupSummaries(userId: string): Promise<Map<string, GroupSummary>> {
  const [balances, bets, payments] = await Promise.all([
    supabase.rpc('my_group_balances'),
    supabase
      .from('bets')
      .select('group_id, status, close_at, created_at')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('settlement_confirmations')
      .select('group_id, created_at')
      .order('created_at', { ascending: false })
      .limit(300),
  ]);

  if (balances.error) throw new Error(balances.error.message);

  const lines = (
    (balances.data ?? []) as { group_id: string; user_id: string; amount_agorot: number }[]
  ).map((row) => ({
    groupId: row.group_id,
    userId: row.user_id,
    // `bigint` arrives as a string often enough that every read site coerces.
    amountAgorot: Number(row.amount_agorot),
  }));

  return summariseGroups(
    lines,
    (bets.data ?? []) as GroupBetLine[],
    (payments.data ?? []) as GroupPaymentLine[],
    userId
  );
}

/** Payments recorded in one group, newest first. */
export async function fetchSettlementConfirmations(
  groupId: string
): Promise<SettlementConfirmationRow[]> {
  const { data, error } = await supabase
    .from('settlement_confirmations')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as SettlementConfirmationRow[];
}

export async function confirmSettlement(input: {
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amountAgorot: number;
  confirmedBy: string;
}): Promise<void> {

  const { error } = await supabase.from('settlement_confirmations').insert({
    group_id: input.groupId,
    from_user_id: input.fromUserId,
    to_user_id: input.toUserId,
    amount_agorot: input.amountAgorot,
    confirmed_by: input.confirmedBy,
  });

  if (error) throw new Error(error.message);
}

export async function undoSettlement(confirmationId: string): Promise<void> {
  const { error } = await supabase
    .from('settlement_confirmations')
    .delete()
    .eq('id', confirmationId);

  if (error) throw new Error(error.message);
}

