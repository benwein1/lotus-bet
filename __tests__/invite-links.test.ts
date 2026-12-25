import {
  INVITE_PATH,
  betShareMessage,
  betUrl,
  inviteExpiry,
  inviteMessage,
  inviteShareText,
  inviteUrl,
  reminderMessage,
  settleUrl,
} from '../src/lib/invite-links';

const WEB = { webOrigin: 'https://betta.example.com', scheme: 'betta' };
const NO_WEB = { webOrigin: null, scheme: 'betta' };

describe('inviteUrl', () => {
  it('prefers the https origin', () => {
    expect(inviteUrl('abc123', WEB)).toBe('https://betta.example.com/join/abc123');
  });

  it('falls back to the app scheme when nothing is deployed', () => {
    expect(inviteUrl('abc123', NO_WEB)).toBe('betta://join/abc123');
  });

  it('does not double the slash when the origin has a trailing one', () => {
    expect(inviteUrl('abc', { ...WEB, webOrigin: 'https://x.dev/' })).toBe(
      'https://x.dev/join/abc'
    );
  });

  it('trims whitespace picked up from a paste', () => {
    expect(inviteUrl('  abc123 \n', WEB)).toBe('https://betta.example.com/join/abc123');
  });

  it('escapes a token so base64url padding can never break the path', () => {
    // The RPC mints base64url, which has no `+` or `/`. Encoding anyway means a
    // token minted by anything else still produces a single-segment URL.
    expect(inviteUrl('a+b/c=', WEB)).toBe('https://betta.example.com/join/a%2Bb%2Fc%3D');
  });

  it('uses the same path segment the route is named after', () => {
    expect(inviteUrl('t', WEB)).toContain(`/${INVITE_PATH}/`);
  });
});

describe('inviteMessage', () => {
  it('names the inviter when there is one', () => {
    expect(inviteMessage('Sunday League', 'Dor')).toContain('Dor wants you in "Sunday League"');
  });

  it('stands on its own without a name', () => {
    const text = inviteMessage('Sunday League');
    expect(text).toContain('Join "Sunday League"');
    expect(text).not.toContain('undefined');
  });

  it('survives a group with no usable name', () => {
    expect(inviteMessage('   ')).toContain('"a group"');
  });

  it('keeps the URL out of the message', () => {
    // iOS takes message and url separately and renders its own preview;
    // interpolating the link here would show it twice.
    expect(inviteMessage('Sunday League', 'Dor')).not.toContain('http');
  });
});

describe('inviteShareText', () => {
  it('joins the two for anywhere that only takes one string', () => {
    const text = inviteShareText('Sunday League', 'https://x.dev/join/t', 'Dor');
    expect(text.startsWith('Dor wants you in')).toBe(true);
    expect(text.endsWith('https://x.dev/join/t')).toBe(true);
  });
});

describe('inviteExpiry', () => {
  const now = Date.parse('2026-09-12T12:00:00Z');
  const inHours = (h: number) => new Date(now + h * 3_600_000).toISOString();

  it('counts whole days out', () => {
    expect(inviteExpiry(inHours(24 * 6 + 3), now)).toBe('Expires in 6 days');
  });

  it('singularises one day', () => {
    expect(inviteExpiry(inHours(25), now)).toBe('Expires in 1 day');
  });

  it('switches to hours inside a day', () => {
    expect(inviteExpiry(inHours(5), now)).toBe('Expires in 5 hours');
  });

  it('switches to minutes inside an hour', () => {
    expect(inviteExpiry(inHours(0.5), now)).toBe('Expires in 30 minutes');
  });

  it('never says zero — a link with seconds left still has a minute', () => {
    expect(inviteExpiry(new Date(now + 20_000).toISOString(), now)).toBe('Expires in 1 minute');
  });

  it('says so once it is past', () => {
    expect(inviteExpiry(inHours(-1), now)).toBe('Expired');
  });

  it('says nothing rather than NaN on a bad timestamp', () => {
    expect(inviteExpiry('not a date', now)).toBe('');
  });
});

describe('betUrl', () => {
  it('prefers an https origin, because a scheme link is dead text', () => {
    expect(betUrl('abc-123', { webOrigin: 'https://betta.example.dev', scheme: 'betta' })).toBe(
      'https://betta.example.dev/bet/abc-123'
    );
  });

  it('falls back to the scheme when nothing is deployed', () => {
    expect(betUrl('abc-123', { webOrigin: null, scheme: 'betta' })).toBe('betta://bet/abc-123');
  });

  it('strips a trailing slash rather than doubling it', () => {
    expect(betUrl('x', { webOrigin: 'https://betta.example.dev/', scheme: 'betta' })).toBe(
      'https://betta.example.dev/bet/x'
    );
  });

  it('encodes the id', () => {
    expect(betUrl('a b/c', { webOrigin: null, scheme: 'betta' })).toBe('betta://bet/a%20b%2Fc');
  });
});

describe('betShareMessage', () => {
  it('leads with the question, because that is the interesting part', () => {
    expect(betShareMessage('Will it rain on Saturday?', 'Flat')).toContain(
      '"Will it rain on Saturday?"'
    );
  });

  it('names the group when there is one', () => {
    expect(betShareMessage('Q', 'The Lads')).toContain('in The Lads');
  });

  it('omits the group cleanly when there is not', () => {
    const text = betShareMessage('Q', null);
    expect(text).not.toContain('in ');
    expect(text).not.toContain('undefined');
    expect(betShareMessage('Q', '   ')).not.toContain('in ');
  });

  it('truncates a very long question rather than pasting a wall into a chat', () => {
    const long = 'x'.repeat(300);
    const text = betShareMessage(long, null);
    expect(text).toContain('…');
    expect(text.length).toBeLessThan(200);
  });

  it('does not interpolate the URL — the share sheet takes it separately', () => {
    expect(betShareMessage('Q', 'G')).not.toContain('http');
  });
});

describe('settleUrl', () => {
  it('points at the settle-up screen on the web and on the scheme', () => {
    expect(settleUrl('g1', { webOrigin: 'https://betta.example.dev/', scheme: 'betta' })).toBe(
      'https://betta.example.dev/group/g1/settle'
    );
    expect(settleUrl('g1', { webOrigin: null, scheme: 'betta' })).toBe('betta://group/g1/settle');
  });
});

describe('reminderMessage', () => {
  it('names the person, the amount and the group', () => {
    expect(reminderMessage('Noa', '$20', 'Sunday Run Club')).toBe(
      "Hey Noa, you're $20 down to me in Sunday Run Club. Square it when you get a minute?"
    );
  });
});
