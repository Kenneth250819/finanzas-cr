import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useApp } from '@/context/AppProvider';
import { useSecurity } from '@/context/SecurityProvider';
import { AUTO_LOCK_OPTIONS } from '@/constants/categories';
import { AppInput, AppText, Button, Card, Chip, Icon, ScreenHeader } from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { spacing } from '@/theme/theme';

const PIN_PATTERN = /^\d{4}$/;

export default function SeguridadScreen() {
  const { colors } = useApp();
  const security = useSecurity();
  const {
    hasPin,
    biometricEnabled,
    biometricAvailable,
    autoLockMinutes,
    setPin,
    changePin,
    disablePin,
    setBiometricEnabled,
    setAutoLockMinutes,
  } = security;

  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [changeCurrent, setChangeCurrent] = useState('');
  const [changeNew, setChangeNew] = useState('');
  const [changeConfirm, setChangeConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [disablePinText, setDisablePinText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const createPin = async () => {
    setPinError(null);
    if (!PIN_PATTERN.test(newPin)) {
      setPinError('El PIN debe tener exactamente 4 dígitos.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('Los dos PIN no coinciden.');
      return;
    }
    setBusy('create');
    try {
      await setPin(newPin);
      setNewPin('');
      setConfirmPin('');
      Alert.alert('PIN creado', 'Cada vez que abras la app se te pedirá este PIN.');
    } catch (e) {
      setPinError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const updatePin = async () => {
    setPinError(null);
    if (!PIN_PATTERN.test(changeCurrent)) {
      setPinError('Escribe tu PIN actual de 4 dígitos.');
      return;
    }
    if (!PIN_PATTERN.test(changeNew)) {
      setPinError('El PIN nuevo debe tener exactamente 4 dígitos.');
      return;
    }
    if (changeNew !== changeConfirm) {
      setPinError('Los dos PIN nuevos no coinciden.');
      return;
    }
    setBusy('change');
    try {
      await changePin(changeCurrent, changeNew);
      setChangeCurrent('');
      setChangeNew('');
      setChangeConfirm('');
      Alert.alert('PIN actualizado', 'Usa tu nuevo PIN la próxima vez que se bloquee la app.');
    } catch (e) {
      setPinError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const removePin = () => {
    if (!PIN_PATTERN.test(disablePinText)) {
      setPinError('Escribe tu PIN actual de 4 dígitos para desactivarlo.');
      return;
    }
    Alert.alert(
      'Desactivar PIN',
      'Si desactivas el PIN, la app dejará de pedir acceso al abrirla. ¿Continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desactivar',
          style: 'destructive',
          onPress: async () => {
            setPinError(null);
            setBusy('disable');
            try {
              await disablePin(disablePinText);
              setDisablePinText('');
              Alert.alert('PIN desactivado', 'Puedes volver a crear un PIN cuando quieras.');
            } catch (e) {
              setPinError(errorMessage(e));
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  const toggleBiometric = async (value: boolean) => {
    try {
      await setBiometricEnabled(value);
    } catch (e) {
      Alert.alert('Biometría', errorMessage(e));
    }
  };

  const changeAutoLock = async (minutes: number) => {
    try {
      await setAutoLockMinutes(minutes);
    } catch (e) {
      Alert.alert('Bloqueo automático', errorMessage(e));
    }
  };

  const digitProps = {
    keyboardType: 'number-pad' as const,
    secureTextEntry: true,
    maxLength: 4,
    autoCorrect: false,
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Seguridad" subtitle="PIN, biometría y bloqueo automático" back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Card style={styles.statusCard}>
            <View style={[styles.statusIcon, { backgroundColor: hasPin ? colors.incomeSoft : colors.warningSoft }]}>
              <Icon name={hasPin ? 'shield-checkmark' : 'shield-outline'} size={24} color={hasPin ? colors.income : colors.warning} />
            </View>
            <View style={styles.flex}>
              <AppText variant="subtitle">{hasPin ? 'Protección activada' : 'Sin PIN de acceso'}</AppText>
              <AppText variant="small" color={colors.textMuted}>
                {hasPin
                  ? 'La app pide tu PIN al abrirla y después del tiempo de inactividad.'
                  : 'Crea un PIN de 4 dígitos para proteger tu información financiera.'}
              </AppText>
            </View>
          </Card>

          {!hasPin ? (
            <Card style={styles.card}>
              <AppText variant="subtitle">Crear PIN</AppText>
              <AppInput label="Nuevo PIN (4 dígitos)" value={newPin} onChangeText={(t) => setNewPin(t.replace(/\D/g, ''))} placeholder="••••" icon="key-outline" {...digitProps} />
              <AppInput label="Confirmar PIN" value={confirmPin} onChangeText={(t) => setConfirmPin(t.replace(/\D/g, ''))} placeholder="••••" icon="key-outline" {...digitProps} />
              <Button title="Crear PIN" icon="lock-closed-outline" onPress={createPin} loading={busy === 'create'} />
            </Card>
          ) : (
            <>
              <Card style={styles.card}>
                <AppText variant="subtitle">Cambiar PIN</AppText>
                <AppInput label="PIN actual" value={changeCurrent} onChangeText={(t) => setChangeCurrent(t.replace(/\D/g, ''))} placeholder="••••" icon="lock-closed-outline" {...digitProps} />
                <AppInput label="PIN nuevo (4 dígitos)" value={changeNew} onChangeText={(t) => setChangeNew(t.replace(/\D/g, ''))} placeholder="••••" icon="key-outline" {...digitProps} />
                <AppInput label="Confirmar PIN nuevo" value={changeConfirm} onChangeText={(t) => setChangeConfirm(t.replace(/\D/g, ''))} placeholder="••••" icon="key-outline" {...digitProps} />
                <Button title="Cambiar PIN" icon="checkmark" onPress={updatePin} loading={busy === 'change'} />
              </Card>

              <Card style={styles.card}>
                <AppText variant="subtitle">Desactivar PIN</AppText>
                <AppText variant="small" color={colors.textMuted}>
                  Al desactivarlo también se desactiva la biometría. Tus datos seguirán guardados en el dispositivo.
                </AppText>
                <AppInput label="PIN actual" value={disablePinText} onChangeText={(t) => setDisablePinText(t.replace(/\D/g, ''))} placeholder="••••" icon="lock-closed-outline" {...digitProps} />
                <Button title="Desactivar PIN" icon="trash-outline" variant="danger" onPress={removePin} loading={busy === 'disable'} />
              </Card>
            </>
          )}

          {pinError ? (
            <AppText variant="small" color={colors.expense} align="center">{pinError}</AppText>
          ) : null}

          <Card style={styles.card}>
            <View style={styles.switchRow}>
              <View style={[styles.statusIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="finger-print" size={22} color={colors.info} />
              </View>
              <View style={styles.flex}>
                <AppText variant="subtitle">Desbloqueo con biometría</AppText>
                <AppText variant="small" color={colors.textMuted}>
                  {!hasPin
                    ? 'Crea primero un PIN para poder activar la biometría.'
                    : biometricAvailable
                      ? 'Usa tu huella o rostro para desbloquear la app.'
                      : 'Este dispositivo no tiene biometría disponible o configurada.'}
                </AppText>
              </View>
              <Switch
                value={biometricEnabled}
                onValueChange={toggleBiometric}
                disabled={!hasPin || !biometricAvailable}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>
          </Card>

          <Card style={styles.card}>
            <AppText variant="subtitle">Bloqueo automático</AppText>
            <AppText variant="small" color={colors.textMuted}>
              Tiempo de inactividad con la app en segundo plano antes de pedir el PIN otra vez.
            </AppText>
            <View style={styles.chips}>
              {AUTO_LOCK_OPTIONS.map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={autoLockMinutes === option.value}
                  onPress={() => changeAutoLock(option.value)}
                />
              ))}
            </View>
          </Card>

          <Card style={[styles.card, { backgroundColor: colors.cardAlt }]}>
            <View style={styles.infoRow}>
              <Icon name="information-circle-outline" size={18} color={colors.info} />
              <AppText variant="caption" color={colors.textMuted} style={styles.flex}>
                El PIN se guarda como hash en el almacén seguro del dispositivo, nunca en texto plano. La base de datos SQLite es privada de la app. Las copias de seguridad se cifran con contraseña.
              </AppText>
            </View>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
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
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  statusIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    gap: spacing.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
});
