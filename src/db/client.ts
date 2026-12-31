/**
 * Local SQLite connection (expo-sqlite). The database file lives only on the
 * device: no network, no external services.
 */

import * as SQLite from 'expo-sqlite';
import { DATABASE_NAME, MIGRATIONS } from './schema';

type Db = SQLite.SQLiteDatabase;

let dbPromise: Promise<Db> | null = null;

async function openAndMigrate(): Promise<Db> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL);',
  );

  const row = await db.getFirstAsync<{ version: number | null }>('SELECT MAX(version) AS version FROM schema_migrations');
  let current = row?.version ?? 0;

  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    await db.execAsync('BEGIN IMMEDIATE;');
    try {
      await db.execAsync(migration.sql);
      await db.runAsync(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        migration.version,
        migration.name,
        new Date().toISOString(),
      );
      await db.execAsync('COMMIT;');
      current = migration.version;
    } catch (error) {
      await db.execAsync('ROLLBACK;');
      throw error;
    }
  }
  return db;
}

/** Returns the shared database connection, opening and migrating it on first use. */
export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = openAndMigrate().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

/**
 * Run several writes atomically on an exclusive connection.
 * The callback receives the transaction handle; use it for every statement.
 */
export async function withTransaction<T>(task: (txn: Db) => Promise<T>): Promise<T> {
  const db = await getDb();
  let result: T | undefined;
  await db.withExclusiveTransactionAsync(async (txn) => {
    result = await task(txn as unknown as Db);
  });
  return result as T;
}

/** Close and forget the shared connection (used after restoring a backup). */
export async function closeDb(): Promise<void> {
  if (!dbPromise) return;
  try {
    const db = await dbPromise;
    await db.closeAsync();
  } finally {
    dbPromise = null;
  }
}
