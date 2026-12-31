import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/context/AppProvider';
import { useSecurity } from '@/context/SecurityProvider';
import { useQuery } from '@/hooks/useQuery';
import { listAccountsWithBalances } from '@/db/accounts';
import { listCategories } from '@/db/categories';
import { listBudgetsWithUsage } from '@/db/budgets';
import { listExchangeRates, setExchangeRate } from '@/db/settings';
import type { ExchangeRateEntry } from '@/db/types';
import { formatDateShort, monthRange } from '@/domain/dates';
import { CURRENCY_CODES, formatRate, type Currency } from '@/domain/money';
import { AppInput, AppText, Button, Card, Icon, ScreenHeader, SegmentedControl, type IconName } from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { radius, spacing } from '@/theme/theme';

interface SettingRowProps {
  icon: IconName;
  color: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
}

function SettingRow({ icon, color, title, subtitle, onPress }: SettingRowProps) {
  const { colors } = useApp();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <View style={[styles.rowIcon, { backgroundColor: color + '24' }]}>
        <Icon name={icon} size={19} color={color} />
      </View>
      <View style={styles.flex}>
        <AppText variant="body" weight="600">{title}</AppText>
        {subtitle ? (
          <AppText variant="small" color={colors.textMuted} numberOfLines={2}>{subtitle}</AppText>
        ) : null}
      </View>
      <Icon name="chevron-forward" size={18} color={colors.textFaint} />
    </Pressable>
  );
}

export default function AjustesScreen() {
  const { colors, settings, setTheme, setConsolidatedCurrency, reloadSettings, refresh } = useApp();
  const security = useSecurity();
  const [rateText, setRateText] = useState(String(settings.exchangeRate));
  const [savingRate, setSavingRate] = useState(false);
  const [rateMessage, setRateMessage] = useState<string | null>(null);

  useEffect(() => {
    setRateText(String(settings.exchangeRate));
  }, [settings.exchangeRate]);

  const { data } = useQuery(async () => {
    const now = new Date();
    const [accounts, categories, budgets, rates] = await Promise.all([
      listAccountsWithBalances(),
      listCategories(),
      listBudgetsWithUsage(monthRange(now.getFullYear(), now.getMonth())),
      listExchangeRates(4),
    ]);
    return { accounts, categories, budgets, rates };
  }, { accounts: [], categories: [], budgets: [], rates: [] as ExchangeRateEntry[] });

  const securitySubtitle = useMemo(() => {
    if (!security.hasPin) return 'Sin PIN. Configura uno para proteger tus datos.';
    const lock =
      security.autoLockMinutes === 1 ? '1 minuto' : `${security.autoLockMinutes} minutos`;
    return `PIN activo · Bloqueo tras ${lock}${security.biometricEnabled ? ' · Biometría activa' : ''}`;
  }, [security.hasPin, security.autoLockMinutes, security.biometricEnabled]);

  const saveRate = async () => {
    setRateMessage(null);
    const parsed = Number(rateText.trim().replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      Alert.alert('Tipo de cambio inválido', 'Escribe cuántos colones equivale a 1 dólar. Ejemplo: 510,50');
      return;
    }
    if (parsed > 1000000) {
      Alert.alert('Tipo de cambio inválido', 'El valor es demasiado alto. Revisa la cifra.');
      return;
    }
    setSavingRate(true);
    try {
      await setExchangeRate(parsed);
      await reloadSettings();
      refresh();
      setRateMessage(`Tipo de cambio guardado: ${formatRate(parsed)} por $1.`);
    } catch (error) {
      Alert.alert('No se pudo guardar', errorMessage(error));
    } finally {
      setSavingRate(false);
    }
  };

  const changeConsolidated = async (currency: Currency) => {
    try {
      await setConsolidatedCurrency(currency);
    } catch (error) {
      Alert.alert('No se pudo cambiar', errorMessage(error));
    }
  };

  const changeTheme = async (mode: 'dark' | 'light') => {
    try {
      await setTheme(mode);
    } catch (error) {
      Alert.alert('No se pudo cambiar el tema', errorMessage(error));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Ajustes" subtitle="Personaliza y protege tu información" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Apariencia */}
        <Card style={styles.card}>
          <AppText variant="label" color={colors.textMuted}>APARIENCIA</AppText>
          <SegmentedControl
            options={[
              { label: 'Oscuro', value: 'dark', icon: 'moon-outline' },
              { label: 'Claro', value: 'light', icon: 'sunny-outline' },
            ]}
            value={settings.theme}
            onChange={(value) => changeTheme(value as 'dark' | 'light')}
          />
        </Card>

        {/* Seguridad */}
        <Card padded={false} style={styles.listCard}>
          <SettingRow
            icon="shield-checkmark-outline"
            color={colors.info}
            title="PIN, biometría y bloqueo"
            subtitle={securitySubtitle}
            onPress={() => router.push('/seguridad')}
          />
        </Card>

        {/* Tipo de cambio */}
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <AppText variant="subtitle">Tipo de cambio manual</AppText>
              <AppText variant="small" color={colors.textMuted}>
                1 dólar = {formatRate(settings.exchangeRate)}. Se usa para el balance consolidado y las transferencias entre monedas.
              </AppText>
            </View>
          </View>
          <View style={styles.rateRow}>
            <View style={styles.flex}>
              <AppInput
                label="Colones por 1 dólar (CRC)"
                value={rateText}
                onChangeText={setRateText}
                keyboardType="decimal-pad"
                icon="cash-outline"
                placeholder="510"
                error={null}
              />
            </View>
            <Button title="Guardar" onPress={saveRate} loading={savingRate} small style={styles.rateButton} />
          </View>
          {rateMessage ? (
            <AppText variant="small" color={colors.income}>{rateMessage}</AppText>
          ) : null}
          <View style={styles.divider} />
          <AppText variant="label" color={colors.textMuted}>BALANCE CONSOLIDADO EN</AppText>
          <SegmentedControl
            options={CURRENCY_CODES.map((code) => ({
              label: code === 'CRC' ? 'Colones (₡)' : 'Dólares ($)',
              value: code,
            }))}
            value={settings.consolidatedCurrency}
            onChange={(value) => changeConsolidated(value as Currency)}
          />
          <AppText variant="caption" color={colors.textMuted}>
            Los saldos en colones y dólares siempre se muestran por separado. La conversión solo se usa en el balance consolidado.
          </AppText>
          {data.rates.length > 0 ? (
            <View style={styles.history}>
              <AppText variant="label" color={colors.textMuted}>HISTORIAL DE TIPOS DE CAMBIO</AppText>
              {data.rates.map((entry) => (
                <View key={entry.id} style={styles.historyRow}>
                  <AppText variant="small" color={colors.textMuted}>
                    {formatDateShort(entry.effective_at.slice(0, 10))}
                  </AppText>
                  <AppText variant="small" weight="600" numberOfLines={1} style={styles.flex}>
                    {entry.note ?? 'Tipo de cambio manual'}
                  </AppText>
                  <AppText variant="small" weight="700">{formatRate(entry.rate)}</AppText>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        {/* Catálogos */}
        <Card padded={false} style={styles.listCard}>
          <SettingRow
            icon="wallet-outline"
            color={colors.income}
            title="Cuentas y billeteras"
            subtitle={`${data.accounts.length} cuentas · transferencias entre cuentas`}
            onPress={() => router.push('/cuentas')}
          />
          <View style={[styles.separator, { backgroundColor: colors.border }]} />
          <SettingRow
            icon="pricetags-outline"
            color={colors.warning}
            title="Categorías"
            subtitle={`${data.categories.length} categorías de gastos e ingresos`}
            onPress={() => router.push('/categorias')}
          />
          <View style={[styles.separator, { backgroundColor: colors.border }]} />
          <SettingRow
            icon="pie-chart-outline"
            color={colors.purple}
            title="Presupuestos mensuales"
            subtitle={`${data.budgets.length} presupuestos configurados`}
            onPress={() => router.push('/presupuestos')}
          />
        </Card>

        {/* Datos */}
        <Card padded={false} style={styles.listCard}>
          <SettingRow
            icon="cloud-upload-outline"
            color={colors.info}
            title="Copias de seguridad y CSV"
            subtitle="Copia cifrada, restauración y exportación para Excel"
            onPress={() => router.push('/respaldo')}
          />
        </Card>

        <Card style={styles.card}>
          <View style={styles.aboutRow}>
            <View style={[styles.aboutLogo, { backgroundColor: colors.primarySoft }]}>
              <Icon name="wallet" size={22} color={colors.info} />
            </View>
            <View style={styles.flex}>
              <AppText variant="body" weight="700">Finanzas CR · Versión 1.0.0</AppText>
              <AppText variant="small" color={colors.textMuted}>
                Funciona 100 % sin conexión. Tus datos se guardan solo en este dispositivo con SQLite.
              </AppText>
            </View>
          </View>
        </Card>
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
  card: {
    gap: spacing.md,
  },
  listCard: {
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: spacing.lg + 40 + spacing.md,
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  rateButton: {
    marginBottom: spacing.md,
    minHeight: 50,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(148,163,184,0.25)',
  },
  history: {
    gap: 6,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  aboutLogo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
