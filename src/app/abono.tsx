import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listAccounts } from '@/db/accounts';
import { addPayment, listDebts } from '@/db/debts';
import type { Account, DebtWithDetails } from '@/db/types';
import { formatDateLong, todayISO } from '@/domain/dates';
import { CURRENCIES, amountToInput, formatMoney, parseAmount } from '@/domain/money';
import {
  AppInput,
  AppText,
  Button,
  Card,
  DateField,
  EmptyState,
  ScreenHeader,
  SelectField,
} from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { radius, spacing } from '@/theme/theme';

interface QueryData {
  debts: DebtWithDetails[];
  accounts: Account[];
}

export default function AbonoScreen() {
  const params = useLocalSearchParams<{ debtId?: string }>();
  const presetDebtId = params.debtId ? Number(params.debtId) : null;
  const { colors, refresh } = useApp();

  const [debtId, setDebtId] = useState<number | null>(presetDebtId);
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState<string>(todayISO());
  const [accountId, setAccountId] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; debt?: string; date?: string }>({});
  const [saving, setSaving] = useState(false);
  const lastDebtId = useRef<number | null>(null);

  const { data, loading } = useQuery<QueryData>(
    async () => {
      const [debts, accounts] = await Promise.all([listDebts(), listAccounts()]);
      return { debts, accounts };
    },
    { debts: [], accounts: [] },
  );

  const pendingDebts = useMemo(() => data.debts.filter((d) => d.outstanding > 0), [data.debts]);
  const debt = debtId != null ? data.debts.find((d) => d.id === debtId) ?? null : null;

  // Prefill amount with the pending balance when a debt is chosen.
  useEffect(() => {
    if (debt && lastDebtId.current !== debt.id) {
      lastDebtId.current = debt.id;
      setAmountText(amountToInput(debt.outstanding));
      setAccountId(null);
      setErrors({});
    }
  }, [debt]);

  const accountOptions = useMemo(
    () =>
      data.accounts
        .filter((a) => (debt ? a.currency === debt.currency : false))
        .map((a) => ({
          label: a.name,
          value: String(a.id),
          subtitle: a.currency,
          icon: (a.icon as never) ?? 'wallet',
          color: a.color ?? colors.info,
        })),
    [data.accounts, debt, colors.info],
  );

  const debtOptions = useMemo(
    () =>
      pendingDebts.map((d) => ({
        label: `${d.person_name} · ${formatMoney(d.outstanding, d.currency)}`,
        value: String(d.id),
        subtitle: `${d.direction === 'owed_to_me' ? 'Me deben' : 'Debo'} · ${d.reason ?? formatDateLong(d.loan_date)}`,
        icon: (d.direction === 'owed_to_me' ? 'hand-left-outline' : 'hand-right-outline') as never,
        color: d.direction === 'owed_to_me' ? colors.income : colors.warning,
      })),
    [pendingDebts, colors.income, colors.warning],
  );

  const save = async () => {
    const next: { amount?: string; debt?: string; date?: string } = {};
    if (!debt) next.debt = 'Selecciona la deuda o préstamo.';
    const amount = parseAmount(amountText);
    if (amount == null || amount <= 0) next.amount = 'Escribe un monto mayor que cero.';
    else if (debt && amount > debt.outstanding) {
      next.amount = `El abono no puede superar el saldo pendiente (${formatMoney(debt.outstanding, debt.currency)}).`;
    }
    if (!date) next.date = 'Selecciona la fecha del abono.';
    setErrors(next);
    if (Object.keys(next).length > 0 || !debt || amount == null) return;

    setSaving(true);
    try {
      await addPayment({ debtId: debt.id, amount, date, accountId, notes });
      refresh();
      router.back();
    } catch (error) {
      Alert.alert('No se pudo registrar el abono', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  if (!loading && pendingDebts.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Registrar abono" subtitle="Pago parcial o total de una deuda" back />
        <EmptyState
          icon="checkmark-done-circle-outline"
          title="No hay deudas pendientes"
          message="Cuando tengas un préstamo o una deuda activa, podrás registrar aquí sus abonos."
          actionLabel="Volver a deudas"
          onAction={() => router.replace('/deudas')}
        />
      </View>
    );
  }

  const isOwedToMe = debt?.direction === 'owed_to_me';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Registrar abono" subtitle="Pago parcial o total de una deuda" back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Card style={styles.card}>
            {presetDebtId == null ? (
              <SelectField
                label="Deuda o préstamo"
                value={debtId != null ? String(debtId) : null}
                options={debtOptions}
                onChange={(value) => setDebtId(Number(value))}
                placeholder="Selecciona una deuda pendiente"
                error={errors.debt}
              />
            ) : null}

            {debt ? (
              <View style={[styles.debtBox, { backgroundColor: colors.cardAlt }]}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <AppText variant="body" weight="700" numberOfLines={1}>{debt.person_name}</AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      {isOwedToMe ? 'Me deben' : 'Debo'} · {debt.reason?.trim() || 'Préstamo'}
                    </AppText>
                  </View>
                  <AppText variant="caption" color={colors.textMuted}>{debt.currency}</AppText>
                </View>
                <View style={styles.amountsRow}>
                  <View style={styles.flex}>
                    <AppText variant="caption" color={colors.textMuted}>Original</AppText>
                    <AppText variant="small" weight="600" numberOfLines={1} adjustsFontSizeToFit>
                      {formatMoney(debt.principal, debt.currency)}
                    </AppText>
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="caption" color={colors.textMuted}>Abonado</AppText>
                    <AppText variant="small" weight="600" color={colors.income} numberOfLines={1} adjustsFontSizeToFit>
                      {formatMoney(debt.paid, debt.currency)}
                    </AppText>
                  </View>
                  <View style={[styles.flex, { alignItems: 'flex-end' }]}>
                    <AppText variant="caption" color={colors.textMuted}>Pendiente</AppText>
                    <AppText variant="small" weight="800" color={isOwedToMe ? colors.info : colors.warning} numberOfLines={1} adjustsFontSizeToFit>
                      {formatMoney(debt.outstanding, debt.currency)}
                    </AppText>
                  </View>
                </View>
              </View>
            ) : null}

            {debt ? (
              <>
                <View>
                  <AppText variant="label" style={{ marginBottom: 6 }}>
                    MONTO DEL ABONO ({debt.currency})
                  </AppText>
                  <View style={[styles.amountBox, { backgroundColor: colors.inputBg, borderColor: errors.amount ? colors.expense : colors.border }]}>
                    <AppText weight="800" color={colors.textMuted} style={{ fontSize: 28 }}>
                      {CURRENCIES[debt.currency].symbol}
                    </AppText>
                    <TextInput
                      value={amountText}
                      onChangeText={(text) => {
                        setAmountText(text);
                        if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
                      }}
                      placeholder="0"
                      placeholderTextColor={colors.textFaint}
                      keyboardType="decimal-pad"
                      maxLength={15}
                      style={[styles.amountInput, { color: colors.text }]}
                    />
                  </View>
                  {errors.amount ? (
                    <AppText variant="caption" color={colors.expense} style={{ marginTop: 4 }}>{errors.amount}</AppText>
                  ) : (
                    <AppText variant="caption" color={colors.textFaint} style={{ marginTop: 4 }}>
                      Puedes abonar cualquier monto hasta el saldo pendiente.
                    </AppText>
                  )}
                </View>

                <DateField label="Fecha del abono" value={date} onChange={(value) => setDate(value ?? todayISO())} error={errors.date} />

                <SelectField
                  label={isOwedToMe ? '¿A qué cuenta ingresa el dinero? (opcional)' : '¿Desde qué cuenta sale el dinero? (opcional)'}
                  value={accountId != null ? String(accountId) : null}
                  options={accountOptions}
                  onChange={(value) => setAccountId(Number(value))}
                  onClear={() => setAccountId(null)}
                  allowClear
                  clearLabel="Sin cuenta (solo registro)"
                  placeholder="Sin cuenta (solo registro)"
                  searchable={false}
                />
                <AppText variant="caption" color={colors.textFaint} style={{ marginTop: -spacing.sm, marginBottom: spacing.md }}>
                  {isOwedToMe
                    ? 'Si eliges una cuenta, el abono aumenta su saldo.'
                    : 'Si eliges una cuenta, el abono descuenta su saldo.'}
                </AppText>

                <AppInput
                  label="Notas (opcional)"
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Ej. Primera parte, transferencia SINPE..."
                  multiline
                  maxLength={300}
                />
              </>
            ) : null}
          </Card>

          <Button title="Registrar abono" onPress={save} loading={saving} icon="checkmark" disabled={!debt} />
        </ScrollView>
      </KeyboardAvoidingView>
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
    gap: spacing.lg,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  debtBox: {
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  amountsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    minHeight: 68,
  },
  amountInput: {
    flex: 1,
    fontSize: 32,
    fontWeight: '800',
    paddingVertical: spacing.sm,
  },
});
