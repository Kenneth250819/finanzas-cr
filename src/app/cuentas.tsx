import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listAccountsWithBalances } from '@/db/accounts';
import type { AccountWithBalance } from '@/db/types';
import { formatMoney, type Currency } from '@/domain/money';
import { AppText, Button, Card, EmptyState, Icon, ScreenHeader, type IconName } from '@/components/ui';
import { spacing } from '@/theme/theme';

export default function CuentasScreen() {
  const { colors } = useApp();
  const { data } = useQuery<AccountWithBalance[]>(async () => listAccountsWithBalances(), []);

  const totals = useMemo(() => {
    const result: Record<Currency, number> = { CRC: 0, USD: 0 };
    for (const account of data) result[account.currency] += account.balance;
    return result;
  }, [data]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Cuentas y billeteras"
        subtitle="Efectivo, bancos y ahorros"
        back
        right={
          <Pressable
            onPress={() => router.push('/cuenta')}
            accessibilityLabel="Nueva cuenta"
            style={[styles.addButton, { backgroundColor: colors.primary }]}
          >
            <Icon name="add" size={24} color="#FFFFFF" />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="label" color={colors.textMuted}>TOTAL DISPONIBLE POR MONEDA</AppText>
          <View style={styles.totalsRow}>
            <View style={styles.flex}>
              <AppText variant="caption" color={colors.textMuted}>Colones (CRC)</AppText>
              <AppText variant="subtitle" weight="800" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(totals.CRC, 'CRC')}
              </AppText>
            </View>
            <View style={[styles.flex, { alignItems: 'flex-end' }]}>
              <AppText variant="caption" color={colors.textMuted}>Dólares (USD)</AppText>
              <AppText variant="subtitle" weight="800" numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(totals.USD, 'USD')}
              </AppText>
            </View>
          </View>
        </Card>

        <Button
          title="Transferir entre cuentas"
          icon="swap-horizontal"
          variant="secondary"
          onPress={() => router.push({ pathname: '/transaccion', params: { type: 'transfer' } })}
        />

        {data.length === 0 ? (
          <EmptyState
            icon="wallet-outline"
            title="No tienes cuentas"
            message="Crea una cuenta o billetera para registrar tus movimientos."
            actionLabel="Nueva cuenta"
            onAction={() => router.push('/cuenta')}
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {data.map((account) => (
              <Card key={account.id} onPress={() => router.push({ pathname: '/cuenta', params: { id: String(account.id) } })}>
                <View style={styles.accountRow}>
                  <View style={[styles.iconWrap, { backgroundColor: (account.color ?? colors.info) + '26' }]}>
                    <Icon name={(account.icon as IconName | null) ?? 'wallet'} size={20} color={account.color ?? colors.info} />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="body" weight="700" numberOfLines={1}>{account.name}</AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      {account.currency === 'CRC' ? 'Colones' : 'Dólares'} · Saldo inicial {formatMoney(account.initial_balance, account.currency)}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}>
                    <AppText
                      variant="body"
                      weight="800"
                      color={account.balance < 0 ? colors.expense : colors.text}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatMoney(account.balance, account.currency)}
                    </AppText>
                    <AppText variant="caption" color={colors.textFaint}>Saldo actual</AppText>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}

        <AppText variant="caption" color={colors.textFaint} align="center">
          El saldo actual es el saldo inicial más ingresos, menos gastos, más o menos transferencias, préstamos y abonos de la cuenta.
          Las transferencias entre cuentas no se cuentan como ingreso ni como gasto.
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
  addButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
