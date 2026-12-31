import { Text, type TextProps, type TextStyle } from 'react-native';
import { useApp } from '@/context/AppProvider';

type Variant = 'display' | 'title' | 'subtitle' | 'body' | 'small' | 'caption' | 'label' | 'amount';

interface AppTextProps extends TextProps {
  variant?: Variant;
  color?: string;
  weight?: TextStyle['fontWeight'];
  align?: TextStyle['textAlign'];
}

const variantStyle: Record<Variant, TextStyle> = {
  display: { fontSize: 32, fontWeight: '800', letterSpacing: -0.6 },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  subtitle: { fontSize: 17, fontWeight: '600', letterSpacing: -0.1 },
  body: { fontSize: 15, fontWeight: '400' },
  small: { fontSize: 13, fontWeight: '400' },
  caption: { fontSize: 11, fontWeight: '500', letterSpacing: 0.3 },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  amount: { fontSize: 24, fontWeight: '700', letterSpacing: -0.3 },
};

export function AppText({ variant = 'body', color, weight, align, style, ...rest }: AppTextProps) {
  const { colors } = useApp();
  const defaultColor = variant === 'caption' || variant === 'label' ? colors.textMuted : colors.text;
  return (
    <Text
      {...rest}
      style={[
        variantStyle[variant],
        { color: color ?? defaultColor },
        weight ? { fontWeight: weight } : null,
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}
