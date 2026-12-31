import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { getDb } from '@/db/client';
import { getSettings, setSetting } from '@/db/settings';
import { DEFAULT_EXCHANGE_RATE, type Currency } from '@/domain/money';
import { palettes, type Palette, type ThemeMode } from '@/theme/theme';
import type { AppSettings } from '@/db/types';
import { errorMessage } from '@/utils/errors';
import { Button, AppText } from '@/components/ui';

interface AppContextValue {
  ready: boolean;
  settings: AppSettings;
  colors: Palette;
  mode: ThemeMode;
  revision: number;
  refresh: () => void;
  reloadSettings: () => Promise<void>;
  setTheme: (mode: ThemeMode) => Promise<void>;
  setConsolidatedCurrency: (currency: Currency) => Promise<void>;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  exchangeRate: DEFAULT_EXCHANGE_RATE,
  exchangeRateDate: null,
  consolidatedCurrency: 'CRC',
  defaultCurrency: 'CRC',
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    try {
      setInitError(null);
      await getDb();
      const loaded = await getSettings();
      setSettings(loaded);
    } catch (error) {
      setInitError(errorMessage(error));
    } finally {
      setReady(true);
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => setRevision((r) => r + 1), []);

  const reloadSettings = useCallback(async () => {
    const loaded = await getSettings();
    setSettings(loaded);
  }, []);

  const setTheme = useCallback(async (mode: ThemeMode) => {
    await setSetting('theme', mode);
    setSettings((prev) => ({ ...prev, theme: mode }));
  }, []);

  const setConsolidatedCurrency = useCallback(async (currency: Currency) => {
    await setSetting('consolidated_currency', currency);
    setSettings((prev) => ({ ...prev, consolidatedCurrency: currency }));
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      settings,
      mode: settings.theme,
      colors: palettes[settings.theme],
      revision,
      refresh,
      reloadSettings,
      setTheme,
      setConsolidatedCurrency,
    }),
    [ready, settings, revision, refresh, reloadSettings, setTheme, setConsolidatedCurrency],
  );

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: palettes.dark.bg }} />;
  }

  if (initError) {
    return (
      <View style={{ flex: 1, backgroundColor: palettes.dark.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 16 }}>
        <AppText variant="title" color={palettes.dark.text}>No se pudo abrir la base de datos</AppText>
        <AppText variant="body" color={palettes.dark.textMuted} align="center">{initError}</AppText>
        <Button title="Reintentar" onPress={load} />
      </View>
    );
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
