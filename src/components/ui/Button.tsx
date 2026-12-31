import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { radius, spacing } from '@/theme/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'warning';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  small = false,
  style,
}: ButtonProps) {
  const { colors } = useApp();
  const isDisabled = disabled || loading;

  const bg: Record<Variant, string> = {
    primary: colors.primary,
    secondary: colors.cardAlt,
    ghost: 'transparent',
    danger: colors.expense,
    success: colors.income,
    warning: colors.warning,
  };
  const fg: Record<Variant, string> = {
    primary: '#FFFFFF',
    secondary: colors.text,
    ghost: colors.info,
    danger: '#FFFFFF',
    success: '#FFFFFF',
    warning: '#111827',
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
      style={({ pressed }) => [
        styles.base,
        small ? styles.small : styles.regular,
        {
          backgroundColor: bg[variant],
          borderWidth: variant === 'secondary' ? StyleSheet.hairlineWidth : 0,
          borderColor: colors.border,
          opacity: isDisabled ? 0.5 : pressed ? 0.86 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg[variant]} size="small" />
      ) : (
        <View style={styles.content}>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg[variant]} /> : null}
          <AppText
            style={{ color: fg[variant], fontWeight: '700' }}
            variant={small ? 'small' : 'body'}
            numberOfLines={1}
          >
            {title}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  regular: {
    minHeight: 52,
    paddingHorizontal: spacing.xl,
  },
  small: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
