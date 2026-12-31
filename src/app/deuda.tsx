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
import { createDebt, getDebt, listPeople, updateDebt } from '@/db/debts';
import type { Account, DebtInput, DebtWithDetails, Person } from '@/db/types';
import { normalizeText } from '@/domain/finance';
import { todayISO } from '@/domain/dates';
import {
  CURRENCIES,
  CURRENCY_CODES,
  amountToInput,
  formatMoney,
  parseAmount,
  type Currency,
} from '@/domain/money';
import {
  AppInput,
  AppText,
  Button,
  Card,
  Chip,
  DateField,
  ScreenHeader,
  SegmentedControl,
  SelectField,
} from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { radius, spacing } from '@/theme/theme';

interface FormErrors {
  amount?: string;
  person?: string;
  date?: string;
  dueDate?: string;
}

interface QueryData {
  people: Person[];
  accounts: Account[];
  debt: DebtWithDetails | null;
}

export default function DeudaScreen() {
  const params = useLocalSearchParams<{ id?: string; direction?: string }>();
  const editId = params.id ? Number(params.id) : null;
  const { colors, settings, refresh } = useApp();

  const [direction, setDirection] = useState<'owed_to_me' | 'i_owe'>(params.direction === 'i_owe' ? 'i_owe' : 'owed_to_me');
  const [personName, setPersonName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [currency, setCurrency] = useState<Currency>(settings.defaultCurrency);
  const [loanDate, setLoanDate] = useState<string>(todayISO());
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [accountId, setAccountId] = useState<number | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const initialized = useRef(false);

  const { data, loading } = useQuery<QueryData>(
    async () => {
      const [people, accounts] = await Promise.all([listPeople(), listAccounts()]);
      const debt = editId ? await getDebt(editId) : null;
      return { people, accounts, debt };
    },
    { people: [], accounts: [], debt: null },
  );

  useEffect(() => {
    if (loading || initialized.current) return;
    if (editId) {
      initialized.current = true;
      if (!data.debt) {
        Alert.alert('Deuda no encontrada', 'Es posible que ya se haya eliminado.', [
          { text: 'Volver', onPress: () => router.back() },
        ]);
        return;
      }
      const debt = data.debt;
      setDirection(debt.direction);
      setPersonName(debt.person_name);
      setAmountText(amountToInput(debt.principal));
      setCurrency(debt.currency);
      setLoanDate(debt.loan_date);
      setDueDate(debt.due_date);
      setReason(debt.reason ?? '');
      setNotes(debt.notes ?? '');
      setAccountId(debt.account_id);
    } else {
      initialized.current = true;
    }
  }, [data, loading, editId]);

  const editDebt = editId ? data.debt : null;
  const hasPayments = (editDebt?.payments_count ?? 0) > 0;
  const lockDirection = !!editDebt && hasPayments;
  const lockCurrency = !!editDebt && (editDebt.paid ?? 0) > 0;

  const accountOptions = useMemo(
    () =>
      data.accounts
        .filter((a) => a.currency === currency)
        .map((a) => ({
          label: a.name,
          value: String(a.id),
          subtitle: a.currency,
          icon: (a.icon as never) ?? 'wallet',
          color: a.color ?? colors.info,
        })),
    [data.accounts, currency, colors.info],
  );

  const suggestions = useMemo(() => {
    const q = normalizeText(personName);
    return data.people.filter((p) => (q ? normalizeText(p.name).includes(q) && normalizeText(p.name) !== q : true)).slice(0, 8);
  }, [data.people, personName]);

  const changeCurrency = (next: Currency) => {
    setCurrency(next);
    setErrors((prev) => ({ ...prev, amount: undefined }));
    const account = data.accounts.find((a) => a.id === accountId);
    if (account && account.currency !== next) setAccountId(null);
  };

  const save = async () => {
    const next: FormErrors = {};
    const amount = parseAmount(amountText);
    if (amount == null || amount <= 0) next.amount = 'Escribe un monto mayor que cero.';
    if (!personName.trim()) next.person = 'Escribe el nombre de la persona.';
    if (!loanDate) next.date = 'Selecciona la fecha del préstamo.';
    if (dueDate && loanDate && dueDate < loanDate) next.dueDate = 'La fecha de devolución no puede ser anterior al préstamo.';
    if (editDebt && amount != null && amount < editDebt.paid) {
      next.amount = `El monto no puede ser menor a lo ya abonado (${formatMoney(editDebt.paid, editDebt.currency)}).`;
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || amount == null) return;

    const input: DebtInput = {
      direction: editDebt?.direction ?? direction,
      personName,
      amount,
      currency,
      loanDate,
      dueDate,
      reason,
      notes,
      accountId,
    };

    setSaving(true);
    try {
      if (editId) await updateDebt(editId, input);
      else await createDebt(input);
      refresh();
      router.back();
    } catch (error) {
      Alert.alert('No se pudo guardar', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const isOwedToMe = (editDebt?.direction ?? direction) === 'owed_to_me';
  const title = editId
    ? isOwedToMe
      ? 'Editar préstamo'
      : 'Editar deuda'
    : direction === 'owed_to_me'
      ? 'Prestar dinero'
      : 'Registrar deuda';
  const subtitle = isOwedToMe
    ? 'Dinero que una persona te debe'
    : 'Dinero que te prestaron y debes pagar';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={title} subtitle={subtitle} back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Card style={styles.card}>
            {!editId ? (
              <View>
                <AppText variant="label" style={{ marginBottom: 6 }}>TIPO</AppText>
                <SegmentedControl
                  options={[
                    { label: 'Me deben (presté)', value: 'owed_to_me', color: colors.info },
                    { label: 'Debo (me prestaron)', value: 'i_owe', color: colors.warning },
                  ]}
                  value={direction}
                  onChange={(value) => setDirection(value as 'owed_to_me' | 'i_owe')}
                />
              </View>
            ) : lockDirection ? (
              <AppText variant="caption" color={colors.textMuted}>
                Este préstamo ya tiene abonos registrados. No se puede cambiar su tipo ni su moneda.
              </AppText>
            ) : editId ? (
              <SegmentedControl
                options={[
                  { label: 'Me deben (presté)', value: 'owed_to_me', color: colors.info },
                  { label: 'Debo (me prestaron)', value: 'i_owe', color: colors.warning },
                ]}
                value={direction}
                onChange={(value) => setDirection(value as 'owed_to_me' | 'i_owe')}
              />
            ) : null}

            <View>
              <AppInput
                label={isOwedToMe ? 'Nombre de la persona que te debe' : 'Nombre del acreedor (quien te prestó)'}
                value={personName}
                onChangeText={(text) => {
                  setPersonName(text);
                  if (errors.person) setErrors((prev) => ({ ...prev, person: undefined }));
                }}
                placeholder="Ej. Carlos Ramírez"
                icon="person-outline"
                error={errors.person}
                autoCapitalize="words"
                maxLength={60}
              />
              {suggestions.length > 0 ? (
                <View style={styles.suggestions}>
                  {suggestions.map((person) => (
                    <Chip key={person.id} label={person.name} icon="person-outline" onPress={() => setPersonName(person.name)} />
                  ))}
                </View>
              ) : null}
            </View>

            <View>
              <AppText variant="label" style={{ marginBottom: 6 }}>MONTO</AppText>
              <View style={[styles.amountBox, { backgroundColor: colors.inputBg, borderColor: errors.amount ? colors.expense : colors.border }]}>
                <AppText weight="800" color={colors.textMuted} style={{ fontSize: 28 }}>
                  {CURRENCIES[currency].symbol}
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
              ) : editDebt ? (
                <AppText variant="caption" color={colors.textFaint} style={{ marginTop: 4 }}>
                  Abonado hasta ahora: {formatMoney(editDebt.paid, editDebt.currency)}.
                </AppText>
              ) : null}
            </View>

            {!lockCurrency ? (
              <View>
                <AppText variant="label" style={{ marginBottom: 6 }}>MONEDA</AppText>
                <SegmentedControl
                  options={CURRENCY_CODES.map((code) => ({
                    label: code === 'CRC' ? 'Colones (₡)' : 'Dólares ($)',
                    value: code,
                  }))}
                  value={currency}
                  onChange={(value) => changeCurrency(value as Currency)}
                />
              </View>
            ) : null}

            <DateField
              label={isOwedToMe ? 'Fecha del préstamo' : 'Fecha en que te prestaron el dinero'}
              value={loanDate}
              onChange={(value) => setLoanDate(value ?? todayISO())}
              error={errors.date}
            />
            <DateField
              label={isOwedToMe ? 'Fecha esperada de devolución (opcional)' : 'Fecha de vencimiento (opcional)'}
              value={dueDate}
              onChange={setDueDate}
              placeholder="Sin fecha límite"
              allowClear
              error={errors.dueDate}
            />

            <SelectField
              label={isOwedToMe ? 'Cuenta de salida (opcional)' : 'Cuenta de entrada (opcional)'}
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
                ? 'Si eliges una cuenta, el dinero prestado se descuenta de su saldo.'
                : 'Si eliges una cuenta, el dinero recibido se suma a su saldo.'}
            </AppText>

            <AppInput
              label={isOwedToMe ? 'Motivo del préstamo (opcional)' : 'Motivo (opcional)'}
              value={reason}
              onChangeText={setReason}
              placeholder="Ej. Préstamo para reparación del carro"
              icon="document-text-outline"
              maxLength={120}
            />
            <AppInput
              label="Notas (opcional)"
              value={notes}
              onChangeText={setNotes}
              placeholder="Cualquier detalle que quieras recordar"
              multiline
              maxLength={400}
            />
          </Card>

          <Button
            title={editId ? 'Guardar cambios' : isOwedToMe ? 'Guardar préstamo' : 'Guardar deuda'}
            onPress={save}
            loading={saving}
            icon="checkmark"
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  card: {
    gap: spacing.lg,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: -spacing.sm,
    marginBottom: spacing.sm,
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
