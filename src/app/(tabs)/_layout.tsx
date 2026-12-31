import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppProvider';
import { Icon, type IconName } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/theme/theme';

interface TabMeta {
  name: string;
  title: string;
  icon: IconName;
  iconOutline: IconName;
}

const TABS: TabMeta[] = [
  { name: 'index', title: 'Inicio', icon: 'home', iconOutline: 'home-outline' },
  { name: 'movimientos', title: 'Movimientos', icon: 'receipt', iconOutline: 'receipt-outline' },
  { name: 'deudas', title: 'Deudas', icon: 'people', iconOutline: 'people-outline' },
  { name: 'estadisticas', title: 'Estadísticas', icon: 'stats-chart', iconOutline: 'stats-chart-outline' },
  { name: 'ajustes', title: 'Ajustes', icon: 'settings', iconOutline: 'settings-outline' },
];

function AppTabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const { colors } = useApp();
  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const meta =
          TABS.find((t) => t.name === route.name) ??
          ({ name: route.name, title: route.name, icon: 'ellipse', iconOutline: 'ellipse-outline' } as TabMeta);
        return (
          <Pressable
            key={route.key}
            onPress={() => navigateToTab(route.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={meta.title}
            style={styles.tab}
          >
            <View style={[styles.iconWrap, focused && { backgroundColor: colors.primarySoft }]}>
              <Icon name={focused ? meta.icon : meta.iconOutline} size={21} color={focused ? colors.info : colors.textMuted} />
            </View>
            <AppText
              variant="caption"
              weight={focused ? '700' : '500'}
              color={focused ? colors.info : colors.textMuted}
              numberOfLines={1}
            >
              {meta.title}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useApp();
  const insets = useSafeAreaInsets();
  const barHeight = 60 + Math.max(insets.bottom, 8);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
        tabBar={(props) => <AppTabBar {...props} />}
      >
        {TABS.map((tab) => (
          <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
        ))}
      </Tabs>

      {/* Floating action button: quick access to register a new movement */}
      <Pressable
        onPress={() => router.push('/nuevo')}
        accessibilityRole="button"
        accessibilityLabel="Registrar nuevo movimiento"
        style={({ pressed }) => [
          styles.fab,
          {
            bottom: barHeight + spacing.md,
            backgroundColor: colors.primary,
            shadowColor: colors.primary,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
      >
        <Icon name="add" size={30} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  iconWrap: {
    width: 46,
    height: 28,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
});
