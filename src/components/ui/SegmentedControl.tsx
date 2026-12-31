import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { radius, spacing } from '@/theme/theme';

export interface SegmentOption<T extends string | number> {
  label: string;
  value: T;
  icon?: IconName;
  color?: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string | number>({ options, value, onChange, style }: SegmentedControlProps<T>) {
  const { colors } = useApp();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.cardAlt, borderColor: colors.border }, style]}>
      {options.map((option) => {
        const active = option.value === value;
        const activeColor = option.color ?? colors.primary;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            style={[styles.item, active && { backgroundColor: activeColor }]}
          >
            {option.icon ? (
              <Icon name={option.icon} size={15} color={active ? '#FFFFFF' : colors.textMuted} />
            ) : null}
            <AppText
              variant="small"
              weight="700"
              color={active ? '#FFFFFF' : colors.textMuted}
              numberOfLines={1}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    gap: 4,
  },
  item: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
});
