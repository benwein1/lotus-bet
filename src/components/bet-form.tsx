import { useState } from 'react';
import { Text, View } from 'react-native';

import type { OddsSlice } from '@/components/odds-bar';
import { TrophyIcon } from '@/components/icons';
import { SplitBar } from '@/components/split-bar';
import { Avatar, Panel, PressableScale, SectionLabel, selectionTap } from '@/components/ui';
import {
  describeRivalry,
  describeStreak,
  emptyForm,
  FORM_LENGTH,
  formByUser,
  headToHead,
  type Form,
  type LedgerEntryLike,
} from '@/lib/form';
import { percentages } from '@/lib/odds';
import { useColors, useScheme } from '@/providers/theme-provider';
import { optionColor, optionSoftColor, tabular } from '@/theme';

/** One person on the roster, with the side they took. */
export interface FormPerson {
  id: string;
  name: string;
  /** What the rows call them, from `shortNames`. */
  shortName: string;
  avatarUrl: string | null;
  /** The option they are on: its label and its place in the list. */
  optionLabel: string;
  optionIndex: number;
}

/**
 * Two sides, and the person who stands for each.
 *
 * You are betting against the people on the other side more than against an
 * outcome, so the card is built like a fixture: a face either end, the score
 * between them, and the split of everybody else along the bottom.
 */
export function VersusCard({
  slices,
  faces,
  entries,
  winningId,
}: {
  /** Exactly two. */
  slices: readonly [OddsSlice, OddsSlice];
  /** Who stands for each side, or null while nobody is on it. */
  faces: readonly [FormPerson | null, FormPerson | null];
  /** The group's ledger, for the score. Empty while it is being read. */
  entries: LedgerEntryLike[];
  winningId: string | null;
}) {
  const [a, b] = slices;
  const [faceA, faceB] = faces;
  const [shareA = 50, shareB = 50] = percentages([a, b]);
  const record = faceA && faceB ? headToHead(entries, faceA.id, faceB.id) : null;
  const winner =
    winningId === null ? null : winningId === a.id ? 'a' : winningId === b.id ? 'b' : 'other';

  return (
    <Panel className="p-4">
      <View className="flex-row items-center gap-3">
        <Side slice={a} face={faceA} index={0} won={winner === null ? null : winner === 'a'} />

        <View className="items-center" style={{ gap: 3 }}>
          {record && record.met > 0 ? (
            <>
              <Text className="text-2xs text-secondary">head to head</Text>
              <Text style={tabular} className="text-xl font-bold leading-[26px] text-primary">
                {record.aWins}&ndash;{record.bWins}
              </Text>
              <Text className="text-2xs text-secondary">in this group</Text>
            </>
          ) : (
            <Text className="text-xl font-bold leading-[26px] text-secondary">vs</Text>
          )}
        </View>

        <Side slice={b} face={faceB} index={1} won={winner === null ? null : winner === 'b'} />
      </View>

      <View className="mt-3.5">
        <SplitBar
          share={shareA}
          height={10}
          winner={winner}
          label={`${shareA} percent ${a.label}, ${shareB} percent ${b.label}`}
        />
      </View>
      <View className="mt-[7px] flex-row justify-between">
        <Text style={tabular} className="text-sm font-bold text-sideA">
          {shareA}%
        </Text>
        <Text style={tabular} className="text-sm font-bold text-sideB">
          {shareB}%
        </Text>
      </View>
    </Panel>
  );
}

function Side({
  slice,
  face,
  index,
  won,
}: {
  slice: OddsSlice;
  face: FormPerson | null;
  index: number;
  /** Null until the bet is called. */
  won: boolean | null;
}) {
  const colors = useColors();
  const scheme = useScheme();

  return (
    <View className={`min-w-0 flex-1 items-center gap-[7px] ${won === false ? 'opacity-50' : ''}`}>
      {face ? (
        <Avatar id={face.id} name={face.name} uri={face.avatarUrl} size={52} />
      ) : (
        // An empty chair rather than nothing: the side exists, and the shape
        // says somebody is supposed to be in it.
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            borderWidth: 2,
            borderStyle: 'dashed',
            borderColor: optionColor(index, 2, scheme),
            backgroundColor: optionSoftColor(index, 2, scheme),
          }}
        />
      )}
      <View className="max-w-full flex-row items-center gap-1">
        {won && <TrophyIcon size={14} color={colors.positive} />}
        <Text
          numberOfLines={2}
          className="shrink text-center text-[14px] font-bold leading-[18px] text-primary"
        >
          {slice.label}
        </Text>
      </View>
      <Text className="text-2xs text-secondary">
        {slice.count === 0
          ? 'nobody yet'
          : `${slice.count} ${slice.count === 1 ? 'backer' : 'backers'}`}
      </Text>
    </View>
  );
}

/** Rows shown before the list is opened, not counting your own. */
const PREVIEW = 2;

/**
 * Who is in, and how they have been going.
 *
 * The question that follows from "who is on the other side" is "are they any
 * good at this", and the group's ledger already knows. Nothing is stored: a
 * record is the ledger read a different way, and a `wins` column would be a
 * second copy of a number that can disagree with the first.
 *
 * Your own row is always there, in or not. "Not in yet" beside your own form
 * is the most useful line on the screen for as long as it is true.
 */
export function BetForm({
  people,
  leads,
  you,
  optionCount,
  entries,
  open,
}: {
  /** Everybody on a side, in the order they joined. */
  people: FormPerson[];
  /**
   * The two faces already on the card above. They go last, so the short list
   * is of people this screen has not shown yet.
   */
  leads: (string | undefined)[];
  you: { id: string; name: string; avatarUrl: string | null } | null;
  /** How many options the bet has, which decides each side's colour. */
  optionCount: number;
  /** The group's ledger rows. Empty while they are still being read. */
  entries: LedgerEntryLike[];
  /** Whether a side can still be taken. */
  open: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  if (people.length === 0 && !open) return null;

  const forms = formByUser(entries);
  const mine = people.find((person) => person.id === you?.id) ?? null;
  const others = people
    .filter((person) => person.id !== you?.id)
    .sort((a, b) => Number(leads.includes(a.id)) - Number(leads.includes(b.id)));
  const shown = expanded ? others : others.slice(0, PREVIEW);
  const hidden = others.length - shown.length;

  return (
    <View className="mt-[22px]">
      <SectionLabel>Who is in, and how they&rsquo;ve been going</SectionLabel>
      <Panel>
        {shown.map((person, i) => (
          <FormRow
            key={person.id}
            person={person}
            name={person.shortName}
            option={person}
            form={forms.get(person.id) ?? emptyForm()}
            optionCount={optionCount}
            first={i === 0}
          />
        ))}
        {you && (mine || open) && (
          <FormRow
            person={you}
            name="You"
            option={mine}
            form={forms.get(you.id) ?? emptyForm()}
            optionCount={optionCount}
            first={shown.length === 0}
          />
        )}
        {(hidden > 0 || expanded) && (
          <PressableScale
            scaleTo={0.99}
            accessibilityRole="button"
            onPress={() => {
              selectionTap();
              setExpanded((was) => !was);
            }}
            className="border-t border-divider px-3.5 py-[11px]"
          >
            <Text className="text-sm text-secondary">
              {expanded ? 'Show fewer' : `See all ${people.length}`}
            </Text>
          </PressableScale>
        )}
      </Panel>
    </View>
  );
}

function FormRow({
  person,
  name,
  option,
  form,
  optionCount,
  first,
}: {
  person: { id: string; name: string; avatarUrl: string | null };
  name: string;
  /** Null for a viewer who has not picked. */
  option: FormPerson | null;
  form: Form;
  optionCount: number;
  first: boolean;
}) {
  const scheme = useScheme();
  const streak = describeStreak(form);

  return (
    <View
      className={`flex-row items-center gap-[11px] px-3.5 py-[11px] ${
        first ? '' : 'border-t border-divider'
      }`}
    >
      <Avatar id={person.id} name={person.name} uri={person.avatarUrl} size={34} />

      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[14px] leading-[18px] text-secondary">
          <Text className="font-semibold text-primary">{name}</Text>
          {streak ? ` · ${streak}` : ''}
        </Text>
        <FormDots form={form} />
      </View>

      {option ? (
        <View
          style={{ backgroundColor: optionSoftColor(option.optionIndex, optionCount, scheme) }}
          className="max-w-[40%] rounded-full px-[9px] py-1"
        >
          <Text
            numberOfLines={1}
            style={{ color: optionColor(option.optionIndex, optionCount, scheme) }}
            className="text-2xs font-bold"
          >
            {option.optionLabel}
          </Text>
        </View>
      ) : (
        <Text className="text-2xs text-secondary">not in yet</Text>
      )}
    </View>
  );
}

/**
 * The last five, newest on the right, the way a league table prints form.
 *
 * Empty slots are drawn as pale pips rather than left out, so a short record
 * reads as a short record instead of as a different kind of row.
 */
function FormDots({ form }: { form: Form }) {
  const colors = useColors();
  const played = [...form.recent].reverse();
  const slots: (Form['recent'][number] | null)[] = [
    ...Array.from({ length: Math.max(0, FORM_LENGTH - played.length) }, () => null),
    ...played,
  ];

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        played.length === 0
          ? 'Nothing settled in this group yet'
          : `Last ${played.length}, oldest first: ${played.join(', ')}`
      }
      className="mt-1 flex-row"
      style={{ gap: 3 }}
    >
      {slots.map((result, i) => (
        <View
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: 2,
            backgroundColor:
              result === 'win'
                ? colors.sideA
                : result === 'loss'
                  ? colors.sideB
                  : colors.surface3,
          }}
        />
      ))}
    </View>
  );
}

/** What the ledger remembers about the two faces on the card above. */
export function MetBefore({
  a,
  b,
  entries,
  currentUserId,
}: {
  a: FormPerson;
  b: FormPerson;
  entries: LedgerEntryLike[];
  currentUserId: string;
}) {
  const story = describeRivalry(
    headToHead(entries, a.id, b.id),
    { name: a.shortName, you: a.id === currentUserId },
    { name: b.shortName, you: b.id === currentUserId }
  );
  if (!story) return null;

  return (
    <Panel style={{ borderRadius: 18 }} className="mt-7 p-3.5">
      <Text accessibilityRole="header" className="text-xs font-bold text-secondary">
        These two have met before
      </Text>
      <Text className="mt-[7px] text-sm leading-5 text-primary">{story}</Text>
    </Panel>
  );
}
