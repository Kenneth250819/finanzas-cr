import { getDb, withTransaction } from './client';
import { DEFAULT_EXCHANGE_RATE, isCurrency } from '../domain/money';
import type { AppSettings, ExchangeRateEntry } from './types';

const SETTING_KEYS = {
  theme: 'theme',
  defaultCurrency: 'default_currency',
  consolidatedCurrency: 'consolidated_currency',
  exchangeRate: 'exchange_rate',
} as const;

/** Read all app settings with safe defaults. */
export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const map: Record<string, string> = {};
  for (const row of rows) map[row.key] = row.value;

  const rate = Number(map.exchange_rate);
  const lastRate = await db.getFirstAsync<{ effective_at: string }>(
    'SELECT effective_at FROM exchange_rates ORDER BY effective_at DESC, id DESC LIMIT 1',
  );

  return {
    theme: map.theme === 'light' ? 'light' : 'dark',
    exchangeRate: Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_EXCHANGE_RATE,
    exchangeRateDate: lastRate?.effective_at ?? null,
    consolidatedCurrency: isCurrency(map.consolidated_currency) ? map.consolidated_currency : 'CRC',
    defaultCurrency: isCurrency(map.default_currency) ? map.default_currency : 'CRC',
  };
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

export const settingKeys = SETTING_KEYS;

/** Current manual exchange rate (CRC per 1 USD). */
export async function getExchangeRate(): Promise<number> {
  const settings = await getSettings();
  return settings.exchangeRate;
}

/** Save a new manual exchange rate and keep an audit log with the applied rate. */
export async function setExchangeRate(rate: number, note?: string): Promise<void> {
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error('El tipo de cambio debe ser mayor que cero.');
  }
  const rounded = Math.round(rate * 10000) / 10000;
  await withTransaction(async (txn) => {
    const now = new Date().toISOString();
    await txn.runAsync(
      'INSERT INTO exchange_rates (rate, effective_at, note) VALUES (?, ?, ?)',
      rounded,
      now,
      note ?? 'Tipo de cambio manual',
    );
    await txn.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      SETTING_KEYS.exchangeRate,
      String(rounded),
    );
  });
}

/** Rate history, newest first. */
export async function listExchangeRates(limit = 10): Promise<ExchangeRateEntry[]> {
  const db = await getDb();
  return db.getAllAsync<ExchangeRateEntry>(
    'SELECT id, rate, effective_at, note FROM exchange_rates ORDER BY effective_at DESC, id DESC LIMIT ?',
    limit,
  );
}
