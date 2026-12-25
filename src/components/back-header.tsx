import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChevronLeftIcon } from '@/components/icons';
import { ContentWidth } from '@/components/screen';
import { PressableScale } from '@/components/ui';
import { useColors } from '@/providers/theme-provider';

/**
 * The top of the bet and settle-up screens: a white disc that goes back, and
 * the group you are in.
 *
 * It holds still while the page scrolls under it. The way out is the one thing
 * on a pushed screen that must never scroll away.
 */
export function BackHeader({ label, onBack }: { label: string; onBack: () => void }) {
  const colors = useColors();

  return (
    <SafeAreaView edges={['top']} className="bg-canvas">
      <ContentWidth className="flex-row items-center gap-2.5 px-4 pb-2 pt-3">
        <PressableScale
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          scaleTo={0.92}
          style={{ width: 40, height: 40, borderRadius: 20 }}
          className="items-center justify-center border border-card-edge bg-surface"
        >
          <ChevronLeftIcon size={20} color={colors.text} />
        </PressableScale>
        <Text numberOfLines={1} className="min-w-0 flex-1 text-subhead font-semibold text-primary">
          {label}
        </Text>
      </ContentWidth>
    </SafeAreaView>
  );
}
