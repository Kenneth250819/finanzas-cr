import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { normalizeText } from '@/domain/finance';
import { AppInput } from './Input';
import { AppModal } from './AppModal';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { radius, spacing } from '@/theme/theme';

export interface SelectOption {
  label: string;
  value: string;
  subtitle?: string;
  icon?: IconName;
  color?: string;
}

interface SelectFieldProps {
  label?: string;
  value: string | null;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
  allowClear?: boolean;
  clearLabel?: string;
  onClear?: () => void;
  searchable?: boolean;
  disabled?: boolean;
}

/** Dropdown field with a bottom-sheet option list. Values are strings (use ids as text). */
export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = 'Seleccionar',
  error,
  onClear,
  clearLabel = 'Sin seleccionar',
  searchable,
  disabled = false,
}: SelectFieldProps) {
  const { colors } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => o.value === value) ?? null;
  const showSearch = searchable ?? options.length > 6;

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return options;
    return options.filter((o) => normalizeText(`${o.label} ${o.subtitle ?? ''}`).includes(q));
  }, [options, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const choose = (next: string) => {
    onChange(next);
    close();
  };

  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="label" style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <Pressable
        onPress={() => !disabled && setOpen(true)}
        style={[
          styles.field,
          {
            backgroundColor: colors.inputBg,
            borderColor: error ? colors.expense : colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        {selected?.icon ? (
          <View style={[styles.iconCircle, { backgroundColor: (selected.color ?? colors.primary) + '26' }]}>
            <Icon name={selected.icon} size={16} color={selected.color ?? colors.primary} />
          </View>
        ) : null}
        <View style={styles.flex}>
          <AppText variant="body" color={selected ? colors.text : colors.textFaint} numberOfLines={1}>
            {selected ? selected.label : placeholder}
          </AppText>
          {selected?.subtitle ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {selected.subtitle}
            </AppText>
          ) : null}
        </View>
        <Icon name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>
      {error ? (
        <AppText variant="caption" color={colors.expense} style={styles.helper}>
          {error}
        </AppText>
      ) : null}

      <AppModal visible={open} onClose={close} title={label ?? 'Seleccionar'}>
        {showSearch ? (
          <AppInput
            placeholder="Buscar..."
            value={query}
            onChangeText={setQuery}
            icon="search"
            autoCorrect={false}
          />
        ) : null}
        {onClear ? (
          <Pressable onPress={() => { onClear(); close(); }} style={[styles.option, { borderColor: colors.border }]}>
            <AppText variant="body" color={colors.textMuted}>{clearLabel}</AppText>
          </Pressable>
        ) : null}
        {filtered.length === 0 ? (
          <AppText variant="small" color={colors.textMuted} style={{ paddingVertical: spacing.lg }} align="center">
            Sin resultados
          </AppText>
        ) : null}
        {filtered.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => choose(option.value)}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: active ? colors.primarySoft : pressed ? colors.cardAlt : 'transparent',
                  borderColor: colors.border,
                },
              ]}
            >
              {option.icon ? (
                <View style={[styles.iconCircle, { backgroundColor: (option.color ?? colors.primary) + '26' }]}>
                  <Icon name={option.icon} size={16} color={option.color ?? colors.primary} />
                </View>
              ) : null}
              <View style={styles.flex}>
                <AppText variant="body" weight={active ? '700' : '400'} numberOfLines={1}>
                  {option.label}
                </AppText>
                {option.subtitle ? (
                  <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                    {option.subtitle}
                  </AppText>
                ) : null}
              </View>
              {active ? <Icon name="checkmark" size={18} color={colors.info} /> : null}
            </Pressable>
          );
        })}
        <View style={{ height: spacing.sm }} />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.md,
  },
  flex: {
    flex: 1,
  },
  label: {
    marginBottom: 6,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 50,
    gap: spacing.sm,
  },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  helper: {
    marginTop: 4,
  },
});
