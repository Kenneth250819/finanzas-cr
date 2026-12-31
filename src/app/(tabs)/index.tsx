import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listAccountsWithBalances } from '@/db/accounts';
import { listTransactions } from '@/db/transactions';
import { listDebts } from '@/db/debts';
import { listBudgetsWithUsage } from '@/db/budgets';
import { listCategories } from '@/db/categories';
import type { AccountWithBalance, BudgetWithUsage, Category, DebtWithDetails, TransactionRow } from '@/db/types';
import {
  addMonths,
  formatDateFull,
  formatMonthYear,
  monthRange,
  todayISO,
} from '@/domain/dates';
import {
  consolidateBalance,
  percentChange,
  summarizeRange,
} from '@/domain/finance';
import { expensesByCategory } from '@/domain/stats';
import { CURRENCY_CODES, formatMoney, formatPercent, formatRate, type Currency } from '@/domain/money';
import { AppText, Card, Chip, EmptyState, Icon, type IconName } from '@/components/ui';
import { DonutChart } from '@/components/charts/DonutChart';
import { TransactionRow as TransactionItem } from '@/components/TransactionRow';
import { openTransaction } from '@/utils/navigation';
import { radius, spacing } from '@/theme/theme';

interface DashboardData {
  accounts: AccountWithBalance[];
  txs: TransactionRow[];
  debts: DebtWithDetails[];
  categories: Category[];
  budgets: BudgetWithUsage[];
}

const EMPTY: DashboardData = { accounts: [], txs: [], debts: [], categories: [], budgets: [] };

interface QuickAction {
  label: string;
  icon: IconName;
  color: string;
  onPress: () => void;
}

export default function DashboardScreen() {
  const { colors, settings, setConsolidatedCurrency } = useApp();
  const insets = useSafeAreaInsets();
  const today = todayISO();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const range = useMemo(() => monthRange(year, month), [year, month]);
  const prevRange = useMemo(() => {
    const p = addMonths(year, month, -1);
    return monthRange(p.year, p.month);
  }, [year, month]);

  const [chartCurrency, setChartCurrency] = useState<Currency>(settings.consolidatedCurrency);
  const [donutSelected, setDonutSelected] = useState<number | null>(null);

  const { data } = useQuery<DashboardData>(async () => {
    const [accounts, txs, debts, categories, budgets] = await Promise.all([
      listAccountsWithBalances(),
      listTransactions(),
      listDebts(),
      listCategories(),
      listBudgetsWithUsage(range),
    ]);
    return { accounts, txs, debts, categories, budgets };
  }, EMPTY);

  const view = useMemo(() => {
    const rate = settings.exchangeRate;
    const totals: Record<Currency, number> = { CRC: 0, USD: 0 };
    for (const account of data.accounts) totals[account.currency] += account.balance;

    const monthSummary = {
      CRC: summarizeRange(data.txs, range, 'CRC'),
      USD: summarizeRange(data.txs, range, 'USD'),
    };
    const prevSummary = {
      CRC: summarizeRange(data.txs, prevRange, 'CRC'),
      USD: summarizeRange(data.txs, prevRange, 'USD'),
    };

    const debtTotals = {
      owedToMe: { CRC: 0, USD: 0 },
      lentActive: { CRC: 0, USD: 0 },
      iOwe: { CRC: 0, USD: 0 },
    };
    for (const debt of data.debts) {
      if (debt.direction === 'owed_to_me') {
        debtTotals.owedToMe[debt.currency] += debt.outstanding;
        if (debt.effective_status !== 'paid') debtTotals.lentActive[debt.currency] += debt.principal;
      } else {
        debtTotals.iOwe[debt.currency] += debt.outstanding;
      }
    }

    const expenseByCategory = expensesByCategory(data.txs, range, chartCurrency).map((entry) => {
      const category = data.categories.find((c) => c.id === entry.categoryId);
      return {
        label: category?.name ?? 'Sin categoría',
        value: entry.total,
        color: category?.color ?? colors.textMuted,
      };
    });
    let donut = expenseByCategory;
    if (expenseByCategory.length > 6) {
      const top = expenseByCategory.slice(0, 5);
      const rest = expenseByCategory.slice(5).reduce((acc, item) => acc + item.value, 0);
      donut = [...top, { label: 'Otros', value: rest, color: colors.textFaint }];
    }

    const monthExpense = monthSummary[settings.consolidatedCurrency].expense;
    const prevExpense = prevSummary[settings.consolidatedCurrency].expense;
    const expenseChange = percentChange(monthExpense, prevExpense);

    return {
      totals,
      consolidated: consolidateBalance(totals, settings.consolidatedCurrency, rate),
      monthSummary,
      prevSummary,
      prevExpense,
      monthExpense,
      expenseChange,
      debtTotals,
      donut,
      recent: data.txs.slice(0, 6),
    };
  }, [data, range, prevRange, chartCurrency, colors.textMuted, colors.textFaint, settings.consolidatedCurrency, settings.exchangeRate]);

  const quickActions: QuickAction[] = [
    { label: 'Gasto', icon: 'arrow-up', color: colors.expense, onPress: () => router.push({ pathname: '/transaccion', params: { type: 'expense' } }) },
    { label: 'Ingreso', icon: 'arrow-down', color: colors.income, onPress: () => router.push({ pathname: '/transaccion', params: { type: 'income' } }) },
    { label: 'Prestar', icon: 'hand-left', color: colors.info, onPress: () => router.push({ pathname: '/deuda', params: { direction: 'owed_to_me' } }) },
    { label: 'Deuda', icon: 'hand-right', color: colors.warning, onPress: () => router.push({ pathname: '/deuda', params: { direction: 'i_owe' } }) },
    { label: 'Abono', icon: 'arrow-undo', color: colors.purple, onPress: () => router.push('/abono') },
  ];

  const prevLabel = formatMonthYear(addMonths(year, month, -1).year, addMonths(year, month, -1).month);
  const display = settings.consolidatedCurrency;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 130 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.flex}>
          <AppText variant="caption" color={colors.info} weight="700">FINANZAS CR</AppText>
          <AppText variant="title">Mis finanzas</AppText>
          <AppText variant="small" color={colors.textMuted}>{formatDateFull(today)}</AppText>
        </View>
        <Pressable
          onPress={() => router.push('/seguridad')}
          accessibilityLabel="Seguridad"
          style={[styles.headerButton, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Icon name="shield-checkmark" size={22} color={colors.info} />
        </Pressable>
      </View>

      <View style={styles.content}>
        {/* Saldo disponible consolidado */}
        <LinearGradient colors={['#3B82F6', '#1E40AF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balanceCard}>
          <View style={styles.rowBetween}>
            <AppText variant="label" color="rgba(255,255,255,0.85)">SALDO DISPONIBLE</AppText>
            <View style={styles.currencyToggle}>
              {CURRENCY_CODES.map((code) => (
                <Pressable
                  key={code}
                  onPress={() => setConsolidatedCurrency(code)}
                  style={[styles.currencyToggleItem, display === code && { backgroundColor: '#FFFFFF' }]}
                >
                  <AppText variant="caption" weight="700" color={display === code ? '#1E40AF' : 'rgba(255,255,255,0.9)'}>
                    {code}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
          <AppText
            color="#FFFFFF"
            weight="800"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ fontSize: 32, letterSpacing: -0.6 }}
          >
            {formatMoney(view.consolidated, display)}
          </AppText>
          <AppText variant="caption" color="rgba(255,255,255,0.8)">
            Balance consolidado en {display === 'CRC' ? 'colones' : 'dólares'} · TC {formatRate(settings.exchangeRate)} por $1
          </AppText>
          <View style={styles.balanceDivider} />
          <View style={styles.rowBetween}>
            <View>
              <AppText variant="caption" color="rgba(255,255,255,0.75)">Colones</AppText>
              <AppText weight="700" color="#FFFFFF">{formatMoney(view.totals.CRC, 'CRC')}</AppText>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <AppText variant="caption" color="rgba(255,255,255,0.75)">Dólares</AppText>
              <AppText weight="700" color="#FFFFFF">{formatMoney(view.totals.USD, 'USD')}</AppText>
            </View>
          </View>
        </LinearGradient>

        {/* Accesos rápidos */}
        <Card style={styles.quickCard}>
          {quickActions.map((action) => (
            <Pressable
              key={action.label}
              onPress={action.onPress}
              style={({ pressed }) => [styles.quickItem, pressed && { opacity: 0.65 }]}
            >
              <View style={[styles.quickIcon, { backgroundColor: action.color + '26' }]}>
                <Icon name={action.icon} size={20} color={action.color} />
              </View>
              <AppText variant="caption" weight="600" numberOfLines={1}>{action.label}</AppText>
            </Pressable>
          ))}
        </Card>

        {/* Ingresos y gastos del mes */}
        <View style={styles.row}>
          <Card style={styles.flex}>
            <View style={styles.cardTitleRow}>
              <View style={[styles.smallIcon, { backgroundColor: colors.incomeSoft }]}>
                <Icon name="arrow-down" size={15} color={colors.income} />
              </View>
              <AppText variant="small" color={colors.textMuted} numberOfLines={1}>Ingresos del mes</AppText>
            </View>
            <AppText weight="800" color={colors.income} numberOfLines={1} adjustsFontSizeToFit style={styles.bigNumber}>
              {formatMoney(view.monthSummary.CRC.income, 'CRC')}
            </AppText>
            <AppText variant="small" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(view.monthSummary.USD.income, 'USD')}
            </AppText>
          </Card>
          <Card style={styles.flex}>
            <View style={styles.cardTitleRow}>
              <View style={[styles.smallIcon, { backgroundColor: colors.expenseSoft }]}>
                <Icon name="arrow-up" size={15} color={colors.expense} />
              </View>
              <AppText variant="small" color={colors.textMuted} numberOfLines={1}>Gastos del mes</AppText>
            </View>
            <AppText weight="800" color={colors.expense} numberOfLines={1} adjustsFontSizeToFit style={styles.bigNumber}>
              {formatMoney(view.monthSummary.CRC.expense, 'CRC')}
            </AppText>
            <AppText variant="small" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(view.monthSummary.USD.expense, 'USD')}
            </AppText>
          </Card>
        </View>

        {/* Balance mensual y comparación */}
        <Card style={styles.gapCard}>
          <View style={styles.rowBetween}>
            <AppText variant="subtitle">Balance mensual</AppText>
            <AppText variant="caption" color={colors.textMuted}>{formatMonthYear(year, month)}</AppText>
          </View>
          {CURRENCY_CODES.map((code) => (
            <View key={code} style={styles.balanceRow}>
              <AppText variant="small" color={colors.textMuted}>{code === 'CRC' ? 'Colones' : 'Dólares'}</AppText>
              <AppText
                variant="body"
                weight="700"
                color={view.monthSummary[code].balance >= 0 ? colors.income : colors.expense}
              >
                {view.monthSummary[code].balance >= 0 ? '+' : ''}
                {formatMoney(view.monthSummary[code].balance, code)}
              </AppText>
            </View>
          ))}
          <View style={[styles.compareBox, { backgroundColor: colors.cardAlt }]}>
            <Icon
              name={view.expenseChange != null && view.expenseChange > 0 ? 'trending-up' : 'trending-down'}
              size={18}
              color={view.expenseChange != null && view.expenseChange > 0 ? colors.expense : colors.income}
            />
            <View style={styles.flex}>
              <AppText variant="small" weight="600">
                Gastos vs. mes anterior ({display === 'CRC' ? '₡' : '$'})
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {view.prevExpense === 0
                  ? `Sin gastos registrados en ${prevLabel}.`
                  : `${view.expenseChange != null ? formatPercent(view.expenseChange, { signed: true }) : '—'} frente a ${formatMoney(view.prevExpense, display)} en ${prevLabel}.`}
              </AppText>
            </View>
          </View>
        </Card>

        {/* Deudas */}
        <Card onPress={() => router.push('/deudas')} style={styles.gapCard}>
          <View style={styles.rowBetween}>
            <AppText variant="subtitle">Deudas</AppText>
            <View style={styles.rowSmall}>
              <AppText variant="caption" color={colors.info}>Ver detalle</AppText>
              <Icon name="chevron-forward" size={14} color={colors.info} />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.income}>ME DEBEN</AppText>
              <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(view.debtTotals.owedToMe.CRC, 'CRC')}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(view.debtTotals.owedToMe.USD, 'USD')}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.info}>HE PRESTADO</AppText>
              <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(view.debtTotals.lentActive.CRC, 'CRC')}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(view.debtTotals.lentActive.USD, 'USD')}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.warning}>DEBO</AppText>
              <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(view.debtTotals.iOwe.CRC, 'CRC')}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(view.debtTotals.iOwe.USD, 'USD')}
              </AppText>
            </View>
          </View>
          <AppText variant="caption" color={colors.textFaint}>
            Me deben: saldo por cobrar. He prestado: capital de préstamos activos. Debo: saldo por pagar.
          </AppText>
        </Card>

        {/* Gastos por categoría */}
        <Card style={styles.gapCard}>
          <View style={styles.rowBetween}>
            <AppText variant="subtitle">Gastos por categoría</AppText>
            <View style={styles.rowSmall}>
              {CURRENCY_CODES.map((code) => (
                <Chip
                  key={code}
                  label={code}
                  selected={chartCurrency === code}
                  onPress={() => {
                    setChartCurrency(code);
                    setDonutSelected(null);
                  }}
                />
              ))}
            </View>
          </View>
          {view.donut.length === 0 ? (
            <EmptyState
              icon="pie-chart-outline"
              title="Sin gastos este mes"
              message={`No hay gastos en ${chartCurrency === 'CRC' ? 'colones' : 'dólares'} para ${formatMonthYear(year, month)}.`}
            />
          ) : (
            <View style={styles.donutRow}>
              <DonutChart
                data={view.donut}
                selected={donutSelected}
                onSelect={setDonutSelected}
                size={156}
                thickness={20}
                centerCaption="Gastado"
                formatValue={(v) => formatMoney(v, chartCurrency, { decimals: false })}
              />
              <View style={styles.legend}>
                {view.donut.map((item, index) => {
                  const active = donutSelected === index;
                  return (
                    <Pressable
                      key={`${item.label}-${index}`}
                      onPress={() => setDonutSelected(active ? null : index)}
                      style={[styles.legendItem, active && { backgroundColor: colors.cardAlt }]}
                    >
                      <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                      <View style={styles.flex}>
                        <AppText variant="caption" weight="600" numberOfLines={1}>{item.label}</AppText>
                        <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                          {formatMoney(item.value, chartCurrency)}
                        </AppText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </Card>

        {/* Últimos movimientos */}
        <Card padded={false} style={styles.gapCard}>
          <View style={[styles.rowBetween, styles.recentHeader]}>
            <AppText variant="subtitle">Últimos movimientos</AppText>
            <Pressable onPress={() => router.push('/movimientos')} style={styles.rowSmall} hitSlop={8}>
              <AppText variant="caption" color={colors.info}>Ver todos</AppText>
              <Icon name="chevron-forward" size={14} color={colors.info} />
            </Pressable>
          </View>
          {view.recent.length === 0 ? (
            <EmptyState
              icon="receipt-outline"
              title="Aún no hay movimientos"
              message="Usa los accesos rápidos para registrar tu primer gasto o ingreso."
            />
          ) : (
            <View style={{ paddingHorizontal: spacing.sm, paddingBottom: spacing.sm }}>
              {view.recent.map((tx) => (
                <TransactionItem key={tx.id} tx={tx} onPress={() => openTransaction(tx)} />
              ))}
            </View>
          )}
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  balanceCard: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: 6,
    overflow: 'hidden',
  },
  balanceDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.25)',
    marginVertical: spacing.sm,
  },
  currencyToggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  currencyToggleItem: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rowSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  quickCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
  },
  quickItem: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  quickIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.sm,
  },
  smallIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigNumber: {
    fontSize: 18,
  },
  gapCard: {
    gap: spacing.md,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  compareBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  donutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  legend: {
    flex: 1,
    gap: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  recentHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
});
