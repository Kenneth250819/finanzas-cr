import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useApp } from '@/context/AppProvider';
import {
  exportEncryptedBackup,
  exportTransactionsCsv,
  resetAllData,
  restoreEncryptedBackup,
  shareLocalFile,
} from '@/db/backup';
import { AppInput, AppText, Button, Card, Icon, ScreenHeader } from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { spacing } from '@/theme/theme';

export default function RespaldoScreen() {
  const { colors, reloadSettings, refresh } = useApp();

  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [csvMessage, setCsvMessage] = useState<string | null>(null);

  const exportBackup = async () => {
    setExportMessage(null);
    if (password.length < 6) {
      Alert.alert('Contraseña débil', 'Usa una contraseña de al menos 6 caracteres para cifrar la copia.');
      return;
    }
    if (password !== password2) {
      Alert.alert('Contraseñas distintas', 'La contraseña y su confirmación no coinciden.');
      return;
    }
    setBusy('export');
    try {
      const uri = await exportEncryptedBackup(password);
      await shareLocalFile(uri, 'application/octet-stream', 'Guardar copia de seguridad cifrada');
      setExportMessage('Copia cifrada creada. Guárdala en un lugar seguro y recuerda la contraseña: sin ella no se puede restaurar.');
      setPassword('');
      setPassword2('');
    } catch (e) {
      Alert.alert('No se pudo exportar', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const chooseAndRestore = async () => {
    if (!restorePassword) {
      Alert.alert('Contraseña necesaria', 'Escribe la contraseña con la que se cifró la copia antes de elegir el archivo.');
      return;
    }
    let picked: DocumentPicker.DocumentPickerResult;
    try {
      picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
    } catch (e) {
      Alert.alert('No se pudo abrir el archivo', errorMessage(e));
      return;
    }
    if (picked.canceled || !picked.assets || picked.assets.length === 0) return;
    const uri = picked.assets[0].uri;

    Alert.alert(
      'Restaurar copia de seguridad',
      'Se reemplazarán TODOS tus datos actuales (cuentas, movimientos, deudas, presupuestos y ajustes) por los de la copia. Esta acción no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          style: 'destructive',
          onPress: async () => {
            setBusy('restore');
            try {
              await restoreEncryptedBackup(uri, restorePassword);
              await reloadSettings();
              refresh();
              setRestorePassword('');
              Alert.alert('Copia restaurada', 'Tus datos se restauraron correctamente.');
            } catch (e) {
              Alert.alert('No se pudo restaurar', errorMessage(e));
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  const exportCsv = async () => {
    setCsvMessage(null);
    setBusy('csv');
    try {
      const { uri, count } = await exportTransactionsCsv();
      if (count === 0) {
        Alert.alert('Sin movimientos', 'Todavía no hay movimientos para exportar.');
        return;
      }
      await shareLocalFile(uri, 'text/csv', 'Exportar movimientos a CSV');
      setCsvMessage(`${count} movimientos exportados. El archivo usa punto y coma como separador y coma decimal para Excel.`);
    } catch (e) {
      Alert.alert('No se pudo exportar', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const wipe = () => {
    Alert.alert(
      'Borrar todos los datos',
      'Se eliminarán todas tus cuentas, categorías personalizadas, movimientos, deudas, abonos, presupuestos y el tipo de cambio. Solo quedarán las categorías y cuentas iniciales vacías. Esta acción no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar todo',
          style: 'destructive',
          onPress: async () => {
            setBusy('wipe');
            try {
              await resetAllData();
              await reloadSettings();
              refresh();
              Alert.alert('Datos eliminados', 'La app quedó como nueva. Tu PIN y la configuración de seguridad no se modificaron.');
            } catch (e) {
              Alert.alert('No se pudo borrar', errorMessage(e));
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Respaldos y exportación" subtitle="Tus datos, siempre bajo tu control" back />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Exportar copia cifrada */}
        <Card style={styles.card}>
          <View style={styles.titleRow}>
            <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft }]}>
              <Icon name="cloud-upload-outline" size={20} color={colors.info} />
            </View>
            <AppText variant="subtitle" style={styles.flex}>Exportar copia de seguridad</AppText>
          </View>
          <AppText variant="small" color={colors.textMuted}>
            Se crea un archivo cifrado con AES-256 y tu contraseña. Incluye cuentas, categorías, movimientos, deudas, abonos, presupuestos, tipo de cambio y ajustes. El PIN no se incluye.
          </AppText>
          <AppInput label="Contraseña de la copia" value={password} onChangeText={setPassword} placeholder="Mínimo 6 caracteres" icon="lock-closed-outline" secureTextEntry autoCapitalize="none" autoCorrect={false} />
          <AppInput label="Confirmar contraseña" value={password2} onChangeText={setPassword2} placeholder="Repite la contraseña" icon="lock-closed-outline" secureTextEntry autoCapitalize="none" autoCorrect={false} error={null} />
          <Button title="Exportar copia cifrada" icon="download-outline" onPress={exportBackup} loading={busy === 'export'} disabled={busy != null} />
          {exportMessage ? (
            <View style={[styles.messageBox, { backgroundColor: colors.incomeSoft }]}>
              <Icon name="checkmark-circle" size={16} color={colors.income} />
              <AppText variant="caption" color={colors.income} style={styles.flex}>{exportMessage}</AppText>
            </View>
          ) : null}
        </Card>

        {/* Restaurar */}
        <Card style={styles.card}>
          <View style={styles.titleRow}>
            <View style={[styles.iconWrap, { backgroundColor: colors.warningSoft }]}>
              <Icon name="refresh-outline" size={20} color={colors.warning} />
            </View>
            <AppText variant="subtitle" style={styles.flex}>Restaurar copia de seguridad</AppText>
          </View>
          <AppText variant="small" color={colors.textMuted}>
            Escribe la contraseña de la copia y elige el archivo (.fcb). Se pedirá confirmación porque se reemplazarán todos los datos actuales.
          </AppText>
          <AppInput label="Contraseña de la copia" value={restorePassword} onChangeText={setRestorePassword} placeholder="Contraseña usada al exportar" icon="lock-closed-outline" secureTextEntry autoCapitalize="none" autoCorrect={false} error={null} />
          <Button title="Elegir archivo y restaurar" icon="folder-open-outline" variant="secondary" onPress={chooseAndRestore} loading={busy === 'restore'} disabled={busy != null} />
        </Card>

        {/* CSV */}
        <Card style={styles.card}>
          <View style={styles.titleRow}>
            <View style={[styles.iconWrap, { backgroundColor: colors.incomeSoft }]}>
              <Icon name="document-text-outline" size={20} color={colors.income} />
            </View>
            <AppText variant="subtitle" style={styles.flex}>Exportar movimientos a CSV</AppText>
          </View>
          <AppText variant="small" color={colors.textMuted}>
            Archivo compatible con Excel (UTF-8, separador punto y coma, coma decimal). Incluye gastos, ingresos, transferencias, préstamos y abonos con su fecha, categoría, persona y cuenta.
          </AppText>
          <Button title="Exportar CSV" icon="document-outline" variant="secondary" onPress={exportCsv} loading={busy === 'csv'} disabled={busy != null} />
          {csvMessage ? (
            <View style={[styles.messageBox, { backgroundColor: colors.incomeSoft }]}>
              <Icon name="checkmark-circle" size={16} color={colors.income} />
              <AppText variant="caption" color={colors.income} style={styles.flex}>{csvMessage}</AppText>
            </View>
          ) : null}
        </Card>

        {/* Borrar todo */}
        <Card style={styles.card}>
          <View style={styles.titleRow}>
            <View style={[styles.iconWrap, { backgroundColor: colors.expenseSoft }]}>
              <Icon name="warning-outline" size={20} color={colors.expense} />
            </View>
            <AppText variant="subtitle" style={styles.flex}>Borrar todos los datos</AppText>
          </View>
          <AppText variant="small" color={colors.textMuted}>
            Elimina toda la información financiera del dispositivo y deja la app como nueva. Exporta una copia antes si quieres conservarla.
          </AppText>
          <Button title="Borrar todos los datos" icon="trash-outline" variant="danger" onPress={wipe} loading={busy === 'wipe'} disabled={busy != null} />
        </Card>

        <AppText variant="caption" color={colors.textFaint} align="center">
          Los archivos se comparten con el menú de Android para que tú elijas dónde guardarlos. La app nunca los envía a ningún servidor.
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: 10,
  },
});
