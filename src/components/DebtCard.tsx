import { StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { formatDateLong } from '@/domain/dates';
import { DEBT_STATUS_LABELS, type DebtStatus } from '@/domain/finance';
import { formatMoney } from '@/domain/money';
import type { DebtWithDetails } from '@/db/types';
import type { Palette } from '@/theme/theme';
import { spacing } from '@/theme/theme';
import { AppText } from './ui/AppText';
import { Card } from './ui/Card';
import { ProgressBar } from './ui/ProgressBar';

export function debtStatusColor(status: DebtStatus, colors: Palette): string {
  switch (status) {
    case 'paid':
      return colors.income;
    case 'overdue':
      return colors.expense;
    case 'partial':
      return colors.warning;
    default:
      return colors.info;
  }
}

export function initials(name: string): string {
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function StatusBadge({ status }: { status: DebtStatus }) {
  const { colors } = useApp();
  const color = debtStatusColor(status, colors);
  return (
    <View style={[styles.badge, { backgroundColor: color + '24' }]}>
      <AppText variant="caption" weight="700" color={color}>
        {DEBT_STATUS_LABELS[status]}
      </AppText>
    </View>
  );
}

interface DebtCardProps {
  debt: DebtWithDetails;
  onPress: () => void;
}

export function DebtCard({ debt, onPress }: DebtCardProps) {
  const { colors } = useApp();
  const status = debt.effective_status;
  const color = debtStatusColor(status, colors);
  const progress = debt.principal > 0 ? debt.paid / debt.principal : 0;

  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.top}>
        <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
          <AppText variant="small" weight="800" color={colors.info}>
            {initials(debt.person_name)}
          </AppText>
        </View>
        <View style={styles.flex}>
          <AppText variant="subtitle" numberOfLines={1}>
            {debt.person_name}
          </AppText>
          <AppText variant="small" color={colors.textMuted} numberOfLines={1}>
            {debt.reason?.trim() || (debt.direction === 'owed_to_me' ? 'Préstamo que hiciste' : 'Dinero que te prestaron')}
          </AppText>
        </View>
        <StatusBadge status={status} />
      </View>

      <View style={styles.amounts}>
        <View style={styles.amountCol}>
          <AppText variant="caption" color={colors.textMuted}>Original</AppText>
          <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(debt.principal, debt.currency)}
          </AppText>
        </View>
        <View style={styles.amountCol}>
          <AppText variant="caption" color={colors.textMuted}>Abonado</AppText>
          <AppText variant="small" weight="700" color={colors.income} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(debt.paid, debt.currency)}
          </AppText>
        </View>
        <View style={[styles.amountCol, styles.alignRight]}>
          <AppText variant="caption" color={colors.textMuted}>Pendiente</AppText>
          <AppText variant="body" weight="800" color={status === 'paid' ? colors.income : color} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(debt.outstanding, debt.currency)}
          </AppText>
        </View>
      </View>

      <ProgressBar value={progress} color={color} height={6} />

      <View style={styles.footer}>
        <AppText variant="caption" color={colors.textFaint} numberOfLines={1}>
          {debt.direction === 'owed_to_me' ? 'Prestado' : 'Recibido'}: {formatDateLong(debt.loan_date)}
        </AppText>
        <AppText variant="caption" color={status === 'overdue' ? colors.expense : colors.textFaint} numberOfLines={1}>
          {debt.due_date ? `Vence: ${formatDateLong(debt.due_date)}` : 'Sin fecha de devolución'}
        </AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  amounts: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  amountCol: {
    flex: 1,
    gap: 2,
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
