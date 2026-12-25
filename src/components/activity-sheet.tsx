import { useRouter } from 'expo-router';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckIcon, ChevronRightIcon, ClockIcon, TrophyIcon } from '@/components/icons';
import { Avatar, Panel, PressableScale, SectionLabel, tap } from '@/components/ui';
import type { ActivityLine } from '@/lib/activity';
import type { AttentionKind } from '@/lib/attention';
import { formatCloses, formatRelativeShort } from '@/lib/format';
import { useColors } from '@/providers/theme-provider';

/** One bet that needs you, and what it needs. */
export interface WaitingBet {
  id: string;
  title: string;
  groupName: string | null;
  closeAt: string | null;
  kind: AttentionKind;
}

/**
 * What the bell opens: the bets waiting on you, then what your friends have
 * been doing.
 *
 * The order is the point. The first list is the reason the bell has a dot on
 * it, and every row in it goes straight to the bet, so clearing the dot is a
 * tap per bet rather than a scroll through the feed looking for them.
 */
export function ActivitySheet({
  open,
  waiting,
  recent,
  onClose,
}: {
  open: boolean;
  waiting: WaitingBet[];
  recent: ActivityLine[];
  onClose: () => void;
}) {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  function go(betId: string) {
    tap();
    // Closed first: a modal left up over a pushed screen covers it on iOS.
    onClose();
    router.push({ pathname: '/bet/[id]', params: { id: betId } });
  }

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <View className="flex-1 justify-end bg-scrim">
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        />
        <View
          style={{ maxHeight: '78%', borderTopLeftRadius: 28, borderTopRightRadius: 28 }}
          className="border-t border-card-edge bg-canvas pt-3"
        >
          <View className="mb-4 h-1 w-9 self-center rounded-full bg-hairline-strong" />
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            }}
          >
            <SectionLabel>Waiting on you</SectionLabel>
            <Panel>
              {waiting.length === 0 ? (
                <View className="flex-row items-center gap-[11px] px-3.5 py-[13px]">
                  <View className="h-[30px] w-[30px] items-center justify-center rounded-[10px] bg-positive-soft">
                    <CheckIcon size={16} color={colors.positive} />
                  </View>
                  <Text className="flex-1 text-[14px] leading-5 text-primary">
                    Nothing. You have answered every bet that is open to you.
                  </Text>
                </View>
              ) : (
                waiting.map((bet, i) => {
                  const closes = formatCloses(bet.closeAt);
                  const ask =
                    bet.kind === 'call' ? 'Call who won' : closes ? `Pick a side, ${closes}` : 'Pick a side';
                  return (
                    <PressableScale
                      key={bet.id}
                      scaleTo={0.99}
                      accessibilityRole="button"
                      accessibilityLabel={`${bet.title}. ${ask}.`}
                      onPress={() => go(bet.id)}
                      className={`flex-row items-center gap-[11px] px-3.5 py-[11px] ${
                        i === 0 ? '' : 'border-t border-divider'
                      }`}
                    >
                      <View
                        className={`h-[30px] w-[30px] items-center justify-center rounded-[10px] ${
                          bet.kind === 'call' ? 'bg-accent-soft' : 'bg-negative-soft'
                        }`}
                      >
                        {bet.kind === 'call' ? (
                          <TrophyIcon size={16} color={colors.accent} />
                        ) : (
                          <ClockIcon size={16} color={colors.negative} />
                        )}
                      </View>
                      <View className="min-w-0 flex-1">
                        <Text numberOfLines={1} className="text-[14px] font-semibold text-primary">
                          {bet.title}
                        </Text>
                        <Text numberOfLines={1} className="mt-px text-xs text-secondary">
                          {bet.groupName ? `${ask} · ${bet.groupName}` : ask}
                        </Text>
                      </View>
                      <ChevronRightIcon size={15} color={colors.textTertiary} />
                    </PressableScale>
                  );
                })
              )}
            </Panel>

            {recent.length > 0 && (
              <>
                <SectionLabel className="mt-[22px]">Lately</SectionLabel>
                <Panel>
                  {recent.map((line, i) => (
                    <PressableScale
                      key={line.key}
                      scaleTo={0.99}
                      accessibilityRole="button"
                      onPress={() => go(line.betId)}
                      className={`flex-row items-center gap-[11px] px-3.5 py-[11px] ${
                        i === 0 ? '' : 'border-t border-divider'
                      }`}
                    >
                      <Avatar id={line.userId} name={line.name} uri={line.avatarUrl} size={34} />
                      <Text
                        numberOfLines={2}
                        className="min-w-0 flex-1 text-sm leading-[18px] text-secondary"
                      >
                        <Text className="font-semibold text-primary">{line.name}</Text>
                        {line.kind === 'posted' ? ' posted ' : ' picked a side on '}
                        {line.title}
                      </Text>
                      <Text className="text-2xs text-secondary">
                        {formatRelativeShort(line.at)}
                      </Text>
                    </PressableScale>
                  ))}
                </Panel>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
