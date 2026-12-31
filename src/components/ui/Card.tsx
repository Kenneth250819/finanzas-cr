import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { cardShadow, radius, spacing } from '@/theme/theme';

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
}

export function Card({ children, style, onPress, padded = true }: CardProps) {
  const { colors, mode } = useApp();
  const base: StyleProp<ViewStyle> = [
    {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: padded ? spacing.lg : 0,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    cardShadow(mode),
    style,
  ];

  if (!onPress) return <View style={base}>{children}</View>;

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [base, pressed && { opacity: 0.86 }]}
    >
      {children}
    </Pressable>
  );
}
