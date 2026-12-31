import { View } from 'react-native';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { AppProvider, useApp } from '@/context/AppProvider';
import { SecurityProvider } from '@/context/SecurityProvider';
import { LockScreen } from '@/components/LockScreen';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootNavigator() {
  const { colors, mode, ready } = useApp();
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  const base = mode === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme: Theme = {
    ...base,
    dark: mode === 'dark',
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.bg,
      card: colors.card,
      text: colors.text,
      border: colors.border,
      notification: colors.expense,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="nuevo" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="transaccion" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="deuda" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="abono" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="deuda/[id]" />
        <Stack.Screen name="persona/[id]" />
        <Stack.Screen name="cuentas" />
        <Stack.Screen name="cuenta" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="categorias" />
        <Stack.Screen name="presupuestos" />
        <Stack.Screen name="seguridad" />
        <Stack.Screen name="respaldo" />
      </Stack>
      <LockScreen />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <SecurityProvider>
          <RootNavigator />
        </SecurityProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
