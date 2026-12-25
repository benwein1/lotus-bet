import type { LedgerPoint } from '@/lib/profile-chart';
import {
  buildSeason,
  dayStreak,
  describeDayStreak,
  describeSeason,
  weekBars,
  weekName,
} from '@/lib/season';

// Local time throughout, because a day is the reader's own day.
const NOW = new Date(2026, 9, 21, 15, 0).getTime();
const daysAgo = (days: number, hour = 12) =>
  new Date(2026, 9, 21 - days, hour, 0).toISOString();

describe('dayStreak', () => {
  it('is nothing when nothing ever happened', () => {
    expect(dayStreak([], NOW)).toEqual({ current: 0, longest: 0, today: false });
  });

  it('counts back from today, one per day however busy the day was', () => {
    const times = [daysAgo(0, 9), daysAgo(0, 14), daysAgo(1), daysAgo(2), daysAgo(4)];
    expect(dayStreak(times, NOW)).toEqual({ current: 3, longest: 3, today: true });
  });

  it('survives until the end of a day you have not bet on yet', () => {
    expect(dayStreak([daysAgo(1), daysAgo(2)], NOW)).toEqual({
      current: 2,
      longest: 2,
      today: false,
    });
  });

  it('ends once a whole day is missed, and remembers the longest', () => {
    const times = [daysAgo(2), daysAgo(3), daysAgo(4), daysAgo(9)];
    expect(dayStreak(times, NOW)).toEqual({ current: 0, longest: 3, today: false });
  });

  it('joins late last night to early this morning', () => {
    const times = [new Date(2026, 9, 20, 23, 59).toISOString(), new Date(2026, 9, 21, 0, 1).toISOString()];
    expect(dayStreak(times, NOW).current).toBe(2);
  });

  it('is not broken by the clocks changing', () => {
    const autumn = new Date(2026, 10, 3, 12).getTime();
    const times = Array.from({ length: 14 }, (_, i) =>
      new Date(2026, 10, 3 - i, 12).toISOString()
    );
    expect(dayStreak(times, autumn).current).toBe(14);
  });

  it('ignores a stamp from the future and one that is not a date', () => {
    expect(dayStreak([daysAgo(-2), 'soon'], NOW).longest).toBe(0);
  });
});

describe('describeDayStreak', () => {
  it('says when it is the longest yet', () => {
    expect(describeDayStreak({ current: 6, longest: 6, today: true })).toEqual({
      title: 'Six days running',
      body: 'Longest you have kept it going',
    });
  });

  it('measures a shorter one against the longest', () => {
    expect(describeDayStreak({ current: 3, longest: 9, today: true }).body).toBe(
      'Your longest is nine'
    );
  });

  it('asks for today when today is missing', () => {
    expect(describeDayStreak({ current: 6, longest: 6, today: false }).body).toBe(
      'Post a bet or take a side today to keep it'
    );
  });

  it('has something to say to a new account', () => {
    expect(describeDayStreak({ current: 0, longest: 0, today: false }).title).toBe(
      'Start a streak'
    );
  });
});

const entry = (weeksAgo: number, amountAgorot: number, currency = 'USD'): LedgerPoint => ({
  amountAgorot,
  at: daysAgo(weeksAgo * 7 + 1),
  currency,
});

/** One entry per week, oldest first, ending this week. */
const season = (...nets: number[]) =>
  buildSeason(
    nets.map((net, i) => entry(nets.length - 1 - i, net)),
    'USD',
    NOW
  );

describe('buildSeason', () => {
  it('is always eight weeks, oldest first', () => {
    const built = season(500);
    expect(built.weeks.map((week) => week.ago)).toEqual([7, 6, 5, 4, 3, 2, 1, 0]);
    expect(built.weeks[7]).toEqual({ ago: 0, net: 500, won: 1, settled: 1 });
  });

  it('adds up a week and counts what was won', () => {
    const built = buildSeason([entry(0, 500), entry(0, -200), entry(1, -100)], 'USD', NOW);
    expect(built).toMatchObject({ net: 200, won: 1, settled: 3 });
  });

  it('leaves out anything older, and anything in another currency', () => {
    const built = buildSeason([entry(8, 900), entry(0, 900, 'ILS'), entry(0, 100)], 'USD', NOW);
    expect(built).toMatchObject({ net: 100, settled: 1 });
  });

  it('puts seven days ago in last week and six days ago in this one', () => {
    const at = (days: number) => ({ amountAgorot: 100, at: daysAgo(days), currency: 'USD' });
    const built = buildSeason([at(6), at(7)], 'USD', NOW);
    expect(built.weeks.slice(-2).map((week) => week.settled)).toEqual([1, 1]);
  });
});

describe('weekBars', () => {
  it('marks the two strongest and scales to the biggest move either way', () => {
    const bars = weekBars(season(-400, 100, 200, 0, 300)).slice(-5);
    expect(bars.map((bar) => bar.tone)).toEqual(['lost', 'won', 'best', 'quiet', 'best']);
    expect(bars.map((bar) => bar.height)).toEqual([1, 0.25, 0.5, 0, 0.75]);
  });

  it('draws nothing at all without dividing by nothing', () => {
    expect(weekBars(season()).every((bar) => bar.height === 0 && bar.tone === 'quiet')).toBe(true);
  });
});

describe('describeSeason', () => {
  it.each([
    [[-50, 100, 200, 300, 400], 'Your best stretch so far. Four winning weeks in a row, and the last two were your two biggest.'],
    [[400, 100, 200], 'Three winning weeks in a row.'],
    [[300, -100, -200], 'Two losing weeks in a row. Your best was two weeks ago.'],
    [[-100, -200], 'Two losing weeks in a row. It has to turn.'],
    [[100, -50, 300], 'This week is your best of the eight.'],
    [[300, 100, -50], 'You came out ahead in two of the three weeks you played.'],
    [[-50], 'No winning week yet. It only takes one.'],
    [[50], 'One good week to go on, and it was this week.'],
  ])('%j', (nets, expected) => {
    expect(describeSeason(season(...nets))).toBe(expected);
  });

  it('does not let an unfinished week break a run', () => {
    expect(describeSeason(season(100, 200, 0))).toBe('Two winning weeks in a row.');
  });

  it('says so when there is nothing', () => {
    expect(describeSeason(season())).toMatch(/^Nothing settled/);
  });
});

describe('weekName', () => {
  it.each([
    [0, 'this week'],
    [1, 'last week'],
    [7, 'seven weeks ago'],
  ])('%i', (ago, expected) => {
    expect(weekName(ago)).toBe(expected);
  });
});
