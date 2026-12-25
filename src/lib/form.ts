/**
 * How somebody has been going.
 *
 * ---------------------------------------------------------------------------
 * Why this is derived and not stored
 * ---------------------------------------------------------------------------
 * A "record" is just the ledger read a different way. `bet_ledger_entries`
 * already holds one signed row per participant per resolved bet, scoped to a
 * group — a positive row is a win, a negative row is a loss. Storing a
 * `wins`/`losses` column beside that would be a second copy of a number the
 * ledger already answers, and the two would disagree the first time a bet was
 * resolved by a path that forgot to increment it.
 *
 * So there is no migration here and no new RPC. The bet screen reads the
 * group's ledger once and this module turns it into form. That also means form
 * is exactly as private as the ledger it comes from: you can only see the
 * record of people whose bets you can already see.
 *
 * ---------------------------------------------------------------------------
 * What counts
 * ---------------------------------------------------------------------------
 * A bet that resolved with nobody on the winning side writes **no ledger rows
 * at all** (CLAUDE.md §5), so it never appears here — which is right: nothing
 * moved, so nobody won or lost it. A zero-amount row is likewise neither, and
 * is skipped rather than counted as a loss.
 *
 * Everything is pure and takes its rows as an argument, so the whole module is
 * testable without a database — the same arrangement `payout.ts`,
 * `settlement.ts` and `attention.ts` use.
 */

import { numberWord } from '@/lib/format';

/** The shape this reads off a `bet_ledger_entries` row. Nothing else is used. */
export interface LedgerEntryLike {
  bet_id: string;
  user_id: string;
  amount_agorot: number;
  created_at: string;
}

export type Result = 'win' | 'loss';

export interface Form {
  wins: number;
  losses: number;
  /** The most recent results, newest first, capped at `limit`. */
  recent: Result[];
  /** How many in a row the current run is. Zero when there is no history. */
  streak: number;
  /** Which way the run goes, or null when there is no history. */
  streakKind: Result | null;
}

/** How many results a form strip shows. Five is what a league table uses. */
export const FORM_LENGTH = 5;

const EMPTY: Form = { wins: 0, losses: 0, recent: [], streak: 0, streakKind: null };

/** An empty record, for somebody who has not settled a bet in this group yet. */
export function emptyForm(): Form {
  return { ...EMPTY, recent: [] };
}

function resultOf(amountAgorot: number): Result | null {
  if (amountAgorot > 0) return 'win';
  if (amountAgorot < 0) return 'loss';
  return null;
}

/**
 * Every person's record, from one pass over the group's ledger.
 *
 * Built as a map rather than called per person because the bet screen draws a
 * roster: doing it once for everybody is one sort and one walk, where
 * `formFor` in a loop would re-sort the whole ledger for each row.
 *
 * Newest first, by `created_at`. Ties fall back to the bet id so the order is
 * total — two bets resolved in the same transaction would otherwise come out
 * in whatever order Postgres happened to return them, and a form strip that
 * reshuffles between two reads of the same data reads as broken.
 */
export function formByUser(
  entries: readonly LedgerEntryLike[],
  limit: number = FORM_LENGTH
): Map<string, Form> {
  const sorted = [...entries].sort((a, b) => {
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
    return a.bet_id < b.bet_id ? 1 : -1;
  });

  const forms = new Map<string, Form>();
  // Whose run is still unbroken as the walk moves back in time. Tracked
  // separately from `recent`, which is capped at `limit` — a seven-win run
  // should read as seven even though the strip only draws five.
  const runOpen = new Set<string>();

  for (const entry of sorted) {
    const result = resultOf(entry.amount_agorot);
    if (!result) continue;

    let form = forms.get(entry.user_id);
    if (!form) {
      form = emptyForm();
      forms.set(entry.user_id, form);
      // The newest result a person has is the direction of their run, by
      // definition: the walk is newest-first, so this is the first one seen.
      form.streakKind = result;
      runOpen.add(entry.user_id);
    }

    if (result === 'win') form.wins += 1;
    else form.losses += 1;

    if (form.recent.length < limit) form.recent.push(result);

    if (runOpen.has(entry.user_id)) {
      if (result === form.streakKind) form.streak += 1;
      else runOpen.delete(entry.user_id);
    }
  }

  return forms;
}

/** One person's record. A convenience over `formByUser` for a single row. */
export function formFor(
  entries: readonly LedgerEntryLike[],
  userId: string,
  limit: number = FORM_LENGTH
): Form {
  return formByUser(
    entries.filter((entry) => entry.user_id === userId),
    limit
  ).get(userId) ?? emptyForm();
}

export interface HeadToHead {
  /** Bets both people settled on opposite sides of. */
  met: number;
  aWins: number;
  bWins: number;
  /** Who took the most recent meeting, and how many of the latest in a row. */
  run: { by: 'a' | 'b'; length: number } | null;
}

/**
 * Two people's record against each other.
 *
 * Only bets where **both** have a ledger row and the two rows point opposite
 * ways count. Two people who both won the same bet were on the same side, and
 * a bet where one of them did not take a side is not a meeting — counting
 * either would turn "we have played nine times" into "we have both been in
 * nine bets", which is a different and much less interesting claim.
 */
export function headToHead(
  entries: readonly LedgerEntryLike[],
  aId: string,
  bId: string
): HeadToHead {
  if (aId === bId) return { met: 0, aWins: 0, bWins: 0, run: null };

  const byBet = new Map<string, { a?: Result; b?: Result; at: string }>();

  for (const entry of entries) {
    const result = resultOf(entry.amount_agorot);
    if (!result) continue;
    const who = entry.user_id === aId ? 'a' : entry.user_id === bId ? 'b' : null;
    if (!who) continue;

    const pair = byBet.get(entry.bet_id) ?? { at: entry.created_at };
    pair[who] = result;
    byBet.set(entry.bet_id, pair);
  }

  const taken = [...byBet.entries()]
    .flatMap(([betId, pair]) =>
      pair.a && pair.b && pair.a !== pair.b
        ? [{ betId, at: pair.at, by: pair.a === 'win' ? ('a' as const) : ('b' as const) }]
        : []
    )
    .sort((x, y) => (x.at === y.at ? (x.betId < y.betId ? 1 : -1) : x.at < y.at ? 1 : -1));

  const latest = taken[0]?.by;
  const broken = taken.findIndex((meeting) => meeting.by !== latest);
  const aWins = taken.filter((meeting) => meeting.by === 'a').length;

  return {
    met: taken.length,
    aWins,
    bWins: taken.length - aWins,
    run: latest ? { by: latest, length: broken === -1 ? taken.length : broken } : null,
  };
}

/** Somebody in a rivalry, and whether they are the person reading about it. */
export interface Rival {
  name: string;
  you?: boolean;
}

/**
 * Two people's history as two sentences, or null when they have none.
 *
 * Only what the ledger can answer: how often, who has the better of it, and
 * who took the latest ones. It says nothing about any particular bet, because
 * the rows it reads do not know what the bet was.
 */
export function describeRivalry(record: HeadToHead, a: Rival, b: Rival): string | null {
  if (record.met === 0 || !record.run) return null;

  // "You and Maya" whichever side you are on: nobody writes "Maya and you".
  const [first, second] = b.you ? [b, a] : [a, b];
  const pair = `${subject(first)} and ${second.name}`;
  const times =
    record.met === 1 ? 'once' : record.met === 2 ? 'twice' : `${numberWord(record.met)} times`;
  const opening = `${pair} have gone head to head ${times}`;

  if (record.met === 1) {
    return `${opening}, and ${object(record.run.by === 'a' ? a : b)} took it.`;
  }

  const recent = record.run.by === 'a' ? a : b;
  if (record.aWins === record.bWins) {
    const each = `It is level at ${numberWord(record.aWins)} each`;
    return `${opening}. ${each}, and ${object(recent)} took the last ${numberWord(record.run.length)}.`;
  }

  const ahead = record.aWins > record.bWins ? a : b;
  const won = Math.max(record.aWins, record.bWins);
  const has = ahead.you ? 'have' : 'has';

  if (won === record.met) return `${opening}. ${subject(ahead)} ${has} taken every one.`;

  const lead = `${subject(ahead)} ${has} taken ${numberWord(won)}`;
  return recent === ahead
    ? `${opening}. ${lead}, including the last ${numberWord(record.run.length)}.`
    : `${opening}. ${lead}, but ${object(recent)} took the last ${numberWord(record.run.length)}.`;
}

const subject = (rival: Rival) => (rival.you ? 'You' : rival.name);
const object = (rival: Rival) => (rival.you ? 'you' : rival.name);

/**
 * The run, as a phrase — or null when there is nothing worth saying.
 *
 * One result is not a run, so a single win reads as nothing rather than as
 * "1 in a row". The threshold is two for the same reason a league table does
 * not call one game a streak.
 */
export function describeStreak(form: Form): string | null {
  if (form.streak < 2 || !form.streakKind) return null;
  return form.streakKind === 'win'
    ? `${form.streak} in a row`
    : `lost ${form.streak} straight`;
}

/**
 * The record, as "W–L" — or null when the person has settled nothing.
 *
 * Null rather than "0–0", because a column of zeroes on a new group says the
 * app is broken where an absent chip just says there is nothing yet.
 */
export function describeRecord(form: Form): string | null {
  if (form.wins + form.losses === 0) return null;
  return `${form.wins}\u2013${form.losses}`;
}
