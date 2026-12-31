import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listDebts } from '@/db/debts';
import type { DebtWithDetails } from '@/db/types';
import { DEBT_STATUS_LABELS, type DebtDirection, type DebtStatus } from '@/domain/finance';
import { formatMoney, type Currency } from '@/domain/money';
import { AppText, Card, Chip, EmptyState, Icon, ScreenHeader, SegmentedControl } from '@/components/ui';
import { DebtCard } from '@/components/DebtCard';
import { radius, spacing } from '@/theme/theme';

const STATUS_FILTERS: { label: string; value: 'all' | DebtStatus }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Pendientes', value: 'pending' },
  { label: 'Parciales', value: 'partial' },
  { label: 'Vencidos', value: 'overdue' },
  { label: 'Pagados', value: 'paid' },
];

export default function DeudasScreen() {
  const { colors } = useApp();
  const [direction, setDirection] = useState<DebtDirection>('owed_to_me');
  const [statusFilter, setStatusFilter] = useState<'all' | DebtStatus>('all');

  const { data, loading } = useQuery<DebtWithDetails[]>(async () => listDebts(), []);

  const directionDebts = useMemo(() => data.filter((d) => d.direction === direction), [data, direction]);

  const counts = useMemo(() => {
    const result: Record<'all' | DebtStatus, number> = { all: directionDebts.length, pending: 0, partial: 0, overdue: 0, paid: 0 };
    for (const debt of directionDebts) result[debt.effective_status] += 1;
    return result;
  }, [directionDebts]);

  const summary = useMemo(() => {
    const pending: Record<Currency, number> = { CRC: 0, USD: 0 };
    for (const debt of directionDebts) pending[debt.currency] += debt.outstanding;
    return {
      pending,
      active: directionDebts.filter((d) => d.effective_status !== 'paid').length,
      overdue: directionDebts.filter((d) => d.effective_status === 'overdue').length,
    };
  }, [directionDebts]);

  const visible = statusFilter === 'all' ? directionDebts : directionDebts.filter((d) => d.effective_status === statusFilter);
  const isOwedToMe = direction === 'owed_to_me';

  const openNew = () => router.push({ pathname: '/deuda', params: { direction } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Deudas"
        subtitle="Dinero que te deben y dinero que debes"
        right={
          <Pressable
            onPress={openNew}
            accessibilityLabel={isOwedToMe ? 'Nuevo préstamo' : 'Nueva deuda'}
            style={[styles.addButton, { backgroundColor: colors.primary }]}
          >
            <Icon name="add" size={24} color="#FFFFFF" />
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SegmentedControl
          options={[
            { label: 'Me deben', value: 'owed_to_me', icon: 'hand-left-outline', color: colors.info },
            { label: 'Debo', value: 'i_owe', icon: 'hand-right-outline', color: colors.warning },
          ]}
          value={direction}
          onChange={(value) => {
            setDirection(value as DebtDirection);
            setStatusFilter('all');
          }}
        />
        <AppText variant="caption" color={colors.textMuted}>
          {isOwedToMe
            ? 'Me deben: dinero que prestaste y todavía no te devuelven.'
            : 'Debo: dinero que te prestaron y todavía no pagas.'}
        </AppText>

        <Card style={{ gap: spacing.sm }}>
          <View style={styles.rowBetween}>
            <AppText variant="label" color={colors.textMuted}>
              {isOwedToMe ? 'TOTAL POR COBRAR' : 'TOTAL POR PAGAR'}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {summary.active} activas · {summary.overdue} vencidas
            </AppText>
          </View>
          <View style={styles.pendingRow}>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.textMuted}>Colones</AppText>
              <AppText variant="subtitle" weight="800" color={isOwedToMe ? colors.income : colors.warning} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(summary.pending.CRC, 'CRC')}
              </AppText>
            </View>
            <View style={[styles.flex, { alignItems: 'flex-end' }]}>
              <AppText variant="caption" color={colors.textMuted}>Dólares</AppText>
              <AppText variant="subtitle" weight="800" color={isOwedToMe ? colors.income : colors.warning} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(summary.pending.USD, 'USD')}
              </AppText>
            </View>
          </View>
        </Card>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {STATUS_FILTERS.map((filter) => (
            <Chip
              key={filter.value}
              label={`${filter.label}${counts[filter.value] > 0 ? ` (${counts[filter.value]})` : ''}`}
              selected={statusFilter === filter.value}
              onPress={() => setStatusFilter(filter.value)}
              color={isOwedToMe ? colors.info : colors.warning}
            />
          ))}
        </ScrollView>

        {visible.length === 0 ? (
          <EmptyState
            icon={isOwedToMe ? 'hand-left-outline' : 'hand-right-outline'}
            title={
              loading
                ? 'Cargando...'
                : counts.all === 0
                  ? isOwedToMe
                    ? 'No has prestado dinero'
                    : 'No tienes deudas registradas'
                  : 'Sin resultados en este filtro'
            }
            message={
              counts.all === 0
                ? isOwedToMe
                  ? 'Registra un préstamo para saber quién te debe, cuánto y desde cuándo.'
                  : 'Registra el dinero que te prestaron para llevar el control de tus abonos.'
                : 'Elige otro estado para ver tus deudas.'
            }
            actionLabel={counts.all === 0 ? (isOwedToMe ? 'Nuevo préstamo' : 'Nueva deuda') : undefined}
            onAction={counts.all === 0 ? openNew : undefined}
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {visible.map((debt) => (
              <DebtCard key={debt.id} debt={debt} onPress={() => router.push({ pathname: '/deuda/[id]', params: { id: String(debt.id) } })} />
            ))}
          </View>
        )}

        <AppText variant="caption" color={colors.textFaint} align="center" style={{ marginTop: spacing.sm }}>
          Los préstamos pagados se conservan con su historial de abonos.
        </AppText>
      </ScrollView>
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
    paddingBottom: 130,
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  pendingRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  chips: {
    gap: spacing.sm,
    paddingRight: spacing.lg,
  },
});
