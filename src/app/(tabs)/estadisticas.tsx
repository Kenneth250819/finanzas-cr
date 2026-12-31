import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listTransactions } from '@/db/transactions';
import { listAccounts } from '@/db/accounts';
import { listCategories } from '@/db/categories';
import { listDebts } from '@/db/debts';
import type { Account, Category, DebtWithDetails, TransactionRow } from '@/db/types';
import { addMonths, formatMonthYear, todayISO, type DateRange } from '@/domain/dates';
import { summarizeRange } from '@/domain/finance';
import {
  balanceEvolution,
  dailyBuckets,
  expensesByBuckets,
  expensesByCategory,
  incomeExpenseByBuckets,
  monthlyBuckets,
  rangeForMode,
  sumByType,
  weeklyBuckets,
} from '@/domain/stats';
import { CURRENCY_CODES, formatMoney, formatPercent, type Currency } from '@/domain/money';
import { AppText, Card, Chip, EmptyState, Icon, ScreenHeader, SegmentedControl } from '@/components/ui';
import { DonutChart } from '@/components/charts/DonutChart';
import { BarChart } from '@/components/charts/BarChart';
import { LineChart } from '@/components/charts/LineChart';
import { spacing } from '@/theme/theme';

interface QueryData {
  txs: TransactionRow[];
  accounts: Account[];
  categories: Category[];
  debts: DebtWithDetails[];
}

const EMPTY: QueryData = { txs: [], accounts: [], categories: [], debts: [] };

export default function EstadisticasScreen() {
  const { colors, settings } = useApp();
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [currency, setCurrency] = useState<Currency>(settings.consolidatedCurrency);
  const [donutSelected, setDonutSelected] = useState<number | null>(null);

  const { data } = useQuery<QueryData>(async () => {
    const [txs, accounts, categories, debts] = await Promise.all([
      listTransactions(),
      listAccounts(),
      listCategories(),
      listDebts(),
    ]);
    return { txs, accounts, categories, debts };
  }, EMPTY);

  const now = new Date();
  const isCurrent =
    mode === 'month'
      ? cursor.year === now.getFullYear() && cursor.month === now.getMonth()
      : cursor.year === now.getFullYear();

  const goPrev = () => {
    if (mode === 'month') setCursor({ ...addMonths(cursor.year, cursor.month, -1) });
    else setCursor({ year: cursor.year - 1, month: cursor.month });
  };
  const goNext = () => {
    if (isCurrent) return;
    if (mode === 'month') setCursor({ ...addMonths(cursor.year, cursor.month, 1) });
    else setCursor({ year: cursor.year + 1, month: cursor.month });
  };

  const view = useMemo(() => {
    const range: DateRange = rangeForMode(mode, cursor.year, cursor.month);
    const kpi = summarizeRange(data.txs, range, currency);
    const days = dailyBuckets(cursor.year, cursor.month);
    const weeks = weeklyBuckets(cursor.year, cursor.month);
    const months = monthlyBuckets(cursor.year);
    const comparisonBuckets = mode === 'month' ? weeks : months;
    const incomeExpense = incomeExpenseByBuckets(data.txs, comparisonBuckets, currency);
    const evolutionBuckets = mode === 'month' ? days : months;
    const evolution = balanceEvolution(
      data.accounts.map((a) => ({ id: a.id, currency: a.currency, initial_balance: a.initial_balance })),
      data.txs,
      currency,
      evolutionBuckets,
      range.from,
    );

    const ranked = expensesByCategory(data.txs, range, currency).map((entry) => {
      const category = data.categories.find((c) => c.id === entry.categoryId);
      return {
        label: category?.name ?? 'Sin categoría',
        value: entry.total,
        color: category?.color ?? colors.textMuted,
        percent: kpi.expense > 0 ? entry.total / kpi.expense : 0,
      };
    });
    let donut = ranked;
    if (ranked.length > 6) {
      const top = ranked.slice(0, 5);
      const rest = ranked.slice(5).reduce((acc, item) => acc + item.value, 0);
      donut = [...top, { label: 'Otros', value: rest, color: colors.textFaint, percent: kpi.expense > 0 ? rest / kpi.expense : 0 }];
    }

    const daily = expensesByBuckets(data.txs, days, currency);
    const weekly = expensesByBuckets(data.txs, weeks, currency);
    const monthly = expensesByBuckets(data.txs, months, currency);

    const debtStats = {
      lent: sumByType(data.txs, range, currency, 'loan_out'),
      recovered: sumByType(data.txs, range, currency, 'payment_in'),
      owedToMe: data.debts.filter((d) => d.direction === 'owed_to_me' && d.currency === currency).reduce((a, d) => a + d.outstanding, 0),
      iOwe: data.debts.filter((d) => d.direction === 'i_owe' && d.currency === currency).reduce((a, d) => a + d.outstanding, 0),
    };

    return { range, kpi, incomeExpense, evolution, ranked, donut, daily, weekly, monthly, debtStats };
  }, [data, mode, cursor.year, cursor.month, currency, colors.textMuted, colors.textFaint]);

  const fmt = (value: number) => formatMoney(value, currency, { decimals: false });
  const periodLabel = mode === 'month' ? formatMonthYear(cursor.year, cursor.month) : String(cursor.year);
  const today = todayISO();
  const hasData =
    view.kpi.income > 0 ||
    view.kpi.expense > 0 ||
    view.debtStats.lent > 0 ||
    view.debtStats.recovered > 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Estadísticas" subtitle="Consultas mensuales y anuales" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SegmentedControl
          options={[
            { label: 'Mensual', value: 'month', icon: 'calendar-outline' },
            { label: 'Anual', value: 'year', icon: 'stats-chart-outline' },
          ]}
          value={mode}
          onChange={(value) => {
            setMode(value as 'month' | 'year');
            setDonutSelected(null);
          }}
        />

        <Card style={styles.periodCard}>
          <Pressable onPress={goPrev} style={[styles.navButton, { backgroundColor: colors.cardAlt }]} hitSlop={8}>
            <Icon name="chevron-back" size={20} color={colors.text} />
          </Pressable>
          <AppText variant="subtitle" numberOfLines={1} style={styles.flex} align="center">
            {periodLabel}
          </AppText>
          <Pressable
            onPress={goNext}
            disabled={isCurrent}
            style={[styles.navButton, { backgroundColor: colors.cardAlt, opacity: isCurrent ? 0.3 : 1 }]}
            hitSlop={8}
          >
            <Icon name="chevron-forward" size={20} color={colors.text} />
          </Pressable>
        </Card>

        <SegmentedControl
          options={CURRENCY_CODES.map((code) => ({
            label: code === 'CRC' ? 'Colones (₡)' : 'Dólares ($)',
            value: code,
          }))}
          value={currency}
          onChange={(value) => {
            setCurrency(value as Currency);
            setDonutSelected(null);
          }}
        />

        {/* KPIs */}
        <View style={styles.kpiRow}>
          <Card style={styles.flex}>
            <AppText variant="caption" color={colors.textMuted}>INGRESOS</AppText>
            <AppText weight="800" color={colors.income} numberOfLines={1} adjustsFontSizeToFit style={styles.kpiValue}>
              {fmt(view.kpi.income)}
            </AppText>
          </Card>
          <Card style={styles.flex}>
            <AppText variant="caption" color={colors.textMuted}>GASTOS</AppText>
            <AppText weight="800" color={colors.expense} numberOfLines={1} adjustsFontSizeToFit style={styles.kpiValue}>
              {fmt(view.kpi.expense)}
            </AppText>
          </Card>
        </View>
        <Card style={styles.balanceCard}>
          <View style={styles.flex}>
            <AppText variant="caption" color={colors.textMuted}>BALANCE DEL PERÍODO</AppText>
            <AppText variant="small" color={colors.textMuted}>
              {view.kpi.income > 0
                ? `Ahorras ${formatPercent(view.kpi.balance / view.kpi.income)} de tus ingresos.`
                : 'Sin ingresos registrados en el período.'}
            </AppText>
          </View>
          <AppText
            variant="subtitle"
            weight="800"
            color={view.kpi.balance >= 0 ? colors.income : colors.expense}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ maxWidth: '50%' }}
          >
            {view.kpi.balance >= 0 ? '+' : ''}
            {formatMoney(view.kpi.balance, currency)}
          </AppText>
        </Card>

        {!hasData ? (
          <Card>
            <EmptyState
              icon="bar-chart-outline"
              title="Sin datos en este período"
              message={`No hay movimientos en ${currency === 'CRC' ? 'colones' : 'dólares'} para ${periodLabel}. Cambia el período o la moneda.`}
            />
          </Card>
        ) : (
          <>
            {/* Ingresos vs gastos */}
            <Card style={styles.chartCard}>
              <View>
                <AppText variant="subtitle">Ingresos frente a gastos</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {mode === 'month' ? 'Por semana del mes' : 'Por mes del año'} · Toca una barra para ver el detalle
                </AppText>
              </View>
              <BarChart
                labels={view.incomeExpense.labels}
                series={[
                  { values: view.incomeExpense.first, color: colors.income, label: 'Ingresos' },
                  { values: view.incomeExpense.second, color: colors.expense, label: 'Gastos' },
                ]}
                formatValue={fmt}
              />
            </Card>

            {/* Evolución del saldo */}
            <Card style={styles.chartCard}>
              <View>
                <AppText variant="subtitle">Evolución del saldo</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Saldo de tus cuentas en {currency === 'CRC' ? 'colones' : 'dólares'} al cierre de cada {mode === 'month' ? 'día' : 'mes'} · Toca la línea
                </AppText>
              </View>
              <LineChart
                labels={view.evolution.labels}
                values={view.evolution.values}
                color={colors.info}
                formatValue={(v) => formatMoney(v, currency)}
              />
            </Card>

            {/* Categorías donde más gasto */}
            <Card style={styles.chartCard}>
              <View>
                <AppText variant="subtitle">Categorías donde más gasto</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Toca un segmento o la lista para ver el detalle
                </AppText>
              </View>
              {view.ranked.length === 0 ? (
                <EmptyState icon="pie-chart-outline" title="Sin gastos" message="No hay gastos en esta moneda y período." />
              ) : (
                <>
                  <View style={styles.donutRow}>
                    <DonutChart
                      data={view.donut}
                      selected={donutSelected}
                      onSelect={setDonutSelected}
                      size={150}
                      thickness={20}
                      centerCaption="Gastado"
                      formatValue={fmt}
                    />
                    <View style={styles.ranked}>
                      {view.ranked.slice(0, 7).map((item, index) => {
                        const selectable = index < view.donut.length;
                        const active = donutSelected === index;
                        return (
                          <Pressable
                            key={`${item.label}-${index}`}
                            onPress={() => selectable && setDonutSelected(active ? null : index)}
                            style={[styles.rankedItem, active && { backgroundColor: colors.cardAlt }]}
                          >
                            <View style={[styles.dot, { backgroundColor: item.color }]} />
                            <View style={styles.flex}>
                              <AppText variant="caption" weight="600" numberOfLines={1}>{item.label}</AppText>
                              <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                                {formatMoney(item.value, currency)}
                              </AppText>
                            </View>
                            <AppText variant="caption" weight="700" color={colors.textMuted}>
                              {formatPercent(item.percent)}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                  <View style={styles.rankedFull}>
                    {view.ranked.map((item, index) => (
                      <View key={`${item.label}-bar-${index}`} style={styles.rankedBarRow}>
                        <View style={[styles.dot, { backgroundColor: item.color }]} />
                        <AppText variant="caption" style={styles.rankedBarLabel} numberOfLines={1}>{item.label}</AppText>
                        <View style={[styles.barTrack, { backgroundColor: colors.cardAlt }]}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                backgroundColor: item.color,
                                width: `${Math.max(Math.min(item.percent, 1) * 100, 2)}%`,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </Card>

            {/* Gastos por día / semana / mes */}
            {mode === 'month' ? (
              <>
                <Card style={styles.chartCard}>
                  <View>
                    <AppText variant="subtitle">Gastos diarios</AppText>
                    <AppText variant="caption" color={colors.textMuted}>Total gastado por día · Toca un día</AppText>
                  </View>
                  <BarChart labels={view.daily.labels} series={[{ values: view.daily.values, color: colors.expense }]} formatValue={fmt} />
                </Card>
                <Card style={styles.chartCard}>
                  <View>
                    <AppText variant="subtitle">Gastos semanales</AppText>
                    <AppText variant="caption" color={colors.textMuted}>Semanas del mes (S1 a S5) · Toca una semana</AppText>
                  </View>
                  <BarChart labels={view.weekly.labels} series={[{ values: view.weekly.values, color: colors.warning }]} formatValue={fmt} />
                </Card>
              </>
            ) : (
              <Card style={styles.chartCard}>
                <View>
                  <AppText variant="subtitle">Gastos mensuales</AppText>
                  <AppText variant="caption" color={colors.textMuted}>Total gastado por mes del año · Toca un mes</AppText>
                </View>
                <BarChart labels={view.monthly.labels} series={[{ values: view.monthly.values, color: colors.expense }]} formatValue={fmt} />
              </Card>
            )}
          </>
        )}

        {/* Préstamos */}
        <Card style={styles.chartCard}>
          <View>
            <AppText variant="subtitle">Dinero prestado y recuperado</AppText>
            <AppText variant="caption" color={colors.textMuted}>Movimientos del período en {currency === 'CRC' ? 'colones' : 'dólares'}</AppText>
          </View>
          <BarChart
            labels={['Prestado', 'Recuperado']}
            series={[
              { values: [view.debtStats.lent, 0], color: colors.info, label: 'Prestado' },
              { values: [0, view.debtStats.recovered], color: colors.income, label: 'Recuperado' },
            ]}
            height={150}
            formatValue={fmt}
          />
          <View style={styles.debtStats}>
            <View style={styles.debtStat}>
              <Icon name="hand-left-outline" size={16} color={colors.info} />
              <AppText variant="caption" color={colors.textMuted}>Prestado en el período</AppText>
              <AppText variant="small" weight="700" color={colors.info}>{formatMoney(view.debtStats.lent, currency)}</AppText>
            </View>
            <View style={styles.debtStat}>
              <Icon name="arrow-undo-outline" size={16} color={colors.income} />
              <AppText variant="caption" color={colors.textMuted}>Recuperado en el período</AppText>
              <AppText variant="small" weight="700" color={colors.income}>{formatMoney(view.debtStats.recovered, currency)}</AppText>
            </View>
            <View style={styles.debtStat}>
              <Icon name="alert-circle-outline" size={16} color={colors.warning} />
              <AppText variant="caption" color={colors.textMuted}>Deudas pendientes (hoy)</AppText>
              <AppText variant="small" weight="700" color={colors.warning}>Te deben {formatMoney(view.debtStats.owedToMe, currency)}</AppText>
              <AppText variant="small" weight="700" color={colors.expense}>Debes {formatMoney(view.debtStats.iOwe, currency)}</AppText>
            </View>
          </View>
        </Card>

        <AppText variant="caption" color={colors.textFaint} align="center">
          Estadísticas al {today}. Los saldos consolidados usan el tipo de cambio manual de Ajustes ({settings.exchangeRate}).
        </AppText>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 130,
    gap: spacing.md,
  },
  periodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  kpiValue: {
    fontSize: 17,
    marginTop: 4,
  },
  balanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  chartCard: {
    gap: spacing.md,
  },
  donutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  ranked: {
    flex: 1,
    gap: 1,
  },
  rankedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  rankedFull: {
    gap: spacing.sm,
  },
  rankedBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rankedBarLabel: {
    width: 112,
  },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: 8,
    borderRadius: 4,
  },
  debtStats: {
    gap: spacing.md,
  },
  debtStat: {
    gap: 2,
  },
});
