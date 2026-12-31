import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { deleteDebt, deletePayment, getDebt, listPayments } from '@/db/debts';
import type { DebtPaymentWithDetails, DebtWithDetails } from '@/db/types';
import { formatDateLong, todayISO } from '@/domain/dates';
import { formatMoney } from '@/domain/money';
import { AppText, Button, Card, EmptyState, Icon, ProgressBar, ScreenHeader } from '@/components/ui';
import { StatusBadge, debtStatusColor, initials } from '@/components/DebtCard';
import { errorMessage } from '@/utils/errors';
import { radius, spacing } from '@/theme/theme';

interface QueryData {
  debt: DebtWithDetails | null;
  payments: DebtPaymentWithDetails[];
}

const EMPTY: QueryData = { debt: null, payments: [] };

function DetailRow({ icon, label, value }: { icon: 'calendar-outline' | 'time-outline' | 'wallet-outline' | 'document-text-outline' | 'chatbubble-ellipses-outline'; label: string; value: string }) {
  const { colors } = useApp();
  return (
    <View style={styles.detailRow}>
      <Icon name={icon} size={16} color={colors.textMuted} />
      <AppText variant="small" color={colors.textMuted} style={styles.detailLabel}>{label}</AppText>
      <AppText variant="small" weight="600" style={styles.flex}>{value}</AppText>
    </View>
  );
}

export default function DeudaDetalleScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = Number(params.id);
  const { colors, refresh } = useApp();

  const { data, loading } = useQuery<QueryData>(async () => {
    if (!Number.isFinite(id)) return EMPTY;
    const debt = await getDebt(id);
    const payments = debt ? await listPayments(id) : [];
    return { debt, payments };
  }, EMPTY, [id]);

  const debt = data.debt;

  if (!debt) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Deuda" back />
        {loading ? (
          <AppText variant="small" color={colors.textMuted} align="center" style={{ marginTop: spacing.xl }}>Cargando...</AppText>
        ) : (
          <EmptyState icon="alert-circle-outline" title="Deuda no encontrada" message="Es posible que se haya eliminado." />
        )}
      </View>
    );
  }

  const isOwedToMe = debt.direction === 'owed_to_me';
  const status = debt.effective_status;
  const statusColor = debtStatusColor(status, colors);
  const progress = debt.principal > 0 ? debt.paid / debt.principal : 0;
  const overdue = status === 'overdue';

  const onDeleteDebt = () => {
    Alert.alert(
      'Eliminar deuda',
      `Se eliminarán el préstamo, sus ${data.payments.length} abono(s) y los movimientos de cuenta asociados. Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDebt(debt.id);
              refresh();
              router.back();
            } catch (error) {
              Alert.alert('No se pudo eliminar', errorMessage(error));
            }
          },
        },
      ],
    );
  };

  const onDeletePayment = (payment: DebtPaymentWithDetails) => {
    Alert.alert(
      'Eliminar abono',
      `¿Eliminar el abono de ${formatMoney(payment.amount, debt.currency)} del ${formatDateLong(payment.date)}? El saldo pendiente se recalculará.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePayment(payment.id);
              refresh();
            } catch (error) {
              Alert.alert('No se pudo eliminar', errorMessage(error));
            }
          },
        },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title={debt.person_name}
        subtitle={isOwedToMe ? 'Dinero que te deben' : 'Dinero que debes'}
        back
        right={
          <Pressable
            onPress={() => router.push({ pathname: '/deuda', params: { id: String(debt.id) } })}
            accessibilityLabel="Editar deuda"
            style={[styles.headerButton, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Icon name="create-outline" size={20} color={colors.text} />
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Resumen */}
        <Card style={styles.card}>
          <View style={styles.topRow}>
            <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
              <AppText variant="subtitle" weight="800" color={colors.info}>{initials(debt.person_name)}</AppText>
            </View>
            <View style={styles.flex}>
              <Pressable onPress={() => router.push({ pathname: '/persona/[id]', params: { id: String(debt.person_id) } })}>
                <AppText variant="subtitle" numberOfLines={1}>{debt.person_name}</AppText>
              </Pressable>
              <AppText variant="small" color={colors.textMuted}>{debt.reason?.trim() || (isOwedToMe ? 'Préstamo que hiciste' : 'Dinero que te prestaron')}</AppText>
            </View>
            <StatusBadge status={status} />
          </View>

          <View>
            <AppText variant="label" color={colors.textMuted}>SALDO PENDIENTE</AppText>
            <AppText variant="display" weight="800" color={status === 'paid' ? colors.income : statusColor} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(debt.outstanding, debt.currency)}
            </AppText>
          </View>

          <View style={styles.amountsRow}>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.textMuted}>MONTO ORIGINAL</AppText>
              <AppText variant="body" weight="700" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(debt.principal, debt.currency)}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.textMuted}>TOTAL ABONADO</AppText>
              <AppText variant="body" weight="700" color={colors.income} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(debt.paid, debt.currency)}
              </AppText>
            </View>
          </View>

          <View style={styles.progressWrap}>
            <ProgressBar value={progress} color={statusColor} height={8} />
            <AppText variant="caption" color={colors.textMuted}>
              {Math.round(Math.min(progress, 1) * 100)} % pagado
            </AppText>
          </View>
        </Card>

        {/* Acciones */}
        <View style={styles.actions}>
          <Button
            title="Registrar abono"
            icon="add"
            onPress={() => router.push({ pathname: '/abono', params: { debtId: String(debt.id) } })}
            disabled={debt.outstanding <= 0}
            style={styles.flex}
          />
          <Button title="Eliminar" icon="trash-outline" variant="secondary" onPress={onDeleteDebt} />
        </View>
        {debt.outstanding <= 0 ? (
          <AppText variant="caption" color={colors.income} align="center">
            Este préstamo está pagado por completo. Su historial se conserva.
          </AppText>
        ) : null}

        {/* Detalles */}
        <Card style={styles.card}>
          <AppText variant="subtitle">Detalles</AppText>
          <DetailRow
            icon="calendar-outline"
            label={isOwedToMe ? 'Prestado el' : 'Recibido el'}
            value={formatDateLong(debt.loan_date)}
          />
          <DetailRow
            icon="time-outline"
            label={isOwedToMe ? 'Devolución esperada' : 'Vencimiento'}
            value={
              debt.due_date
                ? `${formatDateLong(debt.due_date)}${overdue ? ` · Vencido (hoy ${formatDateLong(todayISO())})` : ''}`
                : 'Sin fecha límite'
            }
          />
          {debt.account_name ? (
            <DetailRow
              icon="wallet-outline"
              label={isOwedToMe ? 'Salió de' : 'Entró a'}
              value={debt.account_name}
            />
          ) : null}
          {debt.reason ? <DetailRow icon="document-text-outline" label="Motivo" value={debt.reason} /> : null}
          {debt.notes ? <DetailRow icon="chatbubble-ellipses-outline" label="Notas" value={debt.notes} /> : null}
        </Card>

        {/* Abonos */}
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="subtitle">Abonos</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {data.payments.length} {data.payments.length === 1 ? 'abono' : 'abonos'}
            </AppText>
          </View>
          {data.payments.length === 0 ? (
            <AppText variant="small" color={colors.textMuted}>
              Aún no hay abonos registrados para este préstamo.
            </AppText>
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
                    +{formatMoney(payment.amount, debt.currency)}
                  </AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    {formatDateLong(payment.date)}
                    {payment.account_name ? ` · ${payment.account_name}` : ''}
                  </AppText>
                  {payment.notes ? (
                    <AppText variant="caption" color={colors.textFaint}>{payment.notes}</AppText>
                  ) : null}
                </View>
                <Pressable onPress={() => onDeletePayment(payment)} hitSlop={10} accessibilityLabel="Eliminar abono">
                  <Icon name="trash-outline" size={18} color={colors.textFaint} />
                </Pressable>
              </View>
            ))
          )}
        </Card>

        {/* Historial de la persona */}
        <Card onPress={() => router.push({ pathname: '/persona/[id]', params: { id: String(debt.person_id) } })} style={styles.personLink}>
          <View style={[styles.paymentIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon name="person-outline" size={18} color={colors.info} />
          </View>
          <View style={styles.flex}>
            <AppText variant="body" weight="600">Historial de {debt.person_name}</AppText>
            <AppText variant="caption" color={colors.textMuted}>Todos los préstamos y abonos de esta persona</AppText>
          </View>
          <Icon name="chevron-forward" size={18} color={colors.textFaint} />
        </Card>

        <AppText variant="caption" color={colors.textFaint} align="center">
          Solo se guarda un movimiento por préstamo y uno por abono, así nunca se cuentan dos veces.
        </AppText>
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
    gap: spacing.md,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  progressWrap: {
    gap: 6,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  detailLabel: {
    width: 128,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  personLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
  },
});
