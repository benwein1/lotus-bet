import { useRouter } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { PlusIcon } from '@/components/icons';
import { Avatar, PressableScale, selectionTap } from '@/components/ui';
import type { RailPerson } from '@/lib/live-people';
import { firstNameOf } from '@/lib/names';
import { useColors } from '@/providers/theme-provider';

/** Ring included: 58 across, a 2.5 ring, 2 of air, and the face inside it. */
const CELL = 62;
const DISC = 58;
const RING = 2.5;
const RING_GAP = 2;

/**
 * Who has something running, as a row of faces across the top of the feed.
 *
 * The feed below is one bet at a time, which is right for reading a bet and
 * useless for answering "is anything happening". The rail answers it with
 * people, which is what a bet actually is: you are betting against the person
 * far more than against the proposition.
 *
 * **A ring is not a presence light.** There is no heartbeat behind this and no
 * "online now" — a green ring means *they have an open bet*, which is a thing
 * you can act on, where "they have the app open" is a thing you can only
 * watch. See `live-people.ts`.
 *
 * The first cell makes something rather than opening something, because the one
 * thing a rail of other people's activity should offer is a way to join in.
 */
export function LiveRail({
  people,
  groupCount,
  onlyGroupId,
}: {
  people: RailPerson[];
  /** How many groups the viewer is in. Decides where "New" goes. */
  groupCount: number;
  /** That group's id when there is exactly one, so posting can skip a step. */
  onlyGroupId: string | null;
}) {
  const router = useRouter();
  const colors = useColors();

  function postOne() {
    selectionTap();
    // The same rule `BetSuggestions` uses: one group needs no picker, and more
    // than one does — the Groups tab *is* the picker, rather than a modal that
    // exists only to answer a question that screen already answers.
    if (groupCount === 1 && onlyGroupId) {
      router.push({ pathname: '/group/[id]/new-bet', params: { id: onlyGroupId } });
    } else {
      router.push('/(tabs)/groups');
    }
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
      // The rail is a row of controls, so a screen reader should walk it as
      // one group rather than announcing a scroll view full of buttons.
      accessibilityLabel="People you bet with"
    >
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Start a bet"
        onPress={postOne}
        className="items-center"
        style={{ width: CELL, gap: 6 }}
      >
        <View
          style={{
            width: DISC,
            height: DISC,
            borderRadius: DISC / 2,
            borderWidth: 2,
            borderStyle: 'dashed',
            borderColor: colors.hairlineStrong,
            backgroundColor: colors.surface,
          }}
          className="items-center justify-center"
        >
          <PlusIcon size={22} strokeWidth={2.2} color={colors.accent} />
        </View>
        <Text className="text-2xs font-medium text-secondary">New</Text>
      </PressableScale>

      {people.map((person) => (
        <PersonCell key={person.id} person={person} />
      ))}
    </ScrollView>
  );
}

/**
 * One person.
 *
 * The ring is `brand` — Spring Mint, which marks *status and selection* and
 * nothing else in this app. It is deliberately not `positive` or `sideA`,
 * which are only eight degrees of hue away: those two carry money and sides,
 * and a ring that borrowed either would be the ledger's colour saying
 * something the ledger did not.
 *
 * Somebody with nothing running still goes somewhere: to the people in a group
 * you share, which is one tap from starting something with them. A face you
 * can see and cannot press is a control that does not work.
 */
function PersonCell({ person }: { person: RailPerson }) {
  const router = useRouter();
  const colors = useColors();
  const live = person.live > 0;

  const open = () => {
    selectionTap();
    if (person.betId) {
      router.push({ pathname: '/bet/[id]', params: { id: person.betId } });
    } else if (person.groupId) {
      router.push({ pathname: '/group/[id]', params: { id: person.groupId, tab: 'people' } });
    }
  };

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={
        live
          ? `${person.name} has ${person.live} ${person.live === 1 ? 'bet' : 'bets'} running`
          : `${person.name}, nothing running. Open your group.`
      }
      disabled={!person.betId && !person.groupId}
      onPress={open}
      className="items-center"
      style={{ width: CELL, gap: 6 }}
    >
      <View
        style={{
          width: DISC,
          height: DISC,
          borderRadius: DISC / 2,
          borderWidth: RING,
          padding: RING_GAP,
          borderColor: live ? colors.brand : colors.hairline,
        }}
      >
        <Avatar
          id={person.id}
          name={person.name}
          uri={person.avatarUrl}
          size={DISC - (RING + RING_GAP) * 2}
        />
      </View>
      <Text
        numberOfLines={1}
        className={`text-2xs ${live ? 'font-semibold text-primary' : 'font-medium text-secondary'}`}
      >
        {firstNameOf(person.name)}
      </Text>
    </PressableScale>
  );
}
