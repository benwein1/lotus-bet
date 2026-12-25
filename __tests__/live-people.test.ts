import { liveCount, livePeople, type RailBet, type RailMember } from '@/lib/live-people';

const NOW = Date.parse('2026-06-01T12:00:00.000Z');
const LATER = '2026-06-02T12:00:00.000Z';
const EARLIER = '2026-05-30T12:00:00.000Z';

function person(id: string, name: string, avatar: string | null = null) {
  return { id, display_name: name, avatar_url: avatar };
}

function bet(over: Partial<RailBet> & { id: string; creator_id: string }): RailBet {
  return {
    status: 'open',
    close_at: LATER,
    created_at: EARLIER,
    positions: [],
    ...over,
  };
}

describe('livePeople', () => {
  it('rings the creator of a live bet', () => {
    const rail = livePeople(
      [bet({ id: 'b1', creator_id: 'noa', creator: person('noa', 'Noa') })],
      [],
      'me',
      NOW
    );

    expect(rail).toEqual([
      { id: 'noa', name: 'Noa', avatarUrl: null, live: 1, betId: 'b1', groupId: null },
    ]);
  });

  it('rings everybody who took a side as well', () => {
    const rail = livePeople(
      [
        bet({
          id: 'b1',
          creator_id: 'noa',
          creator: person('noa', 'Noa'),
          positions: [{ user_id: 'gil', user: person('gil', 'Gil') }],
        }),
      ],
      [],
      'me',
      NOW
    );

    expect(rail.map((p) => [p.id, p.live])).toEqual([
      ['gil', 1],
      ['noa', 1],
    ]);
  });

  it('counts a creator who also took a side once', () => {
    const rail = livePeople(
      [
        bet({
          id: 'b1',
          creator_id: 'noa',
          creator: person('noa', 'Noa'),
          positions: [{ user_id: 'noa', user: person('noa', 'Noa') }],
        }),
      ],
      [],
      'me',
      NOW
    );

    expect(rail[0]).toMatchObject({ id: 'noa', live: 1 });
  });

  it('does not ring somebody whose only bet is past its deadline', () => {
    const rail = livePeople(
      [
        bet({
          id: 'b1',
          creator_id: 'noa',
          creator: person('noa', 'Noa'),
          close_at: EARLIER,
        }),
      ],
      [],
      'me',
      NOW
    );

    expect(rail[0]).toMatchObject({ id: 'noa', live: 0, betId: null });
  });

  it('does not ring somebody whose only bet is locked', () => {
    const rail = livePeople(
      [bet({ id: 'b1', creator_id: 'noa', creator: person('noa', 'Noa'), status: 'locked' })],
      [],
      'me',
      NOW
    );

    expect(rail[0]).toMatchObject({ live: 0 });
  });

  it('treats a bet with no deadline as live', () => {
    const rail = livePeople(
      [bet({ id: 'b1', creator_id: 'noa', creator: person('noa', 'Noa'), close_at: null })],
      [],
      'me',
      NOW
    );

    expect(rail[0]).toMatchObject({ live: 1 });
  });

  it('leaves the viewer out', () => {
    const rail = livePeople(
      [bet({ id: 'b1', creator_id: 'me', creator: person('me', 'Me') })],
      [{ user_id: 'me', group_id: 'g', user: person('me', 'Me') }],
      'me',
      NOW
    );

    expect(rail).toEqual([]);
  });

  it('adds group-mates with nothing running, after the live ones', () => {
    const members: RailMember[] = [
      { user_id: 'dor', group_id: 'g', user: person('dor', 'Dor') },
      { user_id: 'noa', group_id: 'g', user: person('noa', 'Noa') },
    ];

    const rail = livePeople(
      [bet({ id: 'b1', creator_id: 'noa', creator: person('noa', 'Noa') })],
      members,
      'me',
      NOW
    );

    expect(rail.map((p) => [p.name, p.live])).toEqual([
      ['Noa', 1],
      ['Dor', 0],
    ]);
  });

  it('orders by how much each person has running', () => {
    const rail = livePeople(
      [
        bet({ id: 'b1', creator_id: 'noa', creator: person('noa', 'Noa') }),
        bet({ id: 'b2', creator_id: 'noa', creator: person('noa', 'Noa') }),
        bet({ id: 'b3', creator_id: 'gil', creator: person('gil', 'Gil') }),
      ],
      [],
      'me',
      NOW
    );

    expect(rail.map((p) => [p.name, p.live])).toEqual([
      ['Noa', 2],
      ['Gil', 1],
    ]);
  });

  it('breaks a tie on name, so the rail does not reshuffle between renders', () => {
    const rows = [
      bet({ id: 'b1', creator_id: 'zoe', creator: person('zoe', 'Zoe') }),
      bet({ id: 'b2', creator_id: 'ari', creator: person('ari', 'Ari') }),
    ];

    expect(livePeople(rows, [], 'me', NOW).map((p) => p.name)).toEqual(['Ari', 'Zoe']);
    expect(livePeople([...rows].reverse(), [], 'me', NOW).map((p) => p.name)).toEqual([
      'Ari',
      'Zoe',
    ]);
  });

  it('points at the first live bet it saw for that person', () => {
    const rail = livePeople(
      [
        bet({ id: 'newest', creator_id: 'noa', creator: person('noa', 'Noa') }),
        bet({ id: 'older', creator_id: 'noa', creator: person('noa', 'Noa') }),
      ],
      [],
      'me',
      NOW
    );

    expect(rail[0]?.betId).toBe('newest');
  });

  it('skips a row with no embedded user rather than drawing "Someone"', () => {
    const rail = livePeople(
      [
        bet({
          id: 'b1',
          creator_id: 'noa',
          creator: null,
          positions: [{ user_id: 'gil', user: null }],
        }),
      ],
      [],
      'me',
      NOW
    );

    expect(rail).toEqual([]);
  });

  it('picks up an avatar from a later row when an earlier one lacked it', () => {
    const rail = livePeople(
      [
        bet({ id: 'b1', creator_id: 'noa', creator: person('noa', 'Noa', null) }),
        bet({ id: 'b2', creator_id: 'noa', creator: person('noa', 'Noa', 'https://x/a.jpg') }),
      ],
      [],
      'me',
      NOW
    );

    expect(rail[0]?.avatarUrl).toBe('https://x/a.jpg');
  });

  it('caps the rail at the limit', () => {
    const rows = Array.from({ length: 30 }, (_, i) =>
      bet({ id: `b${i}`, creator_id: `u${i}`, creator: person(`u${i}`, `P${i}`) })
    );

    expect(livePeople(rows, [], 'me', NOW, 5)).toHaveLength(5);
  });

  it('is empty when there is nothing to show', () => {
    expect(livePeople([], [], 'me', NOW)).toEqual([]);
  });
});

describe('liveCount', () => {
  it('counts only the people with something running', () => {
    const rail = livePeople(
      [bet({ id: 'b1', creator_id: 'noa', creator: person('noa', 'Noa') })],
      [{ user_id: 'dor', group_id: 'g', user: person('dor', 'Dor') }],
      'me',
      NOW
    );

    expect(rail).toHaveLength(2);
    expect(liveCount(rail)).toBe(1);
  });
});

describe('where a face with nothing running goes', () => {
  it('carries the first group you share', () => {
    const rail = livePeople(
      [],
      [
        { user_id: 'dor', group_id: 'flat', user: person('dor', 'Dor') },
        { user_id: 'dor', group_id: 'club', user: person('dor', 'Dor') },
      ],
      'me',
      NOW
    );

    expect(rail).toEqual([
      { id: 'dor', name: 'Dor', avatarUrl: null, live: 0, betId: null, groupId: 'flat' },
    ]);
  });
});
