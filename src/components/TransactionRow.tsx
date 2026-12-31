import { Pressable, StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { formatDateShort } from '@/domain/dates';
import { formatMoney, type Currency } from '@/domain/money';
import type { TransactionRow as TransactionData } from '@/db/types';
import type { Palette } from '@/theme/theme';
import { radius, spacing } from '@/theme/theme';
import { AppText } from './ui/AppText';
import { Icon, type IconName } from './ui/Icon';

export interface TxVisual {
  icon: IconName;
  color: string;
  title: string;
  amountText: string;
  amountColor: string;
}

/** Visual representation of any movement type. Shared by lists and the dashboard. */
export function getTxVisual(tx: TransactionData, colors: Palette): TxVisual {
  const money = (amount: number, currency: Currency) => formatMoney(amount, currency);
  switch (tx.type) {
    case 'income':
      return {
        icon: (tx.category_icon as IconName | null) ?? 'arrow-down',
        color: colors.income,
        title: tx.category_name ?? 'Ingreso',
        amountText: `+${money(tx.amount, tx.currency)}`,
        amountColor: colors.income,
      };
    case 'expense':
      return {
        icon: (tx.category_icon as IconName | null) ?? 'arrow-up',
        color: tx.category_color ?? colors.expense,
        title: tx.category_name ?? 'Gasto',
        amountText: `-${money(tx.amount, tx.currency)}`,
        amountColor: colors.expense,
      };
    case 'transfer':
      return {
        icon: 'swap-horizontal',
        color: colors.info,
        title: 'Transferencia',
        amountText: `-${money(tx.amount, tx.currency)}`,
        amountColor: colors.info,
      };
    case 'loan_out':
      return {
        icon: 'hand-left',
        color: colors.info,
        title: `Préstamo a ${tx.person_name ?? 'persona'}`,
        amountText: `-${money(tx.amount, tx.currency)}`,
        amountColor: colors.info,
      };
    case 'loan_in':
      return {
        icon: 'hand-right',
        color: colors.warning,
        title: `Préstamo de ${tx.person_name ?? 'persona'}`,
        amountText: `+${money(tx.amount, tx.currency)}`,
        amountColor: colors.warning,
      };
    case 'payment_in':
      return {
        icon: 'arrow-undo',
        color: colors.income,
        title: `Abono de ${tx.person_name ?? 'persona'}`,
        amountText: `+${money(tx.amount, tx.currency)}`,
        amountColor: colors.income,
      };
    case 'payment_out':
      return {
        icon: 'arrow-redo',
        color: colors.warning,
        title: `Abono a ${tx.person_name ?? 'persona'}`,
        amountText: `-${money(tx.amount, tx.currency)}`,
        amountColor: colors.warning,
      };
    default:
      return {
        icon: 'receipt',
        color: colors.textMuted,
        title: 'Movimiento',
        amountText: money(tx.amount, tx.currency),
        amountColor: colors.text,
      };
  }
}

interface TransactionRowProps {
  tx: TransactionData;
  onPress?: () => void;
  showDate?: boolean;
  showBorder?: boolean;
}

export function TransactionRow({ tx, onPress, showDate = true, showBorder = false }: TransactionRowProps) {
  const { colors } = useApp();
  const visual = getTxVisual(tx, colors);

  const subtitleParts: string[] = [];
  if (tx.description) subtitleParts.push(tx.description);
  if (tx.type === 'transfer') {
    subtitleParts.push(`${tx.account_name ?? 'Cuenta'} → ${tx.to_account_name ?? 'Cuenta'}`);
  } else if (tx.account_name) {
    subtitleParts.push(tx.account_name);
  }

  const dateText = showDate ? `${formatDateShort(tx.date)}${tx.time ? ` · ${tx.time}` : ''}` : '';

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.row,
        showBorder && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
        pressed && { opacity: 0.75 },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: visual.color + '26' }]}>
        <Icon name={visual.icon} size={20} color={visual.color} />
      </View>
      <View style={styles.middle}>
        <AppText variant="body" weight="600" numberOfLines={1}>
          {visual.title}
        </AppText>
        {subtitleParts.length > 0 ? (
          <AppText variant="small" color={colors.textMuted} numberOfLines={1}>
            {subtitleParts.join(' · ')}
          </AppText>
        ) : null}
      </View>
      <View style={styles.right}>
        <AppText variant="body" weight="700" color={visual.amountColor} numberOfLines={1} adjustsFontSizeToFit>
          {visual.amountText}
        </AppText>
        {dateText ? (
          <AppText variant="caption" color={colors.textFaint} numberOfLines={1}>
            {dateText}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  middle: {
    flex: 1,
    gap: 2,
  },
  right: {
    alignItems: 'flex-end',
    gap: 2,
    maxWidth: '42%',
  },
});
