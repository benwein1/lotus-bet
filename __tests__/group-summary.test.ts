import {
  clearedThisMonth,
  describeGroup,
  EMPTY_SUMMARY,
  summariseGroups,
  type GroupBalanceLine,
} from '@/lib/group-summary';

const NOW = new Date(2026, 9, 24, 12).getTime();
const day = (d: number, month = 9) => new Date(2026, month, d, 10).toISOString();

const line = (groupId: string, userId: string, amountAgorot: number): GroupBalanceLine => ({
  groupId,
  userId,
  amountAgorot,
});

const bet = (group_id: string, over: { status?: string; close_at?: string | null } = {}) => ({
  group_id,
  status: 'open',
  close_at: null as string | null,
  created_at: day(20),
  ...over,
});

describe('summariseGroups', () => {
  it('picks out the viewer’s own balance', () => {
    const out = summariseGroups([line('g', 'me', -800), line('g', 'x', 800)], [], [], 'me', NOW);
    expect(out.get('g')).toMatchObject({ mine: -800, square: false });
  });

  it('is not square when only other people owe each other', () => {
    const out = summariseGroups(
      [line('g', 'me', 0), line('g', 'x', 500), line('g', 'y', -500)],
      [],
      [],
      'me',
      NOW
    );
    expect(out.get('g')).toMatchObject({ mine: 0, square: false });
  });

  it('counts only bets somebody could still join', () => {
    const out = summariseGroups(
      [],
      [
        bet('g'),
        bet('g', { close_at: day(30) }),
        // Still `open` in the table, and past its deadline.
        bet('g', { close_at: day(23) }),
        bet('g', { status: 'locked' }),
      ],
      [],
      'me',
      NOW
    );
    expect(out.get('g')?.live).toBe(2);
  });

  it('keeps the latest payment whichever order they arrive in', () => {
    const pay = (at: string) => ({ group_id: 'g', created_at: at });
    for (const order of [
      [day(3), day(11)],
      [day(11), day(3)],
    ]) {
      expect(summariseGroups([], [], order.map(pay), 'me', NOW).get('g')?.lastPaidAt).toBe(day(11));
    }
  });
});

describe('describeGroup', () => {
  it('says how many are live', () => {
    expect(describeGroup(11, { ...EMPTY_SUMMARY, live: 2 })).toBe('11 people · 2 live');
  });

  it('says settled once there has been something to settle', () => {
    expect(describeGroup(4, { ...EMPTY_SUMMARY, lastPaidAt: day(3) })).toBe('4 people · settled');
  });

  it('does not call a brand-new group settled', () => {
    expect(describeGroup(4, EMPTY_SUMMARY)).toBe('4 people');
    expect(describeGroup(1, EMPTY_SUMMARY)).toBe('Just you so far');
  });

  it('does not call a group settled while anybody still owes', () => {
    expect(describeGroup(4, { ...EMPTY_SUMMARY, square: false, lastPaidAt: day(3) })).toBe(
      '4 people'
    );
  });
});

describe('clearedThisMonth', () => {
  const summaries = new Map([
    ['flat', { ...EMPTY_SUMMARY, lastPaidAt: day(3) }],
    ['run', { ...EMPTY_SUMMARY, lastPaidAt: day(11) }],
    ['owing', { ...EMPTY_SUMMARY, square: false, lastPaidAt: day(12) }],
    ['last-month', { ...EMPTY_SUMMARY, lastPaidAt: day(28, 8) }],
    ['never', { ...EMPTY_SUMMARY }],
  ]);

  it('lists square groups paid off this month, newest first', () => {
    expect(clearedThisMonth(summaries, NOW).map((g) => g.groupId)).toEqual(['run', 'flat']);
  });

  it('does not confuse the same month of another year', () => {
    const old = new Map([['g', { ...EMPTY_SUMMARY, lastPaidAt: new Date(2025, 9, 3).toISOString() }]]);
    expect(clearedThisMonth(old, NOW)).toEqual([]);
  });
});
