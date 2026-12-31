import { useEffect, useRef, useState } from 'react';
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
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import {
  createAccount,
  deleteAccount,
  getAccount,
  getAccountReferenceCount,
  updateAccount,
} from '@/db/accounts';
import type { Account } from '@/db/types';
import { ACCOUNT_COLORS, ACCOUNT_ICONS } from '@/constants/categories';
import { CURRENCIES, CURRENCY_CODES, amountToInput, parseAmount, type Currency } from '@/domain/money';
import { AppInput, AppText, Button, Card, Icon, ScreenHeader, SegmentedControl, type IconName } from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { radius, spacing } from '@/theme/theme';

interface QueryData {
  account: Account | null;
  refCount: number;
}

export default function CuentaScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = params.id ? Number(params.id) : null;
  const { colors, settings, refresh } = useApp();

  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<Currency>(settings.defaultCurrency);
  const [initialText, setInitialText] = useState('0');
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [icon, setIcon] = useState<IconName>('wallet');
  const [error, setError] = useState<string | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const initialized = useRef(false);

  const { data, loading } = useQuery<QueryData>(
    async () => {
      if (!editId) return { account: null, refCount: 0 };
      const [account, refCount] = await Promise.all([getAccount(editId), getAccountReferenceCount(editId)]);
      return { account, refCount };
    },
    { account: null, refCount: 0 },
  );

  useEffect(() => {
    if (loading || initialized.current) return;
    initialized.current = true;
    if (editId) {
      if (!data.account) {
        Alert.alert('Cuenta no encontrada', 'Es posible que ya se haya eliminado.', [
          { text: 'Volver', onPress: () => router.back() },
        ]);
        return;
      }
      setName(data.account.name);
      setCurrency(data.account.currency);
      setInitialText(amountToInput(data.account.initial_balance));
      setColor(data.account.color ?? ACCOUNT_COLORS[0]);
      setIcon((data.account.icon as IconName | null) ?? 'wallet');
    }
  }, [data, loading, editId]);

  const inUse = (data.refCount ?? 0) > 0;
  const lockCurrency = !!editId && inUse;

  const save = async () => {
    setError(null);
    setBalanceError(null);
    if (!name.trim()) {
      setError('Escribe un nombre para la cuenta.');
      return;
    }
    const initial = initialText.trim() === '' ? 0 : parseAmount(initialText);
    if (initial == null) {
      setBalanceError('Escribe un saldo inicial válido. Ejemplo: 50000 o 50.000,00');
      return;
    }
    setSaving(true);
    try {
      const input = { name, currency, initialBalance: initial, icon, color };
      if (editId) await updateAccount(editId, input);
      else await createAccount(input);
      refresh();
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!editId) return;
    Alert.alert(
      'Eliminar cuenta',
      `¿Seguro que quieres eliminar "${name}"? Solo se puede eliminar si no tiene movimientos, deudas ni abonos asociados.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccount(editId);
              refresh();
              router.back();
            } catch (e) {
              Alert.alert('No se pudo eliminar', errorMessage(e));
            }
          },
        },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title={editId ? 'Editar cuenta' : 'Nueva cuenta'}
        subtitle="Nombre, moneda y saldo inicial"
        back
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Card style={styles.card}>
            <AppInput
              label="Nombre de la cuenta"
              value={name}
              onChangeText={(text) => {
                setName(text);
                if (error) setError(null);
              }}
              placeholder="Ej. Banco Nacional, Efectivo, Ahorros"
              icon="wallet-outline"
              error={error}
              maxLength={40}
            />

            <View>
              <AppText variant="label" style={{ marginBottom: 6 }}>MONEDA</AppText>
              <SegmentedControl
                options={CURRENCY_CODES.map((code) => ({
                  label: code === 'CRC' ? 'Colones (₡)' : 'Dólares ($)',
                  value: code,
                }))}
                value={currency}
                onChange={(value) => setCurrency(value as Currency)}
              />
              {lockCurrency ? (
                <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 6 }}>
                  La moneda no se puede cambiar porque la cuenta ya tiene movimientos.
                </AppText>
              ) : null}
            </View>

            <View>
              <AppText variant="label" style={{ marginBottom: 6 }}>SALDO INICIAL ({CURRENCIES[currency].code})</AppText>
              <View style={[styles.amountBox, { backgroundColor: colors.inputBg, borderColor: balanceError ? colors.expense : colors.border }]}>
                <AppText weight="800" color={colors.textMuted} style={{ fontSize: 24 }}>
                  {CURRENCIES[currency].symbol}
                </AppText>
                <TextInput
                  value={initialText}
                  onChangeText={(text) => {
                    setInitialText(text);
                    if (balanceError) setBalanceError(null);
                  }}
                  placeholder="0"
                  placeholderTextColor={colors.textFaint}
                  keyboardType="decimal-pad"
                  maxLength={15}
                  style={[styles.amountInput, { color: colors.text }]}
                />
              </View>
              {balanceError ? (
                <AppText variant="caption" color={colors.expense} style={{ marginTop: 4 }}>{balanceError}</AppText>
              ) : (
                <AppText variant="caption" color={colors.textFaint} style={{ marginTop: 4 }}>
                  Es el dinero que tienes hoy en esta cuenta. El saldo actual se calcula sumando y restando los movimientos.
                </AppText>
              )}
            </View>

            <View>
              <AppText variant="label" style={{ marginBottom: 8 }}>ICONO</AppText>
              <View style={styles.grid}>
                {ACCOUNT_ICONS.map((item) => {
                  const active = icon === item;
                  return (
                    <Pressable
                      key={item}
                      onPress={() => setIcon(item as IconName)}
                      style={[
                        styles.iconOption,
                        { backgroundColor: active ? color : colors.cardAlt, borderColor: active ? color : colors.border },
                      ]}
                    >
                      <Icon name={item as IconName} size={20} color={active ? '#FFFFFF' : colors.textMuted} />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View>
              <AppText variant="label" style={{ marginBottom: 8 }}>COLOR</AppText>
              <View style={styles.grid}>
                {ACCOUNT_COLORS.map((item) => {
                  const active = color === item;
                  return (
                    <Pressable
                      key={item}
                      onPress={() => setColor(item)}
                      style={[styles.colorOption, { backgroundColor: item, borderColor: active ? colors.text : 'transparent' }]}
                    >
                      {active ? <Icon name="checkmark" size={16} color="#FFFFFF" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Card>

          <Button title={editId ? 'Guardar cambios' : 'Crear cuenta'} onPress={save} loading={saving} icon="checkmark" />
          {editId ? <Button title="Eliminar cuenta" onPress={remove} variant="danger" icon="trash-outline" /> : null}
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
    minHeight: 60,
  },
  amountInput: {
    flex: 1,
    fontSize: 26,
    fontWeight: '800',
    paddingVertical: spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  iconOption: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorOption: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
