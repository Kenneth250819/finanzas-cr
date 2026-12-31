import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useApp } from '@/context/AppProvider';
import { formatDateLong, hoursMinutesToDate, pad2, parseISODate, todayISO, toISODate } from '@/domain/dates';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { radius, spacing } from '@/theme/theme';

interface DateFieldProps {
  label?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  mode?: 'date' | 'time';
  placeholder?: string;
  allowClear?: boolean;
  error?: string | null;
}

/** Native date/time picker field. Date values are "YYYY-MM-DD"; time values are "HH:mm". */
export function DateField({
  label,
  value,
  onChange,
  mode = 'date',
  placeholder,
  allowClear = false,
  error,
}: DateFieldProps) {
  const { colors } = useApp();
  const [show, setShow] = useState(false);

  const pickerValue = mode === 'time' ? hoursMinutesToDate(value || '09:00') : parseISODate(value || todayISO());

  const onPicked = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS !== 'ios') setShow(false);
    if (event.type === 'set' && date) {
      if (mode === 'time') onChange(`${pad2(date.getHours())}:${pad2(date.getMinutes())}`);
      else onChange(toISODate(date));
    } else if (event.type === 'dismissed') {
      setShow(false);
    }
  };

  const display = value ? (mode === 'time' ? value : formatDateLong(value)) : placeholder ?? (mode === 'time' ? 'Agregar hora' : 'Seleccionar fecha');

  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="label" style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <View style={styles.row}>
        <Pressable
          onPress={() => setShow(true)}
          style={[
            styles.field,
            { backgroundColor: colors.inputBg, borderColor: error ? colors.expense : colors.border },
          ]}
        >
          <Icon name={(mode === 'time' ? 'time' : 'calendar') as IconName} size={18} color={colors.textMuted} />
          <AppText variant="body" color={value ? colors.text : colors.textFaint} numberOfLines={1} style={styles.flex}>
            {display}
          </AppText>
        </Pressable>
        {allowClear && value ? (
          <Pressable
            onPress={() => onChange(null)}
            hitSlop={8}
            style={[styles.clear, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <Icon name="close" size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" color={colors.expense} style={styles.helper}>
          {error}
        </AppText>
      ) : null}
      {show ? (
        <DateTimePicker
          value={pickerValue}
          mode={mode}
          is24Hour
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onPicked}
        />
      ) : null}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  clear: {
    width: 42,
    height: 50,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helper: {
    marginTop: 4,
  },
});
