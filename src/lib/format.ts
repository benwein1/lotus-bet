/** Time, names and validation. Money formatting lives in `currency.ts`. */

/**
 * Money formatting moved to `currency.ts` when a group gained a currency.
 *
 * `formatAgorot` and `parseIlsToAgorot` lived here and hardcoded `₪`, which
 * was right while every group kept its books in shekels and wrong the moment
 * one could be created in dollars. `formatMoney` and `parseMoneyToMinor`
 * replaced them everywhere and both are gone rather than deprecated: two
 * implementations of the same formatting is how a figure ends up disagreeing
 * with itself on two screens.
 *
 * What is left here is time, names and validation — none of which the currency
 * touches.
 */

/** "in 2h 15m" / "closed" — used for the join deadline countdown. */
export function formatCountdown(closeAt: string | null, now: number = Date.now()): string | null {
  if (!closeAt) return null;

  const remaining = new Date(closeAt).getTime() - now;
  if (Number.isNaN(remaining)) return null;
  if (remaining <= 0) return 'Closed';

  const minutes = Math.floor(remaining / 60_000);
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes % (60 * 24)) / 60);
  const mins = minutes % 60;

  if (days > 0) return `Closes in ${days}d ${hours}h`;
  if (hours > 0) return `Closes in ${hours}h ${mins}m`;
  if (minutes > 0) return `Closes in ${mins}m`;
  return 'Closes in <1m';
}

/** "3 for / 2 against" style summary. */
export function formatSplit(countA: number, countB: number, labelA: string, labelB: string): string {
  return `${countA} ${labelA} · ${countB} ${labelB}`;
}

/**
 * Percentage split by *headcount*, not money — this is a social app, the
 * interesting number is how many friends are on each side.
 * An empty bet renders as a flat 50/50.
 */
export function positionPercentages(countA: number, countB: number): { a: number; b: number } {
  const total = countA + countB;
  if (total === 0) return { a: 50, b: 50 };

  const a = Math.round((countA / total) * 100);
  return { a, b: 100 - a };
}

/** "2 Sep" / "2 Sep 2025" once we cross into another year. */
export function formatShortDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/**
 * "now" / "4m" / "3h" / "6d" / "2w" / "5 Sep" — a comment's age, in the
 * shortest honest form.
 *
 * Comments are read in a column where the timestamp is the least important
 * thing on the line, so it gets the fewest characters that still answer "was
 * this just now or last week". Past a month the relative form stops helping —
 * "7w" is not something anyone converts in their head — so it hands over to
 * the absolute date.
 */
export function formatRelativeShort(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';

  const seconds = Math.floor((now - then) / 1000);
  // A clock that is a little behind the server should not read "in 3 seconds".
  if (seconds < 45) return 'now';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;

  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;

  return formatShortDate(iso, new Date(now));
}

/**
 * "today" / "4 days" / "3 weeks" — an age spelled out, for the end of a row
 * where the date itself is already in the sentence.
 */
export function formatAge(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';

  const days = Math.max(0, Math.floor((now - then) / 86_400_000));
  if (days === 0) return 'today';
  if (days === 1) return '1 day';
  if (days < 7) return `${days} days`;
  const weeks = Math.floor(days / 7);
  return weeks === 1 ? '1 week' : `${weeks} weeks`;
}

/** 1 → "1st", 11 → "11th", 23 → "23rd". */
export function ordinal(value: number): string {
  const tens = value % 100;
  if (tens >= 11 && tens <= 13) return `${value}th`;
  const suffix = { 1: 'st', 2: 'nd', 3: 'rd' }[value % 10] ?? 'th';
  return `${value}${suffix}`;
}

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six',
  'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
];

/**
 * Small counts as words, for a count that opens a sentence. Past twelve it
 * goes back to figures: "Seventeen payments clear everything" is slower to
 * read than "17 payments".
 */
export function numberWord(value: number, { capital = false } = {}): string {
  const word = NUMBER_WORDS[value] ?? String(value);
  return capital ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/**
 * When a deadline lands, said the way a person would: "closes Saturday",
 * "closes today 18:00". A countdown answers "how long have I got", which is
 * the wrong question three days out — nobody plans around "2d 14h".
 *
 * Under a day it does become a countdown, because by then it is the right one.
 * Null when the bet has no deadline.
 */
export function formatCloses(
  closeAt: string | null,
  { time = false, now = Date.now() }: { time?: boolean; now?: number } = {}
): string | null {
  if (!closeAt) return null;
  const at = new Date(closeAt);
  const left = at.getTime() - now;
  if (Number.isNaN(left)) return null;
  if (left <= 0) return 'closed';

  const minutes = Math.floor(left / 60_000);
  if (minutes < 60) return `closes in ${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `closes in ${hours}h`;

  const clock = time
    ? ` ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
    : '';
  // Inside a week the weekday is unambiguous. At exactly seven days it is not:
  // "closes Saturday", said on a Saturday, could be either one.
  if (hours < 24 * 6) {
    return `closes ${at.toLocaleDateString('en-GB', { weekday: 'long' })}${clock}`;
  }
  return `closes ${formatShortDate(closeAt, new Date(now))}`;
}

/** Two-letter monogram for the avatar bubbles. */
export function initials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

/** Loose email check: enough to catch a typo, not a validation engine. */
export function isValidEmail(input: string): boolean {
  const trimmed = input.trim();
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(trimmed) && trimmed.length <= 254;
}

/** The one password rule the app enforces, in one place. */
export const MIN_PASSWORD_LENGTH = 8;

export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `At least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

/** "September", or "September 2025" once that is no longer this year. */
export function formatSince(iso: string, now: number = Date.now()): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const month = at.toLocaleDateString('en-GB', { month: 'long' });
  return at.getFullYear() === new Date(now).getFullYear()
    ? month
    : `${month} ${at.getFullYear()}`;
}
