import { Pressable, StyleSheet } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { radius, spacing } from '@/theme/theme';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  color?: string;
}

export function Chip({ label, selected = false, onPress, icon, color }: ChipProps) {
  const { colors } = useApp();
  const activeColor = color ?? colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? activeColor : colors.cardAlt,
          borderColor: selected ? activeColor : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={14} color={selected ? '#FFFFFF' : colors.textMuted} /> : null}
      <AppText variant="small" weight="600" color={selected ? '#FFFFFF' : colors.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
