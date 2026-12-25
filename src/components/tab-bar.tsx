import { LinearGradient } from 'expo-linear-gradient';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Animated, { useAnimatedStyle, useSharedValue, withSpring } from '@/components/animated';
import { GroupsIcon, HomeIcon, ProfileIcon, type IconProps } from '@/components/icons';
import { Glass } from '@/components/screen';
import { selectionTap } from '@/components/ui';
import { useAttentionCount } from '@/lib/attention-store';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { TAB_BAR_HEIGHT } from '@/hooks/use-tab-bar-inset';
import { useColors } from '@/providers/theme-provider';
import { motion } from '@/theme';

/** The three destinations, in bar order. Route names, as the navigator has them. */
export type TabName = 'index' | 'groups' | 'profile';

export const TABS: {
  name: TabName;
  label: string;
  /** Where `router.navigate` has to go to reach it from outside the navigator. */
  href: '/' | '/groups' | '/profile';
  Icon: (props: IconProps) => React.ReactElement;
}[] = [
  { name: 'index', label: 'Feed', href: '/', Icon: HomeIcon },
  { name: 'groups', label: 'Groups', href: '/groups', Icon: GroupsIcon },
  { name: 'profile', label: 'You', href: '/profile', Icon: ProfileIcon },
];

/**
 * The floating bar, on its own.
 *
 * It is a component rather than part of the tabs layout because the group
 * screen keeps it too, with the tab you came from still lit. The bet and
 * settle-up screens do not: each is one job with a back button, and the bar
 * would sit over the thing you came to do.
 */
export function FloatingTabBar({
  active,
  onSelect,
}: {
  active: TabName;
  onSelect: (tab: (typeof TABS)[number]) => void;
}) {
  const insets = useSafeAreaInsets();
  const waiting = useAttentionCount();

  return (
    <View
      pointerEvents="box-none"
      style={{ paddingBottom: Math.max(insets.bottom, 16) }}
      className="absolute inset-x-0 bottom-0 items-center px-4"
    >
      {/* The fade belongs to the bar, not to the screen.
          It used to be a separate export that each screen mounted for itself,
          and only the two pushed screens ever did — so on the three tabs the
          last row of a list simply ended underneath the blur. Drawing it here
          means every screen that has the bar has the fade, and none of them
          has to remember. */}
      <TabBarScrim />

      {/* No drop shadow, as drawn. The bar reads as floating from the blur,
          the lit `chrome-edge` and the fade above it — and a black shadow at
          28px is invisible against the dark canvas while printing a grey
          smudge around the bar on the light one, which is the one scheme
          where it was doing anything at all. */}
      <Glass
        intensity={Platform.OS === 'web' ? 24 : 60}
        // Radius in `style` with the height, so one object describes the box.
        // The width is capped at the app's content measure: a bar the full
        // width of a tablet puts its three icons a hand-span apart.
        style={{ height: TAB_BAR_HEIGHT, borderRadius: 22, width: '100%', maxWidth: 528 }}
        className="flex-row items-center justify-around px-2"
      >
        {TABS.map((tab) => (
          <TabButton
            key={tab.name}
            label={tab.label}
            Icon={tab.Icon}
            focused={tab.name === active}
            // Only the feed carries one, and only while you are elsewhere: a
            // badge on the tab you are looking at counts things already on
            // screen, which reads as the app talking to itself.
            badge={tab.name === 'index' && tab.name !== active ? waiting : 0}
            onPress={() => {
              if (tab.name === active) return;
              selectionTap();
              onSelect(tab);
            }}
          />
        ))}
      </Glass>
    </View>
  );
}

/**
 * The fade the two detail screens put behind the bar.
 *
 * Content scrolls under floating chrome rather than stopping short of it, and
 * without this the last line of a bet ends up half-legible behind the blur.
 * `rgba()` stops rather than an eight-digit hex, which does not reliably reach
 * zero and leaves a seam.
 */
function TabBarScrim() {
  const colors = useColors();

  return (
    <LinearGradient
      colors={['rgba(0,0,0,0)', colors.canvas]}
      locations={[0, 0.72]}
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 110 }}
    />
  );
}

/**
 * Icon only — no caption. Three destinations whose glyphs are already
 * unambiguous do not need labels, and dropping them lets the bar shrink to
 * something closer to a control than a strip. The label survives as the
 * accessibility name, which is the only place it was doing real work.
 *
 * The tab you are on is the accent and nothing more. It used to be a pill
 * filled with the mark's ramp, which made the bar the loudest thing on every
 * screen it floats over.
 */
function TabButton({
  label,
  Icon,
  focused,
  onPress,
  badge = 0,
}: {
  label: string;
  Icon: (props: IconProps) => React.ReactElement;
  focused: boolean;
  onPress: () => void;
  /** How many things are waiting behind this tab. 0 draws nothing. */
  badge?: number;
}) {
  const colors = useColors();
  const reduced = useReducedMotion();
  const press = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  return (
    <Animated.View style={animated}>
      <View
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        // react-native-web maps `accessibilityState` for most roles but does
        // not emit `aria-selected` for a plain View, so a screen reader on the
        // web could not tell which tab was current. The ARIA prop is
        // understood on all three platforms.
        aria-selected={focused}
        accessibilityLabel={
          badge > 0 ? `${label}, ${badge} waiting on you` : label
        }
        // Responder handlers rather than a Pressable: the highlight has to
        // land on touch-down, before the navigation on release.
        onStartShouldSetResponder={() => true}
        onResponderGrant={() => {
          press.value = reduced ? 1 : withSpring(0.9, motion.press);
        }}
        onResponderRelease={() => {
          press.value = withSpring(1, motion.press);
          onPress();
        }}
        onResponderTerminate={() => {
          press.value = withSpring(1, motion.press);
        }}
        className="h-[46px] w-[72px] items-center justify-center"
      >
        <View>
          <Icon size={24} color={focused ? colors.accent : colors.textSecondary} />
          {/* A dot, not a number. The bell on the feed opens the list itself;
              here it only has to say "there is something". A
              numeral at this size is a two-character label on a 24pt glyph,
              which is unreadable and makes the bar look like a dashboard.

              Positioned over the glyph's own box rather than the button's, so
              it sits on the icon at any tab width. */}
          {badge > 0 && (
            <View
              pointerEvents="none"
              // `brand`, not `accent`. Spring Mint is what this app paints
              // status and selection with — the live dot, the open badge — and
              // blue is what it paints actions with. "There is something
              // waiting behind this tab" is status; the tab itself is the
              // action, and it is already the thing you press.
              className="absolute -right-0.5 -top-px h-2 w-2 rounded-full bg-brand"
            />
          )}
        </View>
      </View>
    </Animated.View>
  );
}
