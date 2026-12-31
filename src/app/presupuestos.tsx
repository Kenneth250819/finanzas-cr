import { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listBudgetsWithUsage, deleteBudget, upsertBudget } from '@/db/budgets';
import { listCategories } from '@/db/categories';
import type { BudgetWithUsage, Category } from '@/db/types';
import { formatMonthYear, monthRange } from '@/domain/dates';
import { CURRENCIES, CURRENCY_CODES, amountToInput, formatMoney, formatPercent, parseAmount, type Currency } from '@/domain/money';
import {
  AppModal,
  AppText,
  Button,
  Card,
  EmptyState,
  Icon,
  ProgressBar,
  ScreenHeader,
  SegmentedControl,
  SelectField,
  type IconName,
} from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { radius, spacing } from '@/theme/theme';

interface QueryData {
  budgets: BudgetWithUsage[];
  categories: Category[];
}

function budgetColor(ratio: number, colors: { income: string; warning: string; expense: string }) {
  if (ratio > 1) return colors.expense;
  if (ratio >= 0.8) return colors.warning;
  return colors.income;
}

export default function PresupuestosScreen() {
  const { colors, settings, refresh } = useApp();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const range = useMemo(() => monthRange(year, month), [year, month]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetWithUsage | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [currency, setCurrency] = useState<Currency>(settings.defaultCurrency);
  const [amountText, setAmountText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data } = useQuery<QueryData>(async () => {
    const [budgets, categories] = await Promise.all([
      listBudgetsWithUsage(range),
      listCategories('expense'),
    ]);
    return { budgets, categories };
  }, { budgets: [], categories: [] });

  const expenseCategories = data.categories;

  const totals = useMemo(() => {
    const result: Record<Currency, { budget: number; used: number }> = {
      CRC: { budget: 0, used: 0 },
      USD: { budget: 0, used: 0 },
    };
    for (const budget of data.budgets) {
      result[budget.currency].budget += budget.amount;
      result[budget.currency].used += budget.used;
    }
    return result;
  }, [data.budgets]);

  const openNew = () => {
    setEditing(null);
    setCategoryId(null);
    setCurrency(settings.defaultCurrency);
    setAmountText('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (budget: BudgetWithUsage) => {
    setEditing(budget);
    setCategoryId(budget.category_id);
    setCurrency(budget.currency);
    setAmountText(amountToInput(budget.amount));
    setError(null);
    setModalOpen(true);
  };

  const save = async () => {
    setError(null);
    const selectedCategory = editing ? editing.category_id : categoryId;
    if (selectedCategory == null) {
      setError('Selecciona una categoría.');
      return;
    }
    const amount = parseAmount(amountText);
    if (amount == null || amount <= 0) {
      setError('Escribe un presupuesto mayor que cero.');
      return;
    }
    setSaving(true);
    try {
      await upsertBudget({ categoryId: selectedCategory, currency, amount });
      refresh();
      setModalOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = (budget: BudgetWithUsage) => {
    Alert.alert(
      'Eliminar presupuesto',
      `¿Seguro que quieres eliminar el presupuesto de "${budget.category_name}" en ${budget.currency}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteBudget(budget.id);
              refresh();
            } catch (e) {
              Alert.alert('No se pudo eliminar', errorMessage(e));
            }
          },
        },
      ],
    );
  };

  const categoryOptions = expenseCategories.map((c) => ({
    label: c.name,
    value: String(c.id),
    icon: c.icon as IconName,
    color: c.color,
  }));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Presupuestos mensuales"
        subtitle={`Límites por categoría · ${formatMonthYear(year, month)}`}
        back
        right={
          <Pressable onPress={openNew} accessibilityLabel="Nuevo presupuesto" style={[styles.addButton, { backgroundColor: colors.primary }]}>
            <Icon name="add" size={24} color="#FFFFFF" />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="label" color={colors.textMuted}>RESUMEN DEL MES</AppText>
          <View style={styles.totalsRow}>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.textMuted}>Presupuestado (CRC)</AppText>
              <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(totals.CRC.budget, 'CRC')}
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                Usado {formatMoney(totals.CRC.used, 'CRC')}
              </AppText>
            </View>
            <View style={[styles.flex, { alignItems: 'flex-end' }]}>
              <AppText variant="caption" color={colors.textMuted}>Presupuestado (USD)</AppText>
              <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(totals.USD.budget, 'USD')}
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                Usado {formatMoney(totals.USD.used, 'USD')}
              </AppText>
            </View>
          </View>
        </Card>

        {data.budgets.length === 0 ? (
          <EmptyState
            icon="pie-chart-outline"
            title="Sin presupuestos"
            message="Crea un presupuesto mensual por categoría, por ejemplo Alimentación: ₡100.000."
            actionLabel="Nuevo presupuesto"
            onAction={openNew}
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {data.budgets.map((budget) => {
              const ratio = budget.amount > 0 ? budget.used / budget.amount : 0;
              const color = budgetColor(ratio, colors);
              const available = budget.amount - budget.used;
              const exceeded = available < 0;
              const warning = !exceeded && ratio >= 0.8;
              return (
                <Card key={budget.id} onPress={() => openEdit(budget)} style={{ gap: spacing.sm }}>
                  <View style={styles.budgetTop}>
                    <View style={[styles.iconWrap, { backgroundColor: budget.category_color + '26' }]}>
                      <Icon name={budget.category_icon as IconName} size={19} color={budget.category_color} />
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="body" weight="700" numberOfLines={1}>{budget.category_name}</AppText>
                      <AppText variant="caption" color={colors.textMuted}>
                        Presupuesto {formatMoney(budget.amount, budget.currency)} · {budget.currency}
                      </AppText>
                    </View>
                    <Pressable onPress={() => remove(budget)} hitSlop={10} accessibilityLabel="Eliminar presupuesto">
                      <Icon name="trash-outline" size={18} color={colors.textFaint} />
                    </Pressable>
                  </View>

                  <ProgressBar value={ratio} color={color} height={9} />

                  <View style={styles.budgetStats}>
                    <View style={styles.flex}>
                      <AppText variant="caption" color={colors.textMuted}>Gastado</AppText>
                      <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                        {formatMoney(budget.used, budget.currency)}
                      </AppText>
                    </View>
                    <View style={[styles.flex, { alignItems: 'flex-end' }]}>
                      <AppText variant="caption" color={colors.textMuted}>{exceeded ? 'Excedido' : 'Disponible'}</AppText>
                      <AppText variant="small" weight="700" color={exceeded ? colors.expense : colors.income} numberOfLines={1} adjustsFontSizeToFit>
                        {formatMoney(Math.abs(available), budget.currency)}
                      </AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <AppText variant="caption" color={colors.textMuted}>Consumido</AppText>
                      <AppText variant="small" weight="700" color={color}>{formatPercent(ratio)}</AppText>
                    </View>
                  </View>

                  {exceeded ? (
                    <View style={[styles.alert, { backgroundColor: colors.expenseSoft }]}>
                      <Icon name="alert-circle" size={15} color={colors.expense} />
                      <AppText variant="caption" weight="700" color={colors.expense} style={styles.flex}>
                        Presupuesto superado. Gastaste {formatMoney(-available, budget.currency)} más de lo previsto.
                      </AppText>
                    </View>
                  ) : warning ? (
                    <View style={[styles.alert, { backgroundColor: colors.warningSoft }]}>
                      <Icon name="warning" size={15} color={colors.warning} />
                      <AppText variant="caption" weight="700" color={colors.warning} style={styles.flex}>
                        Estás cerca del límite ({formatPercent(ratio)} usado).
                      </AppText>
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>
        )}

        <AppText variant="caption" color={colors.textFaint} align="center">
          Los presupuestos son mensuales y se reinician cada mes. Toca un presupuesto para editarlo.
        </AppText>
      </ScrollView>

      <AppModal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar presupuesto' : 'Nuevo presupuesto mensual'}
        footer={<Button title={editing ? 'Guardar cambios' : 'Guardar presupuesto'} onPress={save} loading={saving} icon="checkmark" />}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {editing ? (
            <View style={[styles.editInfo, { backgroundColor: colors.cardAlt }]}>
              <AppText variant="body" weight="700">{editing.category_name}</AppText>
              <AppText variant="caption" color={colors.textMuted}>{editing.currency}</AppText>
            </View>
          ) : (
            <>
              <SelectField
                label="Categoría de gasto"
                value={categoryId != null ? String(categoryId) : null}
                options={categoryOptions}
                onChange={(value) => {
                  setCategoryId(Number(value));
                  if (error) setError(null);
                }}
                placeholder="Seleccionar categoría"
              />
              <View style={{ marginBottom: spacing.md }}>
                <AppText variant="label" style={{ marginBottom: 6 }}>MONEDA</AppText>
                <SegmentedControl
                  options={CURRENCY_CODES.map((code) => ({
                    label: code === 'CRC' ? 'Colones (₡)' : 'Dólares ($)',
                    value: code,
                  }))}
                  value={currency}
                  onChange={(value) => setCurrency(value as Currency)}
                />
              </View>
            </>
          )}

          <AppText variant="label" style={{ marginBottom: 6 }}>
            PRESUPUESTO MENSUAL ({editing ? editing.currency : currency})
          </AppText>
          <View
            style={[
              styles.amountBox,
              { backgroundColor: colors.inputBg, borderColor: error ? colors.expense : colors.border },
            ]}
          >
            <AppText weight="800" color={colors.textMuted} style={{ fontSize: 24 }}>
              {CURRENCIES[editing ? editing.currency : currency].symbol}
            </AppText>
            <TextInput
              value={amountText}
              onChangeText={(text) => {
                setAmountText(text);
                if (error) setError(null);
              }}
              placeholder="0"
              placeholderTextColor={colors.textFaint}
              keyboardType="decimal-pad"
              maxLength={15}
              style={[styles.amountInput, { color: colors.text }]}
            />
          </View>
          <AppText variant="caption" color={error ? colors.expense : colors.textFaint} style={{ marginTop: 6 }}>
            {error ?? 'Ejemplo: para Alimentación escribe 100000.'}
          </AppText>
        </KeyboardAvoidingView>
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  addButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  totalsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  budgetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  budgetStats: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  editInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    minHeight: 60,
  },
  amountInput: {
    flex: 1,
    fontSize: 26,
    fontWeight: '800',
    paddingVertical: spacing.sm,
  },
});
