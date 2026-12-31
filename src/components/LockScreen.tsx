import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppProvider';
import { useSecurity } from '@/context/SecurityProvider';
import { AppText, Icon, type IconName } from '@/components/ui';
import { spacing } from '@/theme/theme';

const PIN_LENGTH = 4;

/** Full screen lock gate shown when the app requires the PIN. */
export function LockScreen() {
  const { colors } = useApp();
  const { status, biometricEnabled, biometricAvailable, verifyPin, unlockWithBiometric } = useSecurity();
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const promptedRef = useRef(false);

  const locked = status === 'locked';

  useEffect(() => {
    if (!locked) {
      setPin('');
      setError(null);
      promptedRef.current = false;
      return;
    }
    if (!promptedRef.current && biometricEnabled && biometricAvailable) {
      promptedRef.current = true;
      unlockWithBiometric();
    }
  }, [locked, biometricEnabled, biometricAvailable, unlockWithBiometric]);

  const submit = useCallback(
    async (candidate: string) => {
      setChecking(true);
      const ok = await verifyPin(candidate);
      setChecking(false);
      if (!ok) {
        setError('PIN incorrecto. Inténtalo de nuevo.');
        setPin('');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      }
      // On success the provider changes status to unlocked and the modal closes.
    },
    [verifyPin],
  );

  const pressDigit = (digit: string) => {
    if (checking) return;
    setError(null);
    Haptics.selectionAsync().catch(() => undefined);
    setPin((prev) => {
      if (prev.length >= PIN_LENGTH) return prev;
      const next = prev + digit;
      if (next.length === PIN_LENGTH) submit(next);
      return next;
    });
  };

  const pressDelete = () => {
    if (checking) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const key = (digit: string) => (
    <Pressable
      key={digit}
      onPress={() => pressDigit(digit)}
      style={({ pressed }) => [
        styles.key,
        { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <AppText style={styles.keyText}>{digit}</AppText>
    </Pressable>
  );

  const bioKey = () => {
    if (!biometricEnabled || !biometricAvailable) return <View style={styles.key} />;
    return (
      <Pressable
        onPress={() => unlockWithBiometric()}
        style={({ pressed }) => [
          styles.key,
          { backgroundColor: colors.primarySoft, borderColor: colors.primary, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Icon name="finger-print" size={28} color={colors.info} />
      </Pressable>
    );
  };

  return (
    <Modal visible={locked} animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.top}>
          <View style={[styles.logo, { backgroundColor: colors.primarySoft }]}>
            <Icon name="lock-closed" size={30} color={colors.info} />
          </View>
          <AppText variant="title">Finanzas CR</AppText>
          <AppText variant="small" color={colors.textMuted}>
            Ingresa tu PIN para continuar
          </AppText>
        </View>

        <View style={styles.middle}>
          <View style={styles.dots}>
            {Array.from({ length: PIN_LENGTH }).map((_, index) => (
              <View
                key={index}
                style={[
                  styles.dot,
                  {
                    borderColor: error ? colors.expense : colors.info,
                    backgroundColor: index < pin.length ? (error ? colors.expense : colors.info) : 'transparent',
                  },
                ]}
              />
            ))}
          </View>
          <AppText variant="small" color={error ? colors.expense : colors.textFaint} style={{ minHeight: 20 }}>
            {error ?? (checking ? 'Verificando...' : ' ')}
          </AppText>
        </View>

        <View style={styles.keypad}>
          {['1', '2', '3'].map(key)}
          {['4', '5', '6'].map(key)}
          {['7', '8', '9'].map(key)}
          {bioKey()}
          {key('0')}
          <Pressable
            onPress={pressDelete}
            style={({ pressed }) => [
              styles.key,
              { backgroundColor: 'transparent', borderColor: 'transparent', opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Icon name="arrow-back" size={24} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
  },
  top: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  middle: {
    alignItems: 'center',
    gap: spacing.md,
  },
  dots: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    width: 300,
    gap: spacing.md,
  },
  key: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  keyText: {
    fontSize: 26,
    fontWeight: '600',
  },
});
