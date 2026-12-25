import {
  formatAge,
  formatCloses,
  formatCountdown,
  formatRelativeShort,
  formatSince,
  initials,
  isValidEmail,
  numberWord,
  ordinal,
  passwordProblem,
  positionPercentages,
} from '@/lib/format';

describe('positionPercentages', () => {
  it('splits by headcount', () => {
    expect(positionPercentages(3, 2)).toEqual({ a: 60, b: 40 });
  });

  it('always totals 100 even when rounding', () => {
    const { a, b } = positionPercentages(1, 2);
    expect(a + b).toBe(100);
  });

  it('shows an untouched bet as an even split', () => {
    expect(positionPercentages(0, 0)).toEqual({ a: 50, b: 50 });
  });
});

describe('formatCountdown', () => {
  const now = new Date('2026-09-04T12:00:00Z').getTime();

  it('is null when the bet has no deadline', () => {
    expect(formatCountdown(null, now)).toBeNull();
  });

  it('counts down in the largest sensible unit', () => {
    expect(formatCountdown('2026-09-06T15:00:00Z', now)).toBe('Closes in 2d 3h');
    expect(formatCountdown('2026-09-04T14:30:00Z', now)).toBe('Closes in 2h 30m');
    expect(formatCountdown('2026-09-04T12:45:00Z', now)).toBe('Closes in 45m');
  });

  it('reports a passed deadline as closed', () => {
    expect(formatCountdown('2026-09-04T11:59:00Z', now)).toBe('Closed');
  });
});

describe('initials', () => {
  it('uses first and last name', () => {
    expect(initials('Dor Levi')).toBe('DL');
    expect(initials('Noa')).toBe('NO');
    expect(initials('  ')).toBe('?');
  });
});

describe('isValidEmail', () => {
  it('accepts ordinary addresses', () => {
    expect(isValidEmail('dor@example.com')).toBe(true);
    expect(isValidEmail('  dor.levi+bets@mail.co.il ')).toBe(true);
  });

  it('rejects anything without a domain', () => {
    expect(isValidEmail('dor@example')).toBe(false);
    expect(isValidEmail('dor')).toBe(false);
    expect(isValidEmail('dor @example.com')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });
});

describe('passwordProblem', () => {
  it('requires eight characters', () => {
    expect(passwordProblem('short')).toContain('8');
    expect(passwordProblem('longenough')).toBeNull();
  });
});

describe('formatRelativeShort', () => {
  const now = new Date('2026-09-14T12:00:00Z').getTime();
  const ago = (ms: number) => new Date(now - ms).toISOString();

  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;
  const WEEK = 7 * DAY;

  it('calls anything under three quarters of a minute "now"', () => {
    expect(formatRelativeShort(ago(0), now)).toBe('now');
    expect(formatRelativeShort(ago(44 * SECOND), now)).toBe('now');
  });

  // A device clock a few seconds ahead of the server must not produce "in 3s".
  it('does not go negative when the clock is ahead of the server', () => {
    expect(formatRelativeShort(new Date(now + 5 * SECOND).toISOString(), now)).toBe('now');
  });

  it('counts minutes, then hours, then days, then weeks', () => {
    expect(formatRelativeShort(ago(2 * MINUTE), now)).toBe('2m');
    expect(formatRelativeShort(ago(59 * MINUTE), now)).toBe('59m');
    expect(formatRelativeShort(ago(3 * HOUR), now)).toBe('3h');
    expect(formatRelativeShort(ago(23 * HOUR), now)).toBe('23h');
    expect(formatRelativeShort(ago(6 * DAY), now)).toBe('6d');
    expect(formatRelativeShort(ago(2 * WEEK), now)).toBe('2w');
  });

  it('never rounds a just-past-the-minute comment down to "0m"', () => {
    expect(formatRelativeShort(ago(46 * SECOND), now)).toBe('1m');
  });

  // Past a month the relative form stops being readable, so it hands over.
  it('falls back to a date beyond five weeks', () => {
    expect(formatRelativeShort(ago(6 * WEEK), now)).toBe('3 Aug');
  });

  it('returns empty string for junk rather than throwing', () => {
    expect(formatRelativeShort('not-a-date', now)).toBe('');
  });
});

describe('formatCloses', () => {
  // Local time throughout: a deadline is shown on the reader's own clock.
  const now = new Date(2026, 9, 21, 12, 0).getTime(); // a Wednesday
  const at = (day: number, hour = 18, minute = 0) =>
    new Date(2026, 9, day, hour, minute).toISOString();

  it('is null when there is no deadline', () => {
    expect(formatCloses(null, { now })).toBeNull();
    expect(formatCloses('not a date', { now })).toBeNull();
  });

  it('names the weekday inside a week', () => {
    expect(formatCloses(at(24), { now })).toBe('closes Saturday');
    expect(formatCloses(at(24), { now, time: true })).toBe('closes Saturday 18:00');
  });

  it('never names a weekday that could mean today', () => {
    // Exactly a week out is also a Wednesday.
    expect(formatCloses(at(28, 13), { now })).toBe('closes 28 Oct');
  });

  it('counts down on the last day', () => {
    expect(formatCloses(at(21, 18), { now })).toBe('closes in 6h');
    expect(formatCloses(at(21, 12, 20), { now })).toBe('closes in 20m');
    expect(formatCloses(new Date(now + 5_000).toISOString(), { now })).toBe('closes in 1m');
  });

  it('says so once it has passed', () => {
    expect(formatCloses(at(20), { now })).toBe('closed');
  });
});

describe('formatAge', () => {
  const now = Date.parse('2026-10-24T12:00:00Z');
  const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();

  it.each([
    [0, 'today'],
    [1, '1 day'],
    [6, '6 days'],
    [7, '1 week'],
    [22, '3 weeks'],
  ])('%i days back reads "%s"', (days, expected) => {
    expect(formatAge(ago(days), now)).toBe(expected);
  });
});

describe('ordinal', () => {
  it.each([
    [1, '1st'],
    [2, '2nd'],
    [3, '3rd'],
    [4, '4th'],
    [11, '11th'],
    [12, '12th'],
    [13, '13th'],
    [21, '21st'],
    [31, '31st'],
  ])('%i is %s', (value, expected) => {
    expect(ordinal(value)).toBe(expected);
  });
});

describe('numberWord', () => {
  it('spells small counts and gives up past twelve', () => {
    expect(numberWord(3)).toBe('three');
    expect(numberWord(3, { capital: true })).toBe('Three');
    expect(numberWord(17, { capital: true })).toBe('17');
  });
});

describe('formatSince', () => {
  const now = new Date(2026, 9, 21).getTime();
  it('drops the year while it is this one', () => {
    expect(formatSince(new Date(2026, 8, 3).toISOString(), now)).toBe('September');
    expect(formatSince(new Date(2025, 8, 3).toISOString(), now)).toBe('September 2025');
    expect(formatSince('', now)).toBeNull();
  });
});
