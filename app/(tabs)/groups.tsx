import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from '@/components/animated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GroupChip, GroupCover } from '@/components/group-cover';
import { GroupsIcon, KeyIcon, PlusIcon, SwordsIcon } from '@/components/icons';
import { ContentWidth, Screen } from '@/components/screen';
import { GroupListSkeleton } from '@/components/skeletons';
import {
  Avatar,
  ErrorNotice,
  Money,
  Panel,
  PressableScale,
  SectionLabel,
  selectionTap,
} from '@/components/ui';
import { useAsync } from '@/hooks/use-async';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTabBarInset } from '@/hooks/use-tab-bar-inset';
import { formatAge, ordinal } from '@/lib/format';
import { firstNameOf } from '@/lib/names';
import {
  clearedThisMonth,
  describeGroup,
  EMPTY_SUMMARY,
  opponentIn,
  type GroupSummary,
} from '@/lib/group-summary';
import { fetchGroupSummaries, fetchMyGroups, type GroupWithMembers } from '@/lib/queries';
import { useAuth } from '@/providers/auth-provider';
import { useColors } from '@/providers/theme-provider';
import { motion } from '@/theme';

/** The board's tile. Tall enough that the artwork reads as a picture. */
const TILE_HEIGHT = 168;
const TILE_GAP = 10;

/**
 * The Groups tab: covers two across, then the people you bet against one on
 * one, then what got paid off this month.
 *
 * The three things you can make here — a group, a challenge, a way in with a
 * code — live behind the one button at the top right.
 */
export default function GroupsScreen() {
  const { session } = useAuth();
  const colors = useColors();
  const userId = session?.user.id ?? '';
  const router = useRouter();
  const tabInset = useTabBarInset();
  // Where the button actually is on screen, measured when it is pressed. The
  // menu hangs off this rather than off the top of the window, so the button
  // stays put and the card opens underneath it — which is what makes the two
  // read as one control rather than as a screen that jumped.
  const createRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const groups = useAsync(fetchMyGroups, [userId]);
  // Every tile's figures in one read, and never blocking the tiles: the covers
  // and the names are the screen, and the counts settle in underneath them.
  const summaries = useAsync(() => fetchGroupSummaries(userId), [userId]);
  const { reload: reloadGroups } = groups;
  const { reload: reloadSummaries } = summaries;

  const refresh = useCallback(() => {
    void reloadGroups({ silent: true });
    void reloadSummaries({ silent: true });
  }, [reloadGroups, reloadSummaries]);

  // Reload on focus so a group created in the modal appears straight away.
  useFocusEffect(refresh);

  const all = groups.data ?? [];
  // Two lists off one read. A duel *is* a group — same table, same policies,
  // same balances — so it needs no second query, only its own heading.
  const rooms = all.filter((group) => group.kind !== 'duel');
  const duels = all.filter((group) => group.kind === 'duel');

  const cleared = useMemo(() => {
    const byId = new Map((groups.data ?? []).map((group) => [group.id, group]));
    return clearedThisMonth(summaries.data ?? new Map()).flatMap(({ groupId, at }) => {
      const group = byId.get(groupId);
      return group ? [{ group, at }] : [];
    });
  }, [groups.data, summaries.data]);

  const go = (path: '/group/create' | '/challenge' | '/group/join') => {
    setAnchor(null);
    router.push(path);
  };

  return (
    <Screen>
      <SafeAreaView edges={['top']} className="flex-1">
        <ScrollView
          contentContainerStyle={{ paddingBottom: tabInset }}
          refreshControl={
            <RefreshControl
              refreshing={groups.refreshing}
              onRefresh={() => {
                void groups.reload();
                void reloadSummaries({ silent: true });
              }}
              tintColor={colors.textTertiary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <ContentWidth className="px-4">
            <View className="mb-4 mt-5 flex-row items-center justify-between">
              <Text
                accessibilityRole="header"
                className="text-[26px] font-bold leading-[32px] tracking-[-0.52px] text-primary"
              >
                Your groups
              </Text>
              <View ref={createRef} collapsable={false}>
                <CreateButton
                  label="Create something"
                  onPress={() => {
                    selectionTap();
                    createRef.current?.measureInWindow((x, y, width, height) =>
                      setAnchor({ x, y, width, height })
                    );
                  }}
                />
              </View>
            </View>

            {groups.error && <ErrorNotice message={groups.error} />}

            {groups.loading ? (
              <GroupListSkeleton />
            ) : all.length === 0 ? (
              <FirstRun />
            ) : (
              <>
                <View className="-mx-[5px] flex-row flex-wrap" style={{ rowGap: TILE_GAP }}>
                  {rooms.map((group, i) => (
                    <GroupTile
                      key={group.id}
                      group={group}
                      summary={summaries.data?.get(group.id) ?? EMPTY_SUMMARY}
                      index={i}
                    />
                  ))}
                </View>

                <SectionLabel className={rooms.length > 0 ? 'mt-[22px]' : ''}>
                  One on one
                </SectionLabel>
                {/* Out past the gutter, so a card can leave the screen instead
                    of stopping short of the edge it scrolls under. */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  className="-mx-4"
                  contentContainerStyle={{ paddingHorizontal: 16, gap: TILE_GAP }}
                >
                  {duels.map((group) => (
                    <DuelCard
                      key={group.id}
                      group={group}
                      balance={summaries.data?.get(group.id)?.mine ?? null}
                      currentUserId={userId}
                    />
                  ))}
                  <ChallengeCard onPress={() => router.push('/challenge')} />
                </ScrollView>

                {cleared.length > 0 && (
                  <>
                    <SectionLabel className="mt-[22px]">Settled this month</SectionLabel>
                    <Panel>
                      {cleared.map(({ group, at }, i) => (
                        <ClearedRow
                          key={group.id}
                          group={group}
                          at={at}
                          currentUserId={userId}
                          first={i === 0}
                        />
                      ))}
                    </Panel>
                  </>
                )}
              </>
            )}
          </ContentWidth>
        </ScrollView>
      </SafeAreaView>

      <CreateMenu anchor={anchor} onClose={() => setAnchor(null)} onPick={go} />
    </Screen>
  );
}

/**
 * The one solid blue disc on the screen. `open` turns the plus into a close,
 * which is what it becomes while the menu it opened is up.
 */
function CreateButton({
  label,
  open = false,
  onPress,
}: {
  label: string;
  open?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      scaleTo={0.92}
      style={{ width: 42, height: 42, borderRadius: 21 }}
      className="items-center justify-center bg-accent"
    >
      <View style={{ transform: [{ rotate: open ? '45deg' : '0deg' }] }}>
        <PlusIcon size={22} strokeWidth={2.2} color={colors.accentInk} />
      </View>
    </PressableScale>
  );
}

/** Where the button sits on screen, in window coordinates. */
interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The three things the button makes, as three names.
 *
 * **It hangs off the button, not off the window.** The menu is placed from the
 * button's measured rect and the button is redrawn at exactly that rect, so the
 * plus turns into a close where it already was and the card unrolls beneath it.
 */
function CreateMenu({
  anchor,
  onClose,
  onPick,
}: {
  /** Null while closed: there is nothing to hang the menu off yet. */
  anchor: Anchor | null;
  onClose: () => void;
  onPick: (path: '/group/create' | '/challenge' | '/group/join') => void;
}) {
  const colors = useColors();
  const { width: windowWidth } = useWindowDimensions();
  const items = [
    { label: 'New group', Icon: GroupsIcon, path: '/group/create' as const },
    { label: 'Challenge one person', Icon: SwordsIcon, path: '/challenge' as const },
    { label: 'Join with a code', Icon: KeyIcon, path: '/group/join' as const },
  ];

  return (
    <Modal
      visible={anchor !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable className="flex-1 bg-scrim" onPress={onClose} accessibilityLabel="Close">
        {anchor && (
          <>
            {/* The same button, in the same place, now a close. */}
            <View style={{ position: 'absolute', left: anchor.x, top: anchor.y }}>
              <CreateButton label="Close" open onPress={onClose} />
            </View>

            {/* Right-aligned to the button, so the card and the button share an
                edge however wide the screen is. */}
            <View
              style={{
                position: 'absolute',
                top: anchor.y + anchor.height + 10,
                right: Math.max(0, windowWidth - (anchor.x + anchor.width)),
              }}
              // 236: "Challenge one person" ellipsised at 206, and a menu that
              // truncates one of three choices is worse than a wider card.
              className="w-[236px] overflow-hidden rounded-3xl border border-card-edge bg-surface"
            >
              {items.map((item, i) => (
                <PressableScale
                  key={item.label}
                  accessibilityRole="button"
                  onPress={() => onPick(item.path)}
                  className={`h-[52px] flex-row items-center gap-3 px-4 ${
                    i > 0 ? 'border-t border-divider' : ''
                  }`}
                >
                  <View className="h-[30px] w-[30px] items-center justify-center rounded-[10px] bg-accent-soft">
                    <item.Icon size={17} color={colors.accent} />
                  </View>
                  <Text
                    numberOfLines={1}
                    className="flex-1 text-subhead font-semibold text-primary"
                  >
                    {item.label}
                  </Text>
                </PressableScale>
              ))}
            </View>
          </>
        )}
      </Pressable>
    </Modal>
  );
}

/**
 * One group, as a cover.
 *
 * The whole tile is the link and nothing pressable sits inside it. A pressable
 * inside a `Link` fires both the press and the browser's own anchor navigation
 * on the web (CLAUDE.md §4, gotcha 5).
 */
function GroupTile({
  group,
  summary,
  index,
}: {
  group: GroupWithMembers;
  summary: GroupSummary;
  index: number;
}) {
  const reduced = useReducedMotion();
  const line = describeGroup(group.members.length, summary);

  return (
    <Animated.View
      entering={
        reduced
          ? FadeIn.duration(motion.duration.fast)
          : FadeInDown.delay(Math.min(index, 6) * motion.stagger).duration(motion.duration.base)
      }
      className="w-1/2 px-[5px]"
    >
      <Link href={{ pathname: '/group/[id]', params: { id: group.id } }} asChild>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${group.name}. ${line.replace(' · ', ', ')}`}
          style={{ height: TILE_HEIGHT }}
        >
          <GroupCover id={group.id} avatarUrl={group.avatar_url}>
            <View className="absolute inset-x-0 bottom-0 p-[13px]">
              <Text
                numberOfLines={2}
                className="text-callout font-bold leading-[19px] text-on-media"
              >
                {group.name}
              </Text>
              <Text numberOfLines={1} className="mt-1 text-xs text-on-media-soft">
                {line}
              </Text>
            </View>
          </GroupCover>
        </PressableScale>
      </Link>
    </Animated.View>
  );
}

/** One challenge: a face, a name and the running total between you. */
function DuelCard({
  group,
  balance,
  currentUserId,
}: {
  group: GroupWithMembers;
  /** Null until the summaries land. */
  balance: number | null;
  currentUserId: string;
}) {
  const opponent = opponentIn(group, currentUserId);
  const name = opponent?.display_name ?? group.name;

  return (
    <Link href={{ pathname: '/group/[id]', params: { id: group.id } }} asChild>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Challenge with ${name}`}
        style={{ width: 108, borderRadius: 18 }}
        className="border border-card-edge bg-surface px-3 py-[13px]"
      >
        <Avatar
          id={opponent?.id ?? group.id}
          name={name}
          uri={opponent?.avatar_url}
          size={36}
        />
        <Text numberOfLines={1} className="mt-[9px] text-[14px] font-bold text-primary">
          {firstNameOf(name)}
        </Text>
        <View className="mt-0.5 h-4 justify-center">
          {balance === null ? null : balance === 0 ? (
            <Text className="text-xs font-bold text-secondary">Square</Text>
          ) : (
            <Money
              agorot={balance}
              currency={group.currency}
              size="sm"
              sign
              className="text-xs"
            />
          )}
        </View>
      </PressableScale>
    </Link>
  );
}

/** The last card in the strip, and the only one when there are no duels yet. */
function ChallengeCard({ onPress }: { onPress: () => void }) {
  const colors = useColors();

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Challenge somebody by handle"
      onPress={onPress}
      style={{
        width: 108,
        borderRadius: 18,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.hairlineStrong,
        backgroundColor: colors.surface,
      }}
      className="px-3 py-[13px]"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-surface2">
        <PlusIcon size={18} strokeWidth={2.2} color={colors.accent} />
      </View>
      <Text numberOfLines={1} className="mt-[9px] text-[14px] font-bold text-accent">
        Challenge
      </Text>
      <Text numberOfLines={1} className="mt-0.5 text-xs text-secondary">
        by handle
      </Text>
    </PressableScale>
  );
}

/** A group whose books came back to zero, and the day they did. */
function ClearedRow({
  group,
  at,
  currentUserId,
  first,
}: {
  group: GroupWithMembers;
  at: string;
  currentUserId: string;
  first: boolean;
}) {
  const opponent = opponentIn(group, currentUserId);
  const name = opponent ? `You and ${firstNameOf(opponent.display_name)}` : group.name;
  const on = `cleared on the ${ordinal(new Date(at).getDate())}`;

  return (
    <Link href={{ pathname: '/group/[id]', params: { id: group.id } }} asChild>
      <PressableScale
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={`${name} ${on}`}
        className={`flex-row items-center gap-[11px] py-2.5 pl-2.5 pr-3.5 ${
          first ? '' : 'border-t border-divider'
        }`}
      >
        {opponent ? (
          <Avatar
            id={opponent.id}
            name={opponent.display_name}
            uri={opponent.avatar_url}
            size={38}
          />
        ) : (
          <GroupChip id={group.id} avatarUrl={group.avatar_url} />
        )}
        <Text numberOfLines={1} className="min-w-0 flex-1 text-sm text-secondary">
          <Text className="font-semibold text-primary">{name}</Text> {on}
        </Text>
        <Text className="text-2xs text-secondary">{formatAge(at)}</Text>
      </PressableScale>
    </Link>
  );
}

/** A first-run screen, not a null state: this says what a group is for. */
function FirstRun() {
  const colors = useColors();

  return (
    <View className="mt-2 rounded-3xl border border-hairline-strong bg-surface p-6">
      <View className="mb-5 h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft">
        <GroupsIcon size={26} color={colors.accent} />
      </View>
      <Text className="text-xl font-bold text-primary">Start with a group</Text>
      <Text className="mt-2 text-callout leading-5 text-secondary">
        A group is the people you bet against — a football chat, your flat, the five of you who
        argue about everything. Bets only ever go to a group you are in.
      </Text>

      <View className="mt-6 gap-3">
        <HowItWorks
          step="1"
          title="Make a group and share the code"
          body="Six characters. They tap Join and type it in."
        />
        <HowItWorks
          step="2"
          title="Post a bet with two sides"
          body="Set one amount for the whole thing. It doesn't grow as people join."
        />
        <HowItWorks
          step="3"
          title="Call it, and settle up between yourselves"
          body="Betta keeps the running total for everyone in the group."
        />
      </View>
    </View>
  );
}

/** One numbered step of the first-run explainer. */
function HowItWorks({ step, title, body }: { step: string; title: string; body: string }) {
  return (
    <View className="flex-row gap-3">
      <View className="h-6 w-6 items-center justify-center rounded-full bg-surface3">
        <Text className="text-xs font-semibold text-secondary">{step}</Text>
      </View>
      <View className="flex-1">
        <Text className="text-subhead font-semibold text-primary">{title}</Text>
        <Text className="mt-0.5 text-sm leading-[18px] text-secondary">{body}</Text>
      </View>
    </View>
  );
}
