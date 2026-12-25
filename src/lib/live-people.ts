/**
 * Who, out of the people you bet with, has something running right now.
 *
 * ---------------------------------------------------------------------------
 * Why the feed needs faces at the top
 * ---------------------------------------------------------------------------
 * The feed is one bet per screenful, which is the right shape for reading a
 * bet and the wrong shape for answering "is anything happening". You had to
 * scroll to find out, and a quiet morning looked identical to an empty app.
 *
 * A rail of faces answers it before you scroll, and it answers it with
 * *people*, which is what the app is actually about — you are betting against
 * the person, not against the proposition. A ring means that person has
 * something live you could still get in on; pressing them goes to it.
 *
 * ---------------------------------------------------------------------------
 * Derived, not fetched
 * ---------------------------------------------------------------------------
 * Nothing new is read for this. The feed already holds every open bet in every
 * group you are in, with its creator and its roster embedded, so "who has
 * something live" is a walk over rows that are already in memory. There is no
 * presence table, no heartbeat and no websocket for this — "live" here means
 * *they have an open bet*, not *they have the app open*, and the ring is
 * deliberately not claiming the second thing.
 *
 * Pure, with `now` as a parameter, for the reason `attention.ts` is: "past its
 * deadline" is a comparison against a moment, and a function that reads the
 * clock cannot be tested at the boundary that matters. `feedBand` is composed
 * rather than copied, so there is exactly one definition of what live means.
 */

import { feedBand, type OrderableBet } from './feed-order';

/** The fields the rail reads off a bet. Anything carrying these can be asked. */
export interface RailBet extends OrderableBet {
  id: string;
  creator_id: string;
  creator?: { id: string; display_name: string; avatar_url?: string | null } | null;
  positions?: readonly {
    user_id: string;
    user: { id: string; display_name: string; avatar_url: string | null } | null;
  }[] | null;
}

/** The fields the rail reads off a group's membership list. */
export interface RailMember {
  user_id: string;
  group_id: string;
  user?: { id: string; display_name: string; avatar_url?: string | null } | null;
}

export interface RailPerson {
  id: string;
  name: string;
  avatarUrl: string | null;
  /**
   * How many live bets they are in — as creator or as a backer. Zero draws no
   * ring: they are somebody you bet with, just not today.
   */
  live: number;
  /**
   * One of their live bets, for the rail to open. Null when `live` is zero.
   * Whichever came out of the walk first, which is the newest, because the
   * feed hands its rows over already ordered.
   */
  betId: string | null;
  /**
   * A group you share, which is where pressing somebody with nothing running
   * goes. Null only when the membership read has not landed yet.
   */
  groupId: string | null;
}

/** How many faces the rail will draw. Beyond this it is a crowd, not a rail. */
export const RAIL_LIMIT = 18;

/**
 * The rail, in reading order: people with the most going on, then everybody
 * else you share a group with.
 *
 * The viewer is left out — the first cell is the "New" control, which the feed
 * owns, and a ring around your own face telling you that you have a bet
 * running is the app reporting your own actions back to you.
 *
 * Ties break on name so the order is total. Without that, two people with one
 * live bet each would swap places between renders, and a rail that reshuffles
 * while you look at it reads as broken — the same reason `bet-cover.ts` is
 * deterministic.
 */
export function livePeople(
  bets: readonly RailBet[],
  members: readonly RailMember[],
  viewerId: string,
  now: number = Date.now(),
  limit: number = RAIL_LIMIT
): RailPerson[] {
  const people = new Map<string, RailPerson>();

  const note = (
    id: string,
    user: { display_name: string; avatar_url?: string | null } | null | undefined,
    live: { betId: string } | null
  ) => {
    if (!id || id === viewerId) return;

    let person = people.get(id);
    if (!person) {
      // Somebody with no embed is skipped rather than drawn as "Someone":
      // Realtime hands over rows without their embeds, so a nameless entry is
      // a row that has not been re-read yet, not a person without a name.
      if (!user) return;
      person = {
        id,
        name: user.display_name,
        avatarUrl: user.avatar_url ?? null,
        live: 0,
        betId: null,
        groupId: null,
      };
      people.set(id, person);
    } else if (!person.avatarUrl && user?.avatar_url) {
      // A later row may carry the photo an earlier one did not.
      person.avatarUrl = user.avatar_url;
    }

    if (live) {
      person.live += 1;
      person.betId ??= live.betId;
    }
  };

  for (const bet of bets) {
    const isLive = feedBand(bet, now) === 0;
    const live = isLive ? { betId: bet.id } : null;

    note(bet.creator_id, bet.creator, live);

    for (const position of bet.positions ?? []) {
      // Somebody who created a bet *and* took a side on it is one person with
      // one live bet, not two — `note` keys on the id, but the count would
      // double without this.
      if (position.user_id === bet.creator_id) continue;
      note(position.user_id, position.user, live);
    }
  }

  // The tail: group-mates with nothing running. They are what stops the rail
  // being empty on a quiet day, and what makes it a way to reach somebody
  // rather than only a list of today's activity.
  for (const member of members) {
    note(member.user_id, member.user, null);
    const person = people.get(member.user_id);
    if (person) person.groupId ??= member.group_id;
  }

  return [...people.values()]
    .sort((a, b) => {
      if (a.live !== b.live) return b.live - a.live;
      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);
}

/** How many of the rail have something live. What the rail's caption counts. */
export function liveCount(people: readonly RailPerson[]): number {
  return people.filter((person) => person.live > 0).length;
}
