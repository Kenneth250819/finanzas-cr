import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/context/AppProvider';
import { AppText, Card, Icon, ScreenHeader, type IconName } from '@/components/ui';
import { radius, spacing } from '@/theme/theme';

interface QuickOption {
  title: string;
  subtitle: string;
  icon: IconName;
  color: string;
  route: string;
  params?: Record<string, string>;
}

const OPTIONS: QuickOption[] = [
  {
    title: 'Registrar gasto',
    subtitle: 'Alimentación, transporte, servicios y más',
    icon: 'arrow-up',
    color: '#EF4444',
    route: '/transaccion',
    params: { type: 'expense' },
  },
  {
    title: 'Registrar ingreso',
    subtitle: 'Salario, ventas, bonificaciones y más',
    icon: 'arrow-down',
    color: '#22C55E',
    route: '/transaccion',
    params: { type: 'income' },
  },
  {
    title: 'Transferencia entre cuentas',
    subtitle: 'Mueve dinero sin contar como gasto o ingreso',
    icon: 'swap-horizontal',
    color: '#3B82F6',
    route: '/transaccion',
    params: { type: 'transfer' },
  },
  {
    title: 'Prestar dinero',
    subtitle: 'Registra lo que una persona te debe',
    icon: 'hand-left',
    color: '#3B82F6',
    route: '/deuda',
    params: { direction: 'owed_to_me' },
  },
  {
    title: 'Registrar deuda',
    subtitle: 'Registra el dinero que tú debes',
    icon: 'hand-right',
    color: '#F59E0B',
    route: '/deuda',
    params: { direction: 'i_owe' },
  },
  {
    title: 'Registrar abono',
    subtitle: 'Un pago parcial o total de una deuda',
    icon: 'arrow-undo',
    color: '#A78BFA',
    route: '/abono',
  },
];

export default function NuevoScreen() {
  const { colors } = useApp();
  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScreenHeader title="Nuevo movimiento" subtitle="¿Qué quieres registrar?" back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {OPTIONS.map((option) => (
          <Card
            key={option.title}
            onPress={() => router.replace({ pathname: option.route as never, params: option.params as never })}
            style={styles.option}
          >
            <View style={[styles.iconWrap, { backgroundColor: option.color + '26' }]}>
              <Icon name={option.icon} size={22} color={option.color} />
            </View>
            <View style={styles.flex}>
              <AppText variant="subtitle">{option.title}</AppText>
              <AppText variant="small" color={colors.textMuted}>{option.subtitle}</AppText>
            </View>
            <Icon name="chevron-forward" size={20} color={colors.textFaint} />
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
    gap: 2,
  },
});
