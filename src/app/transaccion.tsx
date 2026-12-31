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
import { listCategories } from '@/db/categories';
import { listAccounts } from '@/db/accounts';
import { createTransaction, deleteTransaction, getTransaction, updateTransaction } from '@/db/transactions';
import type { Account, Category, TransactionInput, TransactionRow } from '@/db/types';
import { nowTime, todayISO } from '@/domain/dates';
import {
  CURRENCIES,
  CURRENCY_CODES,
  amountToInput,
  convertMinor,
  formatMoney,
  formatRate,
  parseAmount,
  type Currency,
} from '@/domain/money';
import { PAYMENT_METHODS } from '@/constants/categories';
import {
  AppInput,
  AppText,
  Button,
  Card,
  DateField,
  ScreenHeader,
  SegmentedControl,
  SelectField,
} from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { radius, spacing } from '@/theme/theme';

type FormType = 'expense' | 'income' | 'transfer';

interface FormErrors {
  amount?: string;
  account?: string;
  toAccount?: string;
  category?: string;
  date?: string;
}

function normalizeType(value?: string): FormType {
  if (value === 'income') return 'income';
  if (value === 'transfer') return 'transfer';
  return 'expense';
}

export default function TransaccionScreen() {
  const params = useLocalSearchParams<{ id?: string; type?: string }>();
  const editId = params.id ? Number(params.id) : null;
  const { colors, settings, refresh } = useApp();

  const [type, setType] = useState<FormType>(normalizeType(params.type));
  const [amountText, setAmountText] = useState('');
  const [currency, setCurrency] = useState<Currency>(settings.defaultCurrency);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState<string>(todayISO());
  const [time, setTime] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [toAccountId, setToAccountId] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const initialized = useRef(false);

  const { data, loading } = useQuery<{ categories: Category[]; accounts: Account[]; tx: TransactionRow | null }>(
    async () => {
      const [categories, accounts] = await Promise.all([listCategories(), listAccounts()]);
      const tx = editId ? await getTransaction(editId) : null;
      return { categories, accounts, tx };
    },
    { categories: [], accounts: [], tx: null },
  );

  // Fill the form once when data arrives (edit mode) or set sensible defaults (new mode).
  useEffect(() => {
    if (loading || initialized.current) return;
    if (editId && !data.tx) {
      if (data.tx === null && !loading && data.accounts.length >= 0) {
        // Query finished and the transaction does not exist.
        initialized.current = true;
        Alert.alert('Movimiento no encontrado', 'Es posible que ya se haya eliminado.', [
          { text: 'Volver', onPress: () => router.back() },
        ]);
      }
      return;
    }
    if (editId && data.tx) {
      const tx = data.tx;
      if (tx.type !== 'income' && tx.type !== 'expense' && tx.type !== 'transfer') {
        initialized.current = true;
        Alert.alert('Movimiento no editable', 'Los préstamos y abonos se editan desde el módulo de deudas.', [
          { text: 'Volver', onPress: () => router.back() },
        ]);
        return;
      }
      initialized.current = true;
      setType(tx.type);
      setAmountText(amountToInput(tx.amount));
      setCurrency(tx.currency);
      setCategoryId(tx.category_id);
      setDescription(tx.description ?? '');
      setDate(tx.date);
      setTime(tx.time);
      setPaymentMethod(tx.payment_method);
      setAccountId(tx.account_id);
      setToAccountId(tx.to_account_id);
      setNotes(tx.notes ?? '');
      return;
    }
    if (!editId && data.accounts.length > 0) {
      initialized.current = true;
      const preferred = data.accounts.find((a) => a.currency === settings.defaultCurrency) ?? data.accounts[0];
      setCurrency(preferred.currency);
      setAccountId(preferred.id);
    }
  }, [data, loading, editId, settings.defaultCurrency]);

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

  const toAccountOptions = useMemo(
    () =>
      data.accounts
        .filter((a) => a.id !== accountId)
        .map((a) => ({
          label: a.name,
          value: String(a.id),
          subtitle: a.currency,
          icon: (a.icon as never) ?? 'wallet',
          color: a.color ?? colors.info,
        })),
    [data.accounts, accountId, colors.info],
  );

  const categoryOptions = useMemo(
    () =>
      data.categories
        .filter((c) => c.kind === type)
        .map((c) => ({
          label: c.name,
          value: String(c.id),
          icon: c.icon as never,
          color: c.color,
        })),
    [data.categories, type],
  );

  const amount = parseAmount(amountText);
  const toAccount = data.accounts.find((a) => a.id === toAccountId) ?? null;
  const conversion =
    type === 'transfer' && toAccount && amount != null && toAccount.currency !== currency
      ? convertMinor(amount, currency, toAccount.currency, settings.exchangeRate)
      : null;

  const changeType = (next: FormType) => {
    if (editId) return;
    setType(next);
    setCategoryId(null);
    setErrors({});
  };

  const changeCurrency = (next: Currency) => {
    setCurrency(next);
    setErrors({});
    const first = data.accounts.find((a) => a.currency === next);
    setAccountId(first?.id ?? null);
    setToAccountId(null);
  };

  const validate = (): TransactionInput | null => {
    const next: FormErrors = {};
    const parsed = parseAmount(amountText);
    if (parsed == null || parsed <= 0) next.amount = 'Escribe un monto mayor que cero.';
    if (accountId == null) next.account = 'Selecciona una cuenta.';
    if (type === 'transfer') {
      if (toAccountId == null) next.toAccount = 'Selecciona la cuenta de destino.';
      else if (toAccountId === accountId) next.toAccount = 'La cuenta de destino debe ser diferente.';
    } else if (categoryId == null) {
      next.category = 'Selecciona una categoría.';
    }
    if (!date) next.date = 'Selecciona una fecha.';
    setErrors(next);
    if (Object.keys(next).length > 0 || parsed == null) return null;
    return {
      type,
      amount: parsed,
      currency,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : null,
      categoryId: type === 'transfer' ? null : categoryId,
      description,
      notes,
      date,
      time,
      paymentMethod: type === 'expense' ? paymentMethod : null,
    };
  };

  const save = async () => {
    const input = validate();
    if (!input) return;
    setSaving(true);
    try {
      if (editId) await updateTransaction(editId, input);
      else await createTransaction(input);
      refresh();
      router.back();
    } catch (error) {
      Alert.alert('No se pudo guardar', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!editId) return;
    Alert.alert('Eliminar movimiento', '¿Seguro que quieres eliminar este movimiento? Esta acción no se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTransaction(editId);
            refresh();
            router.back();
          } catch (error) {
            Alert.alert('No se pudo eliminar', errorMessage(error));
          }
        },
      },
    ]);
  };

  const typeWord = type === 'expense' ? 'gasto' : type === 'income' ? 'ingreso' : 'transferencia';
  const title = editId
    ? `Editar ${typeWord}`
    : type === 'expense'
      ? 'Nuevo gasto'
      : type === 'income'
        ? 'Nuevo ingreso'
        : 'Nueva transferencia';

  const descriptionPlaceholder =
    type === 'expense'
      ? 'Ej. Almuerzo, supermercado...'
      : type === 'income'
        ? 'Ej. Salario de diciembre'
        : 'Ej. Retiro para efectivo';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={title} subtitle={editId ? 'Modifica los datos y guarda' : 'Completa los datos del movimiento'} back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Card style={styles.card}>
            {!editId ? (
              <SegmentedControl
                options={[
                  { label: 'Gasto', value: 'expense', color: colors.expense },
                  { label: 'Ingreso', value: 'income', color: colors.income },
                  { label: 'Transferencia', value: 'transfer', color: colors.info },
                ]}
                value={type}
                onChange={(value) => changeType(value as FormType)}
              />
            ) : null}

            <View>
              <AppText variant="label" style={{ marginBottom: 6 }}>MONTO</AppText>
              <View
                style={[
                  styles.amountBox,
                  { backgroundColor: colors.inputBg, borderColor: errors.amount ? colors.expense : colors.border },
                ]}
              >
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
                  autoFocus={!editId}
                />
              </View>
              {errors.amount ? (
                <AppText variant="caption" color={colors.expense} style={{ marginTop: 4 }}>{errors.amount}</AppText>
              ) : (
                <AppText variant="caption" color={colors.textFaint} style={{ marginTop: 4 }}>
                  Moneda: {CURRENCIES[currency].name}. Puedes escribir 50000 o 50.000,50.
                </AppText>
              )}
            </View>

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

            {data.accounts.length === 0 ? (
              <AppText variant="small" color={colors.expense}>
                No hay cuentas disponibles. Crea una cuenta en Ajustes › Cuentas y billeteras.
              </AppText>
            ) : null}

            <SelectField
              label={
                type === 'transfer'
                  ? 'Desde cuenta'
                  : type === 'income'
                    ? 'Cuenta de destino'
                    : 'Cuenta o billetera utilizada'
              }
              value={accountId != null ? String(accountId) : null}
              options={accountOptions}
              onChange={(value) => {
                const id = Number(value);
                setAccountId(id);
                if (toAccountId === id) setToAccountId(null);
                setErrors((prev) => ({ ...prev, account: undefined, toAccount: undefined }));
              }}
              placeholder={accountOptions.length === 0 ? 'No hay cuentas en esta moneda' : 'Seleccionar cuenta'}
              error={errors.account}
            />

            {type === 'transfer' ? (
              <>
                <SelectField
                  label="Hacia cuenta (destino)"
                  value={toAccountId != null ? String(toAccountId) : null}
                  options={toAccountOptions}
                  onChange={(value) => {
                    setToAccountId(Number(value));
                    setErrors((prev) => ({ ...prev, toAccount: undefined }));
                  }}
                  placeholder="Seleccionar cuenta"
                  error={errors.toAccount}
                />
                {conversion != null && toAccount && amount != null ? (
                  <View style={[styles.conversionBox, { backgroundColor: colors.infoSoft }]}>
                    <AppText variant="small" weight="600" color={colors.info}>
                      Recibes {formatMoney(conversion, toAccount.currency)}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      Tipo de cambio aplicado: {formatRate(settings.exchangeRate)} por $1. Se guarda con la transferencia.
                    </AppText>
                  </View>
                ) : (
                  <AppText variant="caption" color={colors.textFaint} style={{ marginBottom: spacing.md }}>
                    Transferir entre cuentas no cuenta como ingreso ni gasto.
                  </AppText>
                )}
                <DateField label="Fecha" value={date} onChange={(value) => value && setDate(value)} error={errors.date} />
              </>
            ) : (
              <>
                <SelectField
                  label="Categoría"
                  value={categoryId != null ? String(categoryId) : null}
                  options={categoryOptions}
                  onChange={(value) => {
                    setCategoryId(Number(value));
                    setErrors((prev) => ({ ...prev, category: undefined }));
                  }}
                  placeholder={type === 'income' ? 'Seleccionar categoría de ingreso' : 'Seleccionar categoría de gasto'}
                  error={errors.category}
                />
                <AppInput
                  label="Descripción (opcional)"
                  value={description}
                  onChangeText={setDescription}
                  placeholder={descriptionPlaceholder}
                  icon="create-outline"
                  maxLength={120}
                />
                <DateField label="Fecha" value={date} onChange={(value) => value && setDate(value)} error={errors.date} />
                {time ? (
                  <DateField label="Hora (opcional)" value={time} onChange={(v) => setTime(v)} mode="time" allowClear />
                ) : (
                  <Button
                    title="Agregar hora (opcional)"
                    icon="time-outline"
                    variant="secondary"
                    small
                    onPress={() => setTime(nowTime())}
                    style={{ alignSelf: 'flex-start', marginBottom: spacing.md }}
                  />
                )}
                {type === 'expense' ? (
                  <SelectField
                    label="Método de pago (opcional)"
                    value={paymentMethod}
                    options={PAYMENT_METHODS.map((method) => ({ label: method, value: method }))}
                    onChange={setPaymentMethod}
                    onClear={() => setPaymentMethod(null)}
                    allowClear
                    clearLabel="Sin especificar"
                    placeholder="Sin especificar"
                    searchable={false}
                  />
                ) : null}
              </>
            )}

            <AppInput
              label="Notas adicionales (opcional)"
              value={notes}
              onChangeText={setNotes}
              placeholder="Detalles que quieras recordar"
              multiline
              maxLength={400}
            />
          </Card>

          <Button
            title={editId ? 'Guardar cambios' : type === 'transfer' ? 'Guardar transferencia' : type === 'income' ? 'Guardar ingreso' : 'Guardar gasto'}
            onPress={save}
            loading={saving}
            icon="checkmark"
          />
          {editId ? (
            <Button title="Eliminar movimiento" onPress={remove} variant="danger" icon="trash-outline" />
          ) : null}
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
  conversionBox: {
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
    marginBottom: spacing.md,
  },
});
