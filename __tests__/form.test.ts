import {
  describeRivalry,
  describeRecord,
  describeStreak,
  emptyForm,
  formByUser,
  formFor,
  headToHead,
  type LedgerEntryLike,
} from '@/lib/form';

/** A ledger row, with only the four fields the module reads. */
function entry(
  betId: string,
  userId: string,
  amountAgorot: number,
  createdAt: string
): LedgerEntryLike {
  return { bet_id: betId, user_id: userId, amount_agorot: amountAgorot, created_at: createdAt };
}

const day = (n: number) => `2026-03-${String(n).padStart(2, '0')}T12:00:00.000Z`;

describe('formByUser', () => {
  it('counts a win per positive row and a loss per negative one', () => {
    const forms = formByUser([
      entry('b1', 'u1', 500, day(1)),
      entry('b2', 'u1', -300, day(2)),
      entry('b3', 'u1', 200, day(3)),
    ]);

    expect(forms.get('u1')).toMatchObject({ wins: 2, losses: 1 });
  });

  it('orders the strip newest first', () => {
    const forms = formByUser([
      entry('b1', 'u1', 500, day(1)),
      entry('b2', 'u1', -300, day(2)),
      entry('b3', 'u1', -100, day(3)),
    ]);

    expect(forms.get('u1')?.recent).toEqual(['loss', 'loss', 'win']);
  });

  it('caps the strip at the limit but not the streak', () => {
    const rows = Array.from({ length: 7 }, (_, i) => entry(`b${i}`, 'u1', 100, day(i + 1)));
    const form = formByUser(rows)?.get('u1');

    expect(form?.recent).toHaveLength(5);
    expect(form?.streak).toBe(7);
    expect(form?.streakKind).toBe('win');
  });

  it('ends the run at the first result of the other kind', () => {
    const form = formByUser([
      entry('b1', 'u1', 100, day(1)),
      entry('b2', 'u1', 100, day(2)),
      entry('b3', 'u1', -100, day(3)),
      entry('b4', 'u1', 100, day(4)),
      entry('b5', 'u1', 100, day(5)),
    ]).get('u1');

    // Newest first: win, win, loss, … — so the run is two.
    expect(form?.streak).toBe(2);
    expect(form?.streakKind).toBe('win');
  });

  it('ignores a zero row rather than counting it as a loss', () => {
    const form = formByUser([
      entry('b1', 'u1', 0, day(1)),
      entry('b2', 'u1', 400, day(2)),
    ]).get('u1');

    expect(form).toMatchObject({ wins: 1, losses: 0 });
    expect(form?.recent).toEqual(['win']);
  });

  it('keeps people apart', () => {
    const forms = formByUser([
      entry('b1', 'u1', 500, day(1)),
      entry('b1', 'u2', -500, day(1)),
    ]);

    expect(forms.get('u1')).toMatchObject({ wins: 1, losses: 0 });
    expect(forms.get('u2')).toMatchObject({ wins: 0, losses: 1 });
  });

  it('is stable when two bets resolve at the same instant', () => {
    const rows = [
      entry('bbb', 'u1', 100, day(1)),
      entry('aaa', 'u1', -100, day(1)),
    ];

    const once = formByUser(rows).get('u1')?.recent;
    const twice = formByUser([...rows].reverse()).get('u1')?.recent;

    expect(once).toEqual(twice);
  });

  it('has no entry for somebody with no rows', () => {
    expect(formByUser([]).get('u1')).toBeUndefined();
  });
});

describe('formFor', () => {
  it('reads one person out of a mixed ledger', () => {
    const rows = [
      entry('b1', 'u1', 500, day(1)),
      entry('b1', 'u2', -500, day(1)),
      entry('b2', 'u2', -200, day(2)),
    ];

    expect(formFor(rows, 'u2')).toMatchObject({ wins: 0, losses: 2, streak: 2 });
  });

  it('gives an empty form for somebody absent from the ledger', () => {
    expect(formFor([], 'nobody')).toEqual(emptyForm());
  });
});

describe('headToHead', () => {
  const rows = [
    // Opposite sides: u1 takes it.
    entry('b1', 'u1', 500, day(1)),
    entry('b1', 'u2', -500, day(1)),
    // Opposite sides: u2 takes it.
    entry('b2', 'u1', -300, day(2)),
    entry('b2', 'u2', 300, day(2)),
    // Same side — both won, so they did not meet.
    entry('b3', 'u1', 100, day(3)),
    entry('b3', 'u2', 100, day(3)),
    // Only one of them was in it.
    entry('b4', 'u1', 900, day(4)),
  ];

  it('counts only bets they were on opposite sides of', () => {
    expect(headToHead(rows, 'u1', 'u2')).toEqual({
      met: 2,
      aWins: 1,
      bWins: 1,
      run: { by: 'b', length: 1 },
    });
  });

  it('is symmetric when the arguments swap', () => {
    const forward = headToHead(rows, 'u1', 'u2');
    const back = headToHead(rows, 'u2', 'u1');

    expect(back).toEqual({
      met: forward.met,
      aWins: forward.bWins,
      bWins: forward.aWins,
      run: { by: 'a', length: 1 },
    });
  });

  it('ignores everybody else in the group', () => {
    const withOthers = [...rows, entry('b1', 'u3', -500, day(1))];
    expect(headToHead(withOthers, 'u1', 'u2')).toMatchObject({ met: 2, aWins: 1, bWins: 1 });
  });

  it('reports nothing for a person against themselves', () => {
    expect(headToHead(rows, 'u1', 'u1')).toEqual({
      met: 0,
      aWins: 0,
      bWins: 0,
      run: null,
    });
  });
});

describe('describeStreak', () => {
  it('says nothing about a single result', () => {
    expect(describeStreak({ wins: 1, losses: 0, recent: ['win'], streak: 1, streakKind: 'win' }))
      .toBeNull();
  });

  it('names a winning run', () => {
    expect(
      describeStreak({ wins: 4, losses: 0, recent: ['win'], streak: 4, streakKind: 'win' })
    ).toBe('4 in a row');
  });

  it('names a losing run differently', () => {
    expect(
      describeStreak({ wins: 0, losses: 3, recent: ['loss'], streak: 3, streakKind: 'loss' })
    ).toBe('lost 3 straight');
  });

  it('says nothing for an empty form', () => {
    expect(describeStreak(emptyForm())).toBeNull();
  });
});

describe('describeRecord', () => {
  it('reads as wins then losses', () => {
    expect(describeRecord({ wins: 4, losses: 1, recent: [], streak: 0, streakKind: null })).toBe(
      '4\u20131'
    );
  });

  it('is absent rather than 0-0 for somebody who has settled nothing', () => {
    expect(describeRecord(emptyForm())).toBeNull();
  });
});

describe('describeRivalry', () => {
  /** One meeting per character, oldest first: 'a' means the first person won. */
  const history = (winners: string) =>
    headToHead(
      [...winners].flatMap((winner, i) => [
        entry(`b${i}`, 'noa', winner === 'a' ? 100 : -100, day(i + 1)),
        entry(`b${i}`, 'maya', winner === 'a' ? -100 : 100, day(i + 1)),
      ]),
      'noa',
      'maya'
    );
  const noa = { name: 'Noa' };
  const maya = { name: 'Maya' };

  it('says nothing about two people who have never met', () => {
    expect(describeRivalry(history(''), noa, maya)).toBeNull();
  });

  it('counts the leader and their latest run', () => {
    expect(describeRivalry(history('bbabbabbb'), noa, maya)).toBe(
      'Noa and Maya have gone head to head nine times. Maya has taken seven, including the last three.'
    );
  });

  it('gives the other one the latest when they took it', () => {
    expect(describeRivalry(history('bbba'), noa, maya)).toBe(
      'Noa and Maya have gone head to head four times. Maya has taken three, but Noa took the last one.'
    );
  });

  it('reads as one meeting when there was one', () => {
    expect(describeRivalry(history('a'), noa, maya)).toBe(
      'Noa and Maya have gone head to head once, and Noa took it.'
    );
  });

  it('is level when it is level', () => {
    expect(describeRivalry(history('ab'), noa, maya)).toBe(
      'Noa and Maya have gone head to head twice. It is level at one each, and Maya took the last one.'
    );
  });

  it('does not call a clean sweep "including the last three"', () => {
    expect(describeRivalry(history('aaa'), noa, maya)).toBe(
      'Noa and Maya have gone head to head three times. Noa has taken every one.'
    );
  });

  it('puts you first and conjugates for you, whichever side you are on', () => {
    expect(describeRivalry(history('bbab'), noa, { name: 'Maya', you: true })).toBe(
      'You and Noa have gone head to head four times. You have taken three, including the last one.'
    );
    expect(describeRivalry(history('bbab'), { name: 'Noa', you: true }, maya)).toBe(
      'You and Maya have gone head to head four times. Maya has taken three, including the last one.'
    );
  });
});
