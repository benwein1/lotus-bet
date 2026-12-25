/**
 * What your friends just did, for the sheet behind the bell.
 *
 * Read off the bets the feed already holds — who posted one, who took a side
 * and when — rather than from an events table the schema does not have. So it
 * covers what is still open, which is also the only part you can still answer.
 *
 * Pure, and free of Supabase and React, so it can be tested as plain data.
 */

export interface ActivityBet {
  id: string;
  title: string;
  creator_id: string;
  created_at: string;
  creator?: { display_name: string; avatar_url?: string | null } | null;
  positions?:
    | readonly {
        user_id: string;
        joined_at: string;
        user: { display_name: string; avatar_url: string | null } | null;
      }[]
    | null;
}

export interface ActivityLine {
  key: string;
  betId: string;
  title: string;
  /** `posted` put the bet up; `picked` took a side on it. */
  kind: 'posted' | 'picked';
  userId: string;
  name: string;
  avatarUrl: string | null;
  at: string;
}

/**
 * Newest first, other people only: a list that tells you what you did a minute
 * ago is the app reading your own actions back to you.
 *
 * Which side somebody took is deliberately not said. It is one tap away on the
 * bet, and a line that gives it away here answers the question before you have
 * read what was asked.
 */
export function recentActivity(
  bets: readonly ActivityBet[],
  viewerId: string,
  limit = 12
): ActivityLine[] {
  const lines: ActivityLine[] = [];

  for (const bet of bets) {
    if (bet.creator && bet.creator_id !== viewerId) {
      lines.push({
        key: `${bet.id}:posted`,
        betId: bet.id,
        title: bet.title,
        kind: 'posted',
        userId: bet.creator_id,
        name: bet.creator.display_name,
        avatarUrl: bet.creator.avatar_url ?? null,
        at: bet.created_at,
      });
    }

    for (const position of bet.positions ?? []) {
      // No name, no line. Realtime hands over a row without its embeds, and
      // "Someone picked a side" is worse than silence.
      if (!position.user || position.user_id === viewerId) continue;
      lines.push({
        key: `${bet.id}:${position.user_id}`,
        betId: bet.id,
        title: bet.title,
        kind: 'picked',
        userId: position.user_id,
        name: position.user.display_name,
        avatarUrl: position.user.avatar_url,
        at: position.joined_at,
      });
    }
  }

  const when = (line: ActivityLine) => {
    const at = Date.parse(line.at);
    return Number.isNaN(at) ? 0 : at;
  };
  return lines.sort((a, b) => when(b) - when(a) || a.key.localeCompare(b.key)).slice(0, limit);
}
