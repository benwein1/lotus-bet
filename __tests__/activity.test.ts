import { recentActivity, type ActivityBet } from '@/lib/activity';

const user = (display_name: string) => ({ display_name, avatar_url: null });

const bet = (over: Partial<ActivityBet> = {}): ActivityBet => ({
  id: 'b1',
  title: 'Who takes the rematch?',
  creator_id: 'noa',
  created_at: '2026-10-01T10:00:00Z',
  creator: user('Noa'),
  positions: [],
  ...over,
});

describe('recentActivity', () => {
  it('is newest first across posts and picks', () => {
    const lines = recentActivity(
      [
        bet({
          positions: [
            { user_id: 'gil', joined_at: '2026-10-01T12:00:00Z', user: user('Gil') },
            { user_id: 'dan', joined_at: '2026-10-01T11:00:00Z', user: user('Dan') },
          ],
        }),
      ],
      'me'
    );
    expect(lines.map((line) => [line.name, line.kind])).toEqual([
      ['Gil', 'picked'],
      ['Dan', 'picked'],
      ['Noa', 'posted'],
    ]);
  });

  it('leaves out what you did yourself', () => {
    const lines = recentActivity(
      [
        bet({
          creator_id: 'me',
          creator: user('Me'),
          positions: [{ user_id: 'me', joined_at: '2026-10-01T12:00:00Z', user: user('Me') }],
        }),
      ],
      'me'
    );
    expect(lines).toEqual([]);
  });

  it('skips a pick that arrived without a name', () => {
    const lines = recentActivity(
      [bet({ creator: null, positions: [{ user_id: 'x', joined_at: 'now', user: null }] })],
      'me'
    );
    expect(lines).toEqual([]);
  });

  it('stops at the limit', () => {
    const many = Array.from({ length: 30 }, (_, i) => bet({ id: `b${i}` }));
    expect(recentActivity(many, 'me', 5)).toHaveLength(5);
  });
});
