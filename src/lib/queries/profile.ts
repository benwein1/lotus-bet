/**
 * Everything the Profile tab reads: balances, history, authorship, totals.
 *
 * Part of `lib/queries` — see `./index.ts` for why the client’s Supabase
 * access is one place, and `./core.ts` for the shared helpers.
 */
import type {
  BetLedgerEntryRow,
  BetRow,
  BetWithPositions,
  GroupRow,
  MyStatsRow,
  PersonBalance,
} from '../database.types';
import { asCurrency, type Currency } from '../currency';
import { isMissingFunction } from '../postgrest';
import { personBalances, type BalanceLine } from '../settlement';
import { supabase } from '../supabase';
import { blockedIds } from './account';
import { withGroupColumnFallback } from './core';
import { fetchAllMyGroups } from './groups';
import { BET_SELECT, attachSignedMedia } from './bets';

// --- Profile ---------------------------------------------------------------

/**
 * Every person you owe, or who owes you, netted across all of your groups.
 *
 * One round trip for the balances (`my_group_balances`), one for the names.
 * The netting itself is `personBalances`, which runs the same `simplifyDebts`
 * the settle-up screen runs — so a figure here and a figure there can never
 * disagree, which they would within a week if this were reimplemented in SQL.
 */
export async function fetchMyPersonBalances(userId: string): Promise<PersonBalance[]> {

  const { data, error } = await supabase.rpc('my_group_balances');
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as { group_id: string; user_id: string; amount_agorot: number }[];
  if (rows.length === 0) return [];

  // All of them, duels included: the Groups tab hides duels, but what you owe
  // somebody one-on-one is exactly what this ledger is for.
  const groups = await fetchAllMyGroups();
  const nameByGroup = new Map(
    groups.map((g) => [
      g.id,
      // A duel's stored name is "You v Them", which would read as a stutter
      // beside the row's own heading — which is already their name.
      g.kind === 'duel' ? 'Just the two of you' : g.name,
    ])
  );

  const currencyByGroup = new Map(groups.map((g) => [g.id, g.currency ?? null]));

  const byGroup = new Map<string, BalanceLine[]>();
  for (const row of rows) {
    const lines = byGroup.get(row.group_id) ?? [];
    // `bigint` comes back from PostgREST as a string often enough that every
    // read site coerces it. Keep doing that.
    lines.push({ userId: row.user_id, amountAgorot: Number(row.amount_agorot) });
    byGroup.set(row.group_id, lines);
  }

  const totals = personBalances(
    [...byGroup.entries()].map(([groupId, balances]) => ({
      groupId,
      groupName: nameByGroup.get(groupId) ?? 'A group',
      // Without this every group nets as the default and a dollar group's
      // figure is added to a shekel one. `personBalances` keys on it.
      currency: currencyByGroup.get(groupId) ?? null,
      balances,
    })),
    userId
  );
  if (totals.length === 0) return [];

  const { data: people, error: peopleError } = await supabase
    .from('users')
    .select('id, display_name, avatar_url')
    .in('id', totals.map((t) => t.userId));

  if (peopleError) throw new Error(peopleError.message);
  const byId = new Map((people ?? []).map((p) => [p.id, p]));

  return totals.map((total) => ({
    user: byId.get(total.userId) ?? {
      id: total.userId,
      display_name: 'Someone',
      avatar_url: null,
    },
    amountAgorot: total.amountAgorot,
    currency: total.currency,
    groupNames: total.groupNames,
  }));
}

export interface HistoryEntry {
  id: string;
  amount_agorot: number;
  created_at: string;
  bet: Pick<BetRow, 'id' | 'title' | 'winning_option' | 'option_a_label' | 'option_b_label' | 'resolved_at'>;
  group: Pick<GroupRow, 'id' | 'name' | 'emoji' | 'avatar_url' | 'currency'>;
}

export async function fetchMyHistory(userId: string): Promise<HistoryEntry[]> {
  const data = await withGroupColumnFallback((extras) =>
    supabase
      .from('bet_ledger_entries')
      .select(
        'id, amount_agorot, created_at, bet:bets(id, title, winning_option, option_a_label, option_b_label, resolved_at), ' +
          `group:groups(id, name, emoji${extras.currency ? ', currency' : ''}${
            extras.avatar ? ', avatar_url' : ''
          })`
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100)
  );

  return (data ?? []) as unknown as HistoryEntry[];
}

/**
 * When you did something: posted a bet, or took a side on one.
 *
 * Only the timestamps, because the day streak is all that reads them. Capped
 * at the latest few hundred of each, which is months of daily use.
 */
export async function fetchMyActivityTimes(userId: string): Promise<string[]> {
  const [positions, bets] = await Promise.all([
    supabase
      .from('bet_positions')
      .select('joined_at')
      .eq('user_id', userId)
      .order('joined_at', { ascending: false })
      .limit(500),
    supabase
      .from('bets')
      .select('created_at')
      .eq('creator_id', userId)
      .order('created_at', { ascending: false })
      .limit(500),
  ]);

  if (positions.error) throw new Error(positions.error.message);
  if (bets.error) throw new Error(bets.error.message);
  return [
    ...(positions.data ?? []).map((row) => row.joined_at as string),
    ...(bets.data ?? []).map((row) => row.created_at as string),
  ];
}

/** A bet with only what `attentionFor` reads. */
export interface UnsettledBet {
  id: string;
  creator_id: string;
  status: BetRow['status'];
  close_at: string | null;
  created_at: string;
  positions: { user_id: string }[];
}

/**
 * Every bet that is not over yet, light.
 *
 * The feed's own read signs a hundred photos and embeds every option, and
 * Profile wants two sentences out of it. The block list is applied for the
 * same reason the feed applies it: a count that includes a bet you cannot see
 * in the feed sends you looking for something that is not there.
 */
export async function fetchUnsettledBets(): Promise<UnsettledBet[]> {
  const [bets, blocked] = await Promise.all([
    supabase
      .from('bets')
      .select('id, creator_id, status, close_at, created_at, positions:bet_positions(user_id)')
      .in('status', ['open', 'locked'])
      .order('created_at', { ascending: false })
      .limit(100),
    blockedIds(),
  ]);

  if (bets.error) throw new Error(bets.error.message);
  return ((bets.data ?? []) as unknown as UnsettledBet[]).filter(
    (bet) => !blocked.has(bet.creator_id)
  );
}

/** How many of your own bets the Profile grid asks for at a time. */
export const MY_BETS_PAGE = 30;

/**
 * The bets you started, newest first.
 *
 * Authorship, not participation — `fetchMyHistory` already answers "what have
 * I been in", and this answers "what have I put up", which is the question a
 * profile grid is really asking. A bet you created but never took a side on
 * still belongs to you and still appears.
 *
 * No group filter: your bets span every group you are in, duels included, and
 * RLS decides what comes back the same way it does everywhere else.
 */
export async function fetchMyBets(
  userId: string,
  limit = MY_BETS_PAGE
): Promise<BetWithPositions[]> {

  const { data, error } = await supabase
    .from('bets')
    .select(BET_SELECT)
    .eq('creator_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return attachSignedMedia((data ?? []) as unknown as BetWithPositions[]);
}

/**
 * The bets you took a side on, newest first — the Profile's "Joined" tab.
 *
 * Two round trips rather than one embed, deliberately. `BET_SELECT` already
 * embeds `bet_positions`, so filtering on a second embed of the same table
 * would need an alias PostgREST resolves differently depending on which
 * foreign key it picks, and getting that wrong returns an empty list rather
 * than an error. Asking for the ids first is longer on the wire and impossible
 * to misread. It is also behind a tab rather than on first paint, which is
 * where the embed rule is actually paying for itself.
 */
export async function fetchBetsIJoined(
  userId: string,
  limit = MY_BETS_PAGE
): Promise<BetWithPositions[]> {

  const positions = await supabase
    .from('bet_positions')
    .select('bet_id')
    .eq('user_id', userId)
    // `joined_at`, not `created_at` — see `BET_SELECT`. Naming a column that
    // does not exist does not drop the ordering, it rejects the request, so
    // the Joined tab came back empty rather than unsorted.
    .order('joined_at', { ascending: false })
    .limit(limit);

  if (positions.error) throw new Error(positions.error.message);
  const ids = Array.from(new Set((positions.data ?? []).map((row) => row.bet_id)));
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from('bets')
    .select(BET_SELECT)
    .in('id', ids)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return attachSignedMedia((data ?? []) as unknown as BetWithPositions[]);
}

export async function fetchMyStats(): Promise<MyStatsRow | null> {
  const { data, error } = await supabase.rpc('my_stats');
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as MyStatsRow[];
  return rows[0] ?? null;
}

/** Won and lost, per currency. Normally one row. */
export interface CurrencyTotal {
  currency: Currency;
  wonAgorot: number;
  lostAgorot: number;
  /** Won minus lost, in the same minor units. */
  netAgorot: number;
}

/**
 * Lifetime money, split by what it is denominated in.
 *
 * `my_stats`'s own `total_won_agorot` / `total_lost_agorot` sum across every
 * group regardless of currency, which stopped being a true number the moment a
 * group could be created in dollars. Its *counts* are still read from there,
 * because a bet won is a bet won in any currency — see the head of
 * `…_stats_by_currency.sql`.
 *
 * A project that has not applied that migration has no such function, and this
 * returns an empty list rather than throwing: the profile falls back to
 * `my_stats`, which is exactly right for the all-ILS account such a project
 * necessarily has.
 */
export async function fetchMyTotalsByCurrency(): Promise<CurrencyTotal[]> {

  const { data, error } = await supabase.rpc('my_totals_by_currency');
  if (error) {
    if (isMissingFunction(error)) return [];
    throw new Error(error.message);
  }

  const rows = (data ?? []) as {
    currency: string;
    total_won_agorot: number;
    total_lost_agorot: number;
  }[];

  // `bigint` arrives as a string from PostgREST often enough that every read
  // site coerces it. Keep doing that.
  return rows.map((row) => {
    const won = Number(row.total_won_agorot);
    const lost = Number(row.total_lost_agorot);
    return { currency: asCurrency(row.currency), wonAgorot: won, lostAgorot: lost, netAgorot: won - lost };
  });
}

/**
 * Every signed result in one group, newest first.
 *
 * What `lib/form.ts` turns into records: a positive row is a win, a negative
 * one a loss, so a group's whole history of who has been beating whom is this
 * one read. There is no `wins` column and there must not be one — it would be
 * a second copy of a number the ledger already answers, and the two would
 * disagree the first time a bet resolved by a path that forgot to bump it.
 *
 * Capped, because a record is about recent form and a tile of five dots cannot
 * show more. The cap is generous enough that a year of a busy group still fits.
 *
 * As private as the bets it comes from: `bet_ledger_entries` is readable only
 * within your own groups, so this cannot report on a group you are not in.
 */
export async function fetchGroupLedger(groupId: string): Promise<BetLedgerEntryRow[]> {
  const { data, error } = await supabase
    .from('bet_ledger_entries')
    .select('id, bet_id, group_id, user_id, amount_agorot, created_at')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .limit(1000);

  if (error) throw new Error(error.message);
  return (data ?? []) as BetLedgerEntryRow[];
}

/** The signed results the resolve-bet function wrote for one bet. */
export async function fetchBetLedger(betId: string): Promise<BetLedgerEntryRow[]> {
  const { data, error } = await supabase
    .from('bet_ledger_entries')
    .select('*')
    .eq('bet_id', betId);

  if (error) throw new Error(error.message);
  return (data ?? []) as BetLedgerEntryRow[];
}

