import type { ReactNode } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { radius, spacing } from '@/theme/theme';

interface AppInputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  icon?: IconName;
  right?: ReactNode;
  hint?: string;
}

export function AppInput({ label, error, icon, right, hint, style, multiline, ...rest }: AppInputProps) {
  const { colors } = useApp();
  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="label" style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.inputBg,
            borderColor: error ? colors.expense : colors.border,
            alignItems: multiline ? 'flex-start' : 'center',
          },
        ]}
      >
        {icon ? <Icon name={icon} size={18} color={colors.textMuted} /> : null}
        <TextInput
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.primary}
          multiline={multiline}
          style={[
            styles.input,
            { color: colors.text },
            multiline ? styles.multiline : null,
            style,
          ]}
          {...rest}
        />
        {right}
      </View>
      {error ? (
        <AppText variant="caption" color={colors.expense} style={styles.helper}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" style={styles.helper}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.md,
  },
  label: {
    marginBottom: 6,
  },
  field: {
    flexDirection: 'row',
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 50,
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: spacing.md,
  },
  multiline: {
    minHeight: 86,
    textAlignVertical: 'top',
  },
  helper: {
    marginTop: 4,
  },
});
