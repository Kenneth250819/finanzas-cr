import { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listTransactions } from '@/db/transactions';
import { listCategories } from '@/db/categories';
import { listAccounts } from '@/db/accounts';
import { listPeople } from '@/db/debts';
import type { Account, Category, Person, TransactionRow } from '@/db/types';
import { formatDateShort, relativeDayLabel, todayISO } from '@/domain/dates';
import {
  TX_TYPE_LABELS,
  TX_TYPES,
  filterTransactions,
  periodRange,
  type PeriodFilter,
  type TxType,
} from '@/domain/finance';
import { CURRENCY_CODES, formatMoney, type Currency } from '@/domain/money';
import {
  AppInput,
  AppModal,
  AppText,
  Button,
  Chip,
  DateField,
  EmptyState,
  ScreenHeader,
  SelectField,
  SegmentedControl,
} from '@/components/ui';
import { TransactionRow as TransactionItem } from '@/components/TransactionRow';
import { openTransaction } from '@/utils/navigation';
import { spacing } from '@/theme/theme';

interface FilterState {
  period: PeriodFilter;
  from: string | null;
  to: string | null;
  type: TxType | 'all';
  currency: Currency | 'all';
  categoryId: number | null;
  personId: number | null;
  accountId: number | null;
}

const INITIAL_FILTERS: FilterState = {
  period: 'all',
  from: null,
  to: null,
  type: 'all',
  currency: 'all',
  categoryId: null,
  personId: null,
  accountId: null,
};

const PERIOD_OPTIONS: { label: string; value: PeriodFilter }[] = [
  { label: 'Todo', value: 'all' },
  { label: 'Día', value: 'day' },
  { label: 'Semana', value: 'week' },
  { label: 'Mes', value: 'month' },
  { label: 'Año', value: 'year' },
  { label: 'Rango', value: 'custom' },
];

interface QueryData {
  txs: TransactionRow[];
  categories: Category[];
  accounts: Account[];
  people: Person[];
}

const EMPTY: QueryData = { txs: [], categories: [], accounts: [], people: [] };

export default function MovimientosScreen() {
  const { colors } = useApp();
  const today = todayISO();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);

  const { data } = useQuery<QueryData>(async () => {
    const [txs, categories, accounts, people] = await Promise.all([
      listTransactions(),
      listCategories(),
      listAccounts(),
      listPeople(),
    ]);
    return { txs, categories, accounts, people };
  }, EMPTY);

  const filtered = useMemo(
    () => filterTransactions(data.txs, { ...filters, search }, today),
    [data.txs, filters, search, today],
  );

  const sections = useMemo(() => {
    const map = new Map<string, TransactionRow[]>();
    for (const tx of filtered) {
      const list = map.get(tx.date);
      if (list) list.push(tx);
      else map.set(tx.date, [tx]);
    }
    return Array.from(map.entries()).map(([date, items]) => ({ title: date, data: items }));
  }, [filtered]);

  const totals = useMemo(() => {
    const result = {
      CRC: { income: 0, expense: 0 },
      USD: { income: 0, expense: 0 },
    };
    for (const tx of filtered) {
      if (tx.type === 'income') result[tx.currency].income += tx.amount;
      if (tx.type === 'expense') result[tx.currency].expense += tx.amount;
    }
    return result;
  }, [filtered]);

  const patch = (partial: Partial<FilterState>) => setFilters((prev) => ({ ...prev, ...partial }));

  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (filters.period !== 'all') {
    const label = PERIOD_OPTIONS.find((p) => p.value === filters.period)?.label ?? '';
    activeChips.push({
      key: 'period',
      label: filters.period === 'custom' && filters.from && filters.to ? `${formatDateShort(filters.from)} – ${formatDateShort(filters.to)}` : label,
      clear: () => patch({ period: 'all', from: null, to: null }),
    });
  }
  if (filters.type !== 'all') {
    activeChips.push({ key: 'type', label: TX_TYPE_LABELS[filters.type], clear: () => patch({ type: 'all' }) });
  }
  if (filters.currency !== 'all') {
    activeChips.push({ key: 'currency', label: filters.currency, clear: () => patch({ currency: 'all' }) });
  }
  if (filters.categoryId != null) {
    activeChips.push({
      key: 'category',
      label: data.categories.find((c) => c.id === filters.categoryId)?.name ?? 'Categoría',
      clear: () => patch({ categoryId: null }),
    });
  }
  if (filters.personId != null) {
    activeChips.push({
      key: 'person',
      label: data.people.find((p) => p.id === filters.personId)?.name ?? 'Persona',
      clear: () => patch({ personId: null }),
    });
  }
  if (filters.accountId != null) {
    activeChips.push({
      key: 'account',
      label: data.accounts.find((a) => a.id === filters.accountId)?.name ?? 'Cuenta',
      clear: () => patch({ accountId: null }),
    });
  }
  const activeCount = activeChips.length;
  const hasAnyFilter = activeCount > 0 || search.trim().length > 0;

  const customInvalid =
    filters.period === 'custom' && !!filters.from && !!filters.to && filters.from > filters.to;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Movimientos" subtitle="Historial completo de tus finanzas" />

      <View style={styles.controls}>
        <AppInput
          placeholder="Buscar por descripción, categoría, persona..."
          value={search}
          onChangeText={setSearch}
          icon="search"
          autoCorrect={false}
          returnKeyType="search"
        />
        <View style={styles.controlsRow}>
          <Button
            title={activeCount > 0 ? `Filtros (${activeCount})` : 'Filtros'}
            icon="options-outline"
            variant={activeCount > 0 ? 'primary' : 'secondary'}
            small
            onPress={() => setFilterOpen(true)}
          />
          {hasAnyFilter ? (
            <Button
              title="Limpiar"
              icon="close"
              variant="ghost"
              small
              onPress={() => {
                setFilters(INITIAL_FILTERS);
                setSearch('');
              }}
            />
          ) : null}
          <AppText variant="caption" color={colors.textMuted} style={styles.count}>
            {filtered.length} {filtered.length === 1 ? 'movimiento' : 'movimientos'}
          </AppText>
        </View>
        {activeChips.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {activeChips.map((chip) => (
              <Chip key={chip.key} label={`${chip.label} ✕`} selected onPress={chip.clear} />
            ))}
          </ScrollView>
        ) : null}
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.id)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 130, paddingHorizontal: spacing.lg }}
        showsVerticalScrollIndicator={false}
        renderSectionHeader={({ section }) => (
          <View style={[styles.sectionHeader, { backgroundColor: colors.bg }]}>
            <AppText variant="label" color={colors.info}>
              {relativeDayLabel(section.title, today).toUpperCase()}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>{formatDateShort(section.title)}</AppText>
          </View>
        )}
        renderItem={({ item }) => <TransactionItem tx={item} onPress={() => openTransaction(item)} showDate />}
        ListHeaderComponent={
          filtered.length > 0 ? (
            <View style={[styles.totals, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.flex}>
                <AppText variant="caption" color={colors.income}>INGRESOS</AppText>
                <AppText variant="small" weight="700" color={colors.income} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMoney(totals.CRC.income, 'CRC')}
                </AppText>
                <AppText variant="caption" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMoney(totals.USD.income, 'USD')}
                </AppText>
              </View>
              <View style={styles.flex}>
                <AppText variant="caption" color={colors.expense}>GASTOS</AppText>
                <AppText variant="small" weight="700" color={colors.expense} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMoney(totals.CRC.expense, 'CRC')}
                </AppText>
                <AppText variant="caption" color={colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMoney(totals.USD.expense, 'USD')}
                </AppText>
              </View>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            icon="file-tray-outline"
            title={hasAnyFilter ? 'Sin resultados' : 'Aún no hay movimientos'}
            message={
              hasAnyFilter
                ? 'Prueba con otros filtros o limpia la búsqueda.'
                : 'Registra tu primer gasto o ingreso con el botón +.'
            }
          />
        }
      />

      <AppModal
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filtrar movimientos"
        footer={
          <View style={styles.footerRow}>
            <Button title="Limpiar filtros" variant="secondary" onPress={() => setFilters(INITIAL_FILTERS)} style={styles.flex} />
            <Button title="Aplicar" onPress={() => setFilterOpen(false)} style={styles.flex} />
          </View>
        }
      >
        <AppText variant="label" style={styles.groupLabel}>PERÍODO</AppText>
        <View style={styles.wrapRow}>
          {PERIOD_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={filters.period === option.value}
              onPress={() => patch({ period: option.value })}
            />
          ))}
        </View>
        {filters.period === 'custom' ? (
          <View style={{ marginTop: spacing.md }}>
            <DateField label="Desde" value={filters.from} onChange={(v) => patch({ from: v })} placeholder="Fecha inicial" />
            <DateField
              label="Hasta"
              value={filters.to}
              onChange={(v) => patch({ to: v })}
              placeholder="Fecha final"
              error={customInvalid ? 'La fecha final debe ser igual o posterior a la inicial.' : null}
            />
          </View>
        ) : null}

        <AppText variant="label" style={styles.groupLabel}>TIPO DE MOVIMIENTO</AppText>
        <SelectField
          value={filters.type}
          options={[
            { label: 'Todos los tipos', value: 'all' },
            ...TX_TYPES.map((type) => ({ label: TX_TYPE_LABELS[type], value: type })),
          ]}
          onChange={(value) => patch({ type: value as TxType | 'all' })}
        />

        <AppText variant="label" style={styles.groupLabel}>MONEDA</AppText>
        <SegmentedControl
          options={[
            { label: 'Todas', value: 'all' },
            ...CURRENCY_CODES.map((code) => ({ label: code === 'CRC' ? 'Colones (₡)' : 'Dólares ($)', value: code })),
          ]}
          value={filters.currency}
          onChange={(value) => patch({ currency: value as Currency | 'all' })}
        />

        <AppText variant="label" style={[styles.groupLabel, { marginTop: spacing.lg }]}>CATEGORÍA, PERSONA O CUENTA</AppText>
        <SelectField
          label="Categoría"
          value={filters.categoryId != null ? String(filters.categoryId) : null}
          options={data.categories.map((c) => ({
            label: c.name,
            value: String(c.id),
            subtitle: c.kind === 'expense' ? 'Gasto' : 'Ingreso',
            icon: c.icon as never,
            color: c.color,
          }))}
          onChange={(value) => patch({ categoryId: Number(value) })}
          onClear={() => patch({ categoryId: null })}
          allowClear
          clearLabel="Todas las categorías"
          placeholder="Todas las categorías"
        />
        <SelectField
          label="Persona"
          value={filters.personId != null ? String(filters.personId) : null}
          options={data.people.map((p) => ({ label: p.name, value: String(p.id), icon: 'person-outline' as never }))}
          onChange={(value) => patch({ personId: Number(value) })}
          onClear={() => patch({ personId: null })}
          allowClear
          clearLabel="Todas las personas"
          placeholder="Todas las personas"
        />
        <SelectField
          label="Cuenta o billetera"
          value={filters.accountId != null ? String(filters.accountId) : null}
          options={data.accounts.map((a) => ({
            label: a.name,
            value: String(a.id),
            subtitle: a.currency,
            icon: (a.icon as never) ?? 'wallet',
            color: a.color ?? colors.info,
          }))}
          onChange={(value) => patch({ accountId: Number(value) })}
          onClear={() => patch({ accountId: null })}
          allowClear
          clearLabel="Todas las cuentas"
          placeholder="Todas las cuentas"
        />
        <AppText variant="caption" color={colors.textFaint} style={{ marginBottom: spacing.md }}>
          Los préstamos y abonos aparecen como movimientos y se pueden filtrar por persona.
        </AppText>
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  controls: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  count: {
    marginLeft: 'auto',
  },
  chipRow: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    paddingRight: spacing.lg,
  },
  totals: {
    flexDirection: 'row',
    gap: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  groupLabel: {
    marginBottom: spacing.sm,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
