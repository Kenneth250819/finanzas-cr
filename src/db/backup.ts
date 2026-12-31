/**
 * Local backups, CSV export and full data reset.
 * Backup files are encrypted with a user password (AES-256 + PBKDF2).
 * Files are written to the app cache and shared through the Android share sheet,
 * so the user decides where the copy is stored. Nothing leaves the device by itself.
 */

import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getDb, withTransaction } from './client';
import { SCHEMA_VERSION, SEED_SQL } from './schema';
import { refreshAllDebtStatuses } from './debts';
import { buildCsv, type CsvRow } from '../domain/csv';
import { bytesToHex, decryptWithPassword, encryptWithPassword } from '../utils/crypto';
import type { TransactionRow } from './types';

const DATA_TABLES = [
  'settings',
  'accounts',
  'categories',
  'people',
  'debts',
  'debt_payments',
  'budgets',
  'exchange_rates',
  'transactions',
] as const;

type DataTable = (typeof DATA_TABLES)[number];

// Children before parents, to satisfy foreign keys while clearing data.
const DELETE_ORDER: DataTable[] = [
  'transactions',
  'debt_payments',
  'debts',
  'budgets',
  'people',
  'exchange_rates',
  'accounts',
  'categories',
  'settings',
];

interface BackupPayload {
  format: 'finanzas-cr-backup-data';
  schemaVersion: number;
  exportedAt: string;
  app: string;
  data: Record<string, Record<string, unknown>[]>;
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function newCacheFile(name: string, content: string): Promise<string> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create({ overwrite: true });
  await file.write(content);
  return file.uri;
}

/** Write an encrypted JSON backup and return its local URI. */
export async function exportEncryptedBackup(password: string): Promise<string> {
  if (!password || password.length < 6) {
    throw new Error('La contraseña de la copia debe tener al menos 6 caracteres.');
  }
  const db = await getDb();
  const data: Record<string, Record<string, unknown>[]> = {};
  for (const table of DATA_TABLES) {
    data[table] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${table}`);
  }
  const payload: BackupPayload = {
    format: 'finanzas-cr-backup-data',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'Finanzas CR',
    data,
  };
  const salt = bytesToHex(Crypto.getRandomBytes(16));
  const iv = bytesToHex(Crypto.getRandomBytes(16));
  const envelope = encryptWithPassword(JSON.stringify(payload), password, salt, iv);
  return newCacheFile(`finanzas-cr-respaldo-${stamp()}.fcb`, JSON.stringify(envelope));
}

function parseBackupPayload(raw: string, password: string): BackupPayload {
  let envelope: unknown;
  try {
    envelope = JSON.parse(raw);
  } catch {
    throw new Error('El archivo no es una copia de seguridad válida de Finanzas CR.');
  }
  const plain = decryptWithPassword(envelope as never, password);
  let payload: BackupPayload;
  try {
    payload = JSON.parse(plain) as BackupPayload;
  } catch {
    throw new Error('La copia de seguridad está dañada.');
  }
  if (!payload || payload.format !== 'finanzas-cr-backup-data' || typeof payload.data !== 'object' || payload.data == null) {
    throw new Error('El archivo no contiene datos de Finanzas CR.');
  }
  if (typeof payload.schemaVersion !== 'number' || payload.schemaVersion > SCHEMA_VERSION) {
    throw new Error('La copia pertenece a una versión más reciente de la app. Actualiza Finanzas CR e inténtalo de nuevo.');
  }
  return payload;
}

/** Validate that the file can be decrypted with the password, without touching the database. */
export async function verifyBackupFile(uri: string, password: string): Promise<void> {
  const file = new File(uri);
  const raw = await file.text();
  parseBackupPayload(raw, password);
}

/** Replace all local data with the contents of an encrypted backup file. */
export async function restoreEncryptedBackup(uri: string, password: string): Promise<void> {
  const file = new File(uri);
  const raw = await file.text();
  const payload = parseBackupPayload(raw, password);

  await withTransaction(async (txn) => {
    for (const table of DELETE_ORDER) {
      await txn.execAsync(`DELETE FROM ${table}`);
    }
    try {
      await txn.execAsync('DELETE FROM sqlite_sequence');
    } catch {
      // sqlite_sequence does not exist until the first AUTOINCREMENT insert.
    }
    for (const table of DATA_TABLES) {
      const rows = Array.isArray(payload.data[table]) ? payload.data[table] : [];
      if (rows.length === 0) continue;
      const info = await txn.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
      const allowed = new Set(info.map((col) => col.name));
      for (const row of rows) {
        const cols = Object.keys(row).filter((col) => allowed.has(col));
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((col) => {
          const value = row[col];
          if (value === undefined) return null;
          if (value === null || typeof value === 'number' || typeof value === 'string') return value;
          return JSON.stringify(value);
        });
        await txn.runAsync(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`, ...values);
      }
    }
  });

  await refreshAllDebtStatuses();
}

function toCsvRow(tx: TransactionRow): CsvRow {
  return {
    date: tx.date,
    time: tx.time,
    type: tx.type,
    description: tx.description,
    category: tx.category_name,
    person: tx.person_name,
    account: tx.account_name,
    toAccount: tx.to_account_name,
    amountMinor: tx.amount,
    currency: tx.currency,
    toAmountMinor: tx.to_amount,
    toCurrency: tx.type === 'transfer' ? tx.currency : tx.currency,
    rate: tx.rate,
    paymentMethod: tx.payment_method,
    notes: tx.notes,
  };
}

/** Build an Excel compatible CSV with every movement and return its local URI. */
export async function exportTransactionsCsv(): Promise<{ uri: string; count: number }> {
  const db = await getDb();
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT t.*, c.name AS category_name, a.name AS account_name, ta.name AS to_account_name, p.name AS person_name
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN accounts ta ON ta.id = t.to_account_id
     LEFT JOIN people p ON p.id = t.person_id
     ORDER BY t.date ASC, COALESCE(t.time, '') ASC, t.id ASC`,
  );
  const csv = buildCsv(rows.map(toCsvRow));
  const uri = await newCacheFile(`finanzas-cr-movimientos-${stamp()}.csv`, csv);
  return { uri, count: rows.length };
}

export async function shareLocalFile(uri: string, mimeType: string, dialogTitle: string): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Este dispositivo no tiene un menú para compartir archivos.');
  await Sharing.shareAsync(uri, { mimeType, dialogTitle });
}

/** Delete every movement, account, category, budget, debt and setting, then seed defaults again. */
export async function resetAllData(): Promise<void> {
  await withTransaction(async (txn) => {
    for (const table of DELETE_ORDER) {
      await txn.execAsync(`DELETE FROM ${table}`);
    }
    try {
      await txn.execAsync('DELETE FROM sqlite_sequence');
    } catch {
      // ignore
    }
    await txn.execAsync(SEED_SQL);
  });
}
