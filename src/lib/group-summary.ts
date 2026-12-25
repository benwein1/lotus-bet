/**
 * What the Groups tab says about each group: how many bets are running, where
 * you stand, and whether the books are clear.
 *
 * One pass over three flat reads rather than a request per tile. The tab used
 * to call `group_balances` once per group, so ten groups was ten round trips
 * to print ten numbers; `my_group_balances` returns every group you are in at
 * once, and "is it live" and "when was it last settled" are both small reads
 * of their own.
 *
 * Pure, with `now` as a parameter, for the reason `attention.ts` is.
 */
import { feedBand, type OrderableBet } from './feed-order';

/** One member's balance in one group, as `my_group_balances()` returns it. */
export interface GroupBalanceLine {
  groupId: string;
  userId: string;
  amountAgorot: number;
}

/** The fields needed to count what is running. */
export interface GroupBetLine extends OrderableBet {
  group_id: string;
}

export interface GroupPaymentLine {
  group_id: string;
  created_at: string;
}

export interface GroupSummary {
  /** The viewer's balance, in the group's own minor units. */
  mine: number;
  /** Bets somebody could still join. */
  live: number;
  /** Nobody in the group owes anybody anything. */
  square: boolean;
  /** When the last payment was recorded. Null if nobody has ever paid. */
  lastPaidAt: string | null;
}

export const EMPTY_SUMMARY: GroupSummary = {
  mine: 0,
  live: 0,
  square: true,
  lastPaidAt: null,
};

export function summariseGroups(
  balances: readonly GroupBalanceLine[],
  bets: readonly GroupBetLine[],
  payments: readonly GroupPaymentLine[],
  userId: string,
  now: number = Date.now()
): Map<string, GroupSummary> {
  const out = new Map<string, GroupSummary>();
  const of = (groupId: string): GroupSummary => {
    const existing = out.get(groupId);
    if (existing) return existing;
    const fresh = { ...EMPTY_SUMMARY };
    out.set(groupId, fresh);
    return fresh;
  };

  for (const line of balances) {
    const group = of(line.groupId);
    if (line.amountAgorot !== 0) group.square = false;
    if (line.userId === userId) group.mine = line.amountAgorot;
  }

  for (const bet of bets) {
    // `feedBand` rather than `status === 'open'`: a bet past its deadline is
    // still open in the table and is not live to anybody looking at it.
    if (feedBand(bet, now) === 0) of(bet.group_id).live += 1;
  }

  for (const payment of payments) {
    const group = of(payment.group_id);
    if (!group.lastPaidAt || payment.created_at > group.lastPaidAt) {
      group.lastPaidAt = payment.created_at;
    }
  }

  return out;
}

/** The other person in a duel, or null for a group. */
export function opponentIn<U>(
  group: { kind?: string | null; members: readonly { user_id: string; user: U }[] },
  viewerId: string
): U | null {
  if (group.kind !== 'duel') return null;
  return group.members.find((member) => member.user_id !== viewerId)?.user ?? null;
}

/**
 * The line under a group's name.
 *
 * "settled" is only claimed for a group that has actually had something to
 * settle. A group made this morning is square too, and telling its one member
 * that it is settled is an answer to a question nobody has asked.
 */
export function describeGroup(people: number, summary: GroupSummary): string {
  const who = people === 1 ? 'Just you so far' : `${people} people`;
  if (summary.live > 0) return `${who} · ${summary.live} live`;
  if (summary.square && summary.lastPaidAt) return `${who} · settled`;
  return who;
}

export interface ClearedGroup {
  groupId: string;
  at: string;
}

/**
 * Groups whose books came back to zero this calendar month, newest first.
 *
 * "Cleared on the 3rd" is the date of the last payment in a group that is now
 * square — which is the payment that made it square, because anything recorded
 * after it would have moved a balance off zero again. A bet called since then
 * would too, so a group with money outstanding is never on this list.
 */
export function clearedThisMonth(
  summaries: ReadonlyMap<string, GroupSummary>,
  now: number = Date.now()
): ClearedGroup[] {
  const today = new Date(now);
  const out: ClearedGroup[] = [];

  for (const [groupId, summary] of summaries) {
    if (!summary.square || !summary.lastPaidAt) continue;
    const at = new Date(summary.lastPaidAt);
    if (Number.isNaN(at.getTime())) continue;
    if (at.getFullYear() !== today.getFullYear() || at.getMonth() !== today.getMonth()) continue;
    out.push({ groupId, at: summary.lastPaidAt });
  }

  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
