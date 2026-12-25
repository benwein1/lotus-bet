/**
 * The top of the profile, as numbers: the run of days you have shown up, and
 * the last eight weeks of results.
 *
 * Both are the data the app already holds, read a different way. The weeks are
 * the same `bet_ledger_entries` rows the ledger tab lists, and the days are
 * when you posted a bet or took a side. Nothing here is stored, so nothing
 * here can disagree with the thing it was counted from.
 *
 * Pure, with `now` as a parameter. Days are the reader's own calendar days:
 * a streak that breaks at midnight in another timezone is a bug to whoever is
 * holding the phone.
 */
import { numberWord } from './format';
import type { LedgerPoint } from './profile-chart';

export const SEASON_WEEKS = 8;

/** A calendar day as a number, so two of them subtract to whole days. */
function dayNumber(at: number): number {
  const date = new Date(at);
  // Through UTC on purpose: subtracting two local midnights is 23 or 25 hours
  // across a clock change, and would lose or gain a day.
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
}

// --- Days in a row ------------------------------------------------------------

export interface DayStreak {
  /** Days in a row, ending today or yesterday. Zero once a day is missed. */
  current: number;
  longest: number;
  /** Whether today already counts. */
  today: boolean;
}

export function dayStreak(times: readonly string[], now: number = Date.now()): DayStreak {
  const today = dayNumber(now);
  const days = [
    ...new Set(
      times
        .map((time) => Date.parse(time))
        .filter((at) => !Number.isNaN(at))
        .map(dayNumber)
        // A phone with its clock ahead must not add a day that has not happened.
        .filter((day) => day <= today)
    ),
  ].sort((a, b) => a - b);

  let longest = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of days) {
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }

  return {
    // Yesterday still counts: the day is not over, so the run is not broken.
    current: previous !== null && today - previous <= 1 ? run : 0,
    longest,
    today: previous === today,
  };
}

export function describeDayStreak(streak: DayStreak): { title: string; body: string } {
  const { current, longest, today } = streak;

  if (current === 0) {
    return longest === 0
      ? { title: 'Start a streak', body: 'Post a bet or take a side, two days running' }
      : {
          title: 'Start a new streak',
          body: `Your longest is ${numberWord(longest)} ${longest === 1 ? 'day' : 'days'}`,
        };
  }

  const title =
    current === 1 ? 'One day in' : `${numberWord(current, { capital: true })} days running`;
  if (!today) return { title, body: 'Post a bet or take a side today to keep it' };
  if (current === 1) return { title, body: 'Come back tomorrow and it is a streak' };
  return {
    title,
    body:
      current === longest
        ? 'Longest you have kept it going'
        : `Your longest is ${numberWord(longest)}`,
  };
}

// --- Week by week -------------------------------------------------------------

export interface Week {
  /** 0 is the last seven days, 7 is the oldest one drawn. */
  ago: number;
  net: number;
  won: number;
  settled: number;
}

export interface Season {
  /** Oldest first, always `SEASON_WEEKS` of them. */
  weeks: Week[];
  net: number;
  won: number;
  settled: number;
  /** The one currency every figure is in. See `dominantCurrency`. */
  currency: string;
}

/**
 * The last eight weeks in one currency.
 *
 * Seven-day blocks counted back from today, not calendar weeks: on a Monday a
 * calendar "this week" is one empty day, and the bar the eye lands on would
 * read as a collapse every seven days.
 */
export function buildSeason(
  entries: readonly LedgerPoint[],
  currency: string,
  now: number = Date.now()
): Season {
  const today = dayNumber(now);
  const weeks: Week[] = Array.from({ length: SEASON_WEEKS }, (_, i) => ({
    ago: SEASON_WEEKS - 1 - i,
    net: 0,
    won: 0,
    settled: 0,
  }));

  for (const entry of entries) {
    // Another currency is left out, never converted. There is no rate here.
    if ((entry.currency ?? currency) !== currency || entry.amountAgorot === 0) continue;
    const at = Date.parse(entry.at);
    if (Number.isNaN(at)) continue;

    const ago = Math.floor(Math.max(0, today - dayNumber(at)) / 7);
    const week = weeks[SEASON_WEEKS - 1 - ago];
    if (!week) continue;
    week.net += entry.amountAgorot;
    week.settled += 1;
    if (entry.amountAgorot > 0) week.won += 1;
  }

  return {
    weeks,
    net: weeks.reduce((sum, week) => sum + week.net, 0),
    won: weeks.reduce((sum, week) => sum + week.won, 0),
    settled: weeks.reduce((sum, week) => sum + week.settled, 0),
    currency,
  };
}

/** `best` is one of the two strongest winning weeks. */
export type WeekTone = 'quiet' | 'lost' | 'won' | 'best';

export interface WeekBar extends Week {
  tone: WeekTone;
  /** 0–1 of the tallest bar. How much it moved, whichever way it went. */
  height: number;
}

export function weekBars(season: Season): WeekBar[] {
  const tallest = Math.max(0, ...season.weeks.map((week) => Math.abs(week.net)));
  // The later of two equal weeks wins, so a tie does not hand it to the past.
  const best = new Set(
    season.weeks
      .filter((week) => week.net > 0)
      .sort((a, b) => b.net - a.net || a.ago - b.ago)
      .slice(0, 2)
      .map((week) => week.ago)
  );

  return season.weeks.map((week) => ({
    ...week,
    height: tallest === 0 ? 0 : Math.abs(week.net) / tallest,
    tone:
      week.net > 0 ? (best.has(week.ago) ? 'best' : 'won') : week.net < 0 ? 'lost' : 'quiet',
  }));
}

/** "this week", "last week", "three weeks ago". */
export function weekName(ago: number): string {
  if (ago === 0) return 'this week';
  if (ago === 1) return 'last week';
  return `${numberWord(ago)} weeks ago`;
}

/** The sentence under the bars: what they add up to. */
export function describeSeason(season: Season): string {
  if (season.settled === 0) {
    return 'Nothing settled in the last eight weeks. The next bet that gets called starts it off.';
  }

  const played = season.weeks.filter((week) => week.settled > 0);
  const winning = played.filter((week) => week.net > 0);
  const best = weekBars(season).filter((week) => week.tone === 'best');

  // The run the season ends on, read back from now. A week with nothing in it
  // is skipped only while it is this one, which is not over yet.
  const recent = [...season.weeks].reverse();
  if (recent[0]?.settled === 0) recent.shift();
  const direction = Math.sign(recent[0]?.net ?? 0);
  let run = 0;
  while (direction !== 0 && Math.sign(recent[run]?.net ?? 0) === direction) run += 1;

  if (direction > 0 && run >= 2) {
    const streak = `${numberWord(run, { capital: true })} winning weeks in a row`;
    const lastTwo = recent.slice(0, 2).every((week) => best.some((top) => top.ago === week.ago));
    if (run >= 3 && lastTwo) {
      return `Your best stretch so far. ${streak}, and the last two were your two biggest.`;
    }
    return `${streak}.`;
  }

  const top = best.sort((a, b) => b.net - a.net)[0];
  if (direction < 0 && run >= 2) {
    const streak = `${numberWord(run, { capital: true })} losing weeks in a row`;
    return top ? `${streak}. Your best was ${weekName(top.ago)}.` : `${streak}. It has to turn.`;
  }
  if (top?.ago === 0 && winning.length > 1) return 'This week is your best of the eight.';

  if (winning.length === 0) return 'No winning week yet. It only takes one.';
  if (played.length === 1) return `One good week to go on, and it was ${weekName(played[0]!.ago)}.`;
  return `You came out ahead in ${numberWord(winning.length)} of the ${numberWord(played.length)} weeks you played.`;
}
