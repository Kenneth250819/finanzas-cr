import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { getPerson, listPersonDebts, listPersonPayments } from '@/db/debts';
import type { DebtPaymentWithDetails, DebtWithDetails, Person } from '@/db/types';
import { formatDateLong } from '@/domain/dates';
import { formatMoney, type Currency } from '@/domain/money';
import { AppText, Card, EmptyState, Icon, ScreenHeader } from '@/components/ui';
import { DebtCard } from '@/components/DebtCard';
import { spacing } from '@/theme/theme';

interface QueryData {
  person: Person | null;
  debts: DebtWithDetails[];
  payments: DebtPaymentWithDetails[];
}

const EMPTY: QueryData = { person: null, debts: [], payments: [] };

export default function PersonaScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = Number(params.id);
  const { colors } = useApp();

  const { data, loading } = useQuery<QueryData>(async () => {
    if (!Number.isFinite(id)) return EMPTY;
    const [person, debts, payments] = await Promise.all([getPerson(id), listPersonDebts(id), listPersonPayments(id)]);
    return { person, debts, payments };
  }, EMPTY, [id]);

  const person = data.person;

  if (!person && !loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Persona" back />
        <EmptyState icon="person-outline" title="Persona no encontrada" />
      </View>
    );
  }

  const pending = {
    owedToMe: { CRC: 0, USD: 0 } as Record<Currency, number>,
    iOwe: { CRC: 0, USD: 0 } as Record<Currency, number>,
  };
  for (const debt of data.debts) {
    if (debt.direction === 'owed_to_me') pending.owedToMe[debt.currency] += debt.outstanding;
    else pending.iOwe[debt.currency] += debt.outstanding;
  }
  const totalPaid = { CRC: 0, USD: 0 } as Record<Currency, number>;
  for (const debt of data.debts) totalPaid[debt.currency] += debt.paid;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={person?.name ?? 'Persona'} subtitle="Historial completo de préstamos y abonos" back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.card}>
          <AppText variant="label" color={colors.textMuted}>SALDO PENDIENTE</AppText>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.income}>ME DEBE</AppText>
              <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(pending.owedToMe.CRC, 'CRC')}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(pending.owedToMe.USD, 'USD')}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.warning}>LE DEBO</AppText>
              <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(pending.iOwe.CRC, 'CRC')}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(pending.iOwe.USD, 'USD')}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.textMuted}>ABONADO EN TOTAL</AppText>
              <AppText variant="small" weight="700" color={colors.income} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(totalPaid.CRC, 'CRC')}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(totalPaid.USD, 'USD')}
              </AppText>
            </View>
          </View>
        </Card>

        <AppText variant="subtitle">Préstamos ({data.debts.length})</AppText>
        {data.debts.length === 0 ? (
          <AppText variant="small" color={colors.textMuted}>No hay préstamos registrados con esta persona.</AppText>
        ) : (
          <View style={{ gap: spacing.md }}>
            {data.debts.map((debt) => (
              <DebtCard key={debt.id} debt={debt} onPress={() => router.push({ pathname: '/deuda/[id]', params: { id: String(debt.id) } })} />
            ))}
          </View>
        )}

        <AppText variant="subtitle">Abonos ({data.payments.length})</AppText>
        <Card style={styles.card}>
          {data.payments.length === 0 ? (
            <AppText variant="small" color={colors.textMuted}>Todavía no hay abonos registrados.</AppText>
          ) : (
            data.payments.map((payment, index) => (
              <View
                key={payment.id}
                style={[
                  styles.paymentRow,
                  index < data.payments.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                ]}
              >
                <View style={[styles.paymentIcon, { backgroundColor: colors.incomeSoft }]}>
                  <Icon name="arrow-undo" size={16} color={colors.income} />
                </View>
                <View style={styles.flex}>
                  <AppText variant="body" weight="700" color={colors.income}>
                    +{formatMoney(payment.amount, payment.currency ?? 'CRC')}
                  </AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    {formatDateLong(payment.date)} · {payment.debt_direction === 'owed_to_me' ? 'Te devolvió' : 'Le pagaste'}
                    {payment.account_name ? ` · ${payment.account_name}` : ''}
                  </AppText>
                  {payment.notes ? (
                    <AppText variant="caption" color={colors.textFaint}>{payment.notes}</AppText>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  card: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  paymentIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
