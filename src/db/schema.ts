/**
 * SQLite schema and migrations.
 * Every migration is applied once and recorded in schema_migrations.
 * Amounts are INTEGER minor units (see src/domain/money.ts).
 */

import { DEFAULT_EXCHANGE_RATE } from '../domain/money';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '../constants/categories';

export const DATABASE_NAME = 'finanzas.db';
export const SCHEMA_VERSION = 1;

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function buildSeedSql(): string {
  const statements: string[] = [];

  // Default expense categories
  for (const c of DEFAULT_EXPENSE_CATEGORIES) {
    statements.push(
      `INSERT OR IGNORE INTO categories (name, kind, icon, color, is_custom) VALUES (${sqlString(c.name)}, 'expense', ${sqlString(c.icon)}, ${sqlString(c.color)}, 0);`,
    );
  }
  // Default income categories
  for (const c of DEFAULT_INCOME_CATEGORIES) {
    statements.push(
      `INSERT OR IGNORE INTO categories (name, kind, icon, color, is_custom) VALUES (${sqlString(c.name)}, 'income', ${sqlString(c.icon)}, ${sqlString(c.color)}, 0);`,
    );
  }

  // Default accounts
  const accounts = [
    ['Efectivo', 'CRC', 'cash', '#22C55E'],
    ['Banco Nacional', 'CRC', 'business', '#3B82F6'],
    ['Banco de Costa Rica', 'CRC', 'business', '#14B8A6'],
    ['BAC', 'CRC', 'business', '#EF4444'],
    ['Ahorros', 'CRC', 'wallet', '#8B5CF6'],
    ['Ahorros en dólares', 'USD', 'wallet', '#F59E0B'],
  ];
  for (const [name, currency, icon, color] of accounts) {
    statements.push(
      `INSERT INTO accounts (name, currency, initial_balance, icon, color) VALUES (${sqlString(name)}, ${sqlString(currency)}, 0, ${sqlString(icon)}, ${sqlString(color)});`,
    );
  }

  // Default settings
  statements.push(`INSERT OR IGNORE INTO settings (key, value) VALUES ('theme', 'dark');`);
  statements.push(`INSERT OR IGNORE INTO settings (key, value) VALUES ('default_currency', 'CRC');`);
  statements.push(`INSERT OR IGNORE INTO settings (key, value) VALUES ('consolidated_currency', 'CRC');`);
  statements.push(`INSERT OR IGNORE INTO settings (key, value) VALUES ('exchange_rate', '${DEFAULT_EXCHANGE_RATE}');`);
  statements.push(
    `INSERT OR IGNORE INTO exchange_rates (rate, effective_at, note) VALUES (${DEFAULT_EXCHANGE_RATE}, ${sqlString(new Date().toISOString())}, 'Tipo de cambio inicial');`,
  );

  return statements.join('\n');
}

export const SEED_SQL = buildSeedSql();

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('CRC', 'USD')),
  initial_balance INTEGER NOT NULL DEFAULT 0,
  icon TEXT,
  color TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
  icon TEXT NOT NULL DEFAULT 'pricetag',
  color TEXT NOT NULL DEFAULT '#3B82F6',
  is_custom INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (name, kind)
);

CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS debts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  direction TEXT NOT NULL CHECK (direction IN ('owed_to_me', 'i_owe')),
  person_id INTEGER NOT NULL REFERENCES people(id),
  principal INTEGER NOT NULL CHECK (principal > 0),
  currency TEXT NOT NULL CHECK (currency IN ('CRC', 'USD')),
  loan_date TEXT NOT NULL,
  due_date TEXT,
  reason TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'overdue')),
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS debt_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  date TEXT NOT NULL,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  currency TEXT NOT NULL CHECK (currency IN ('CRC', 'USD')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (category_id, currency)
);

CREATE TABLE IF NOT EXISTS exchange_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rate REAL NOT NULL CHECK (rate > 0),
  effective_at TEXT NOT NULL,
  note TEXT
);

-- Every monetary movement lives here: income, expense, transfers and the
-- account side of loans and payments. Debts are never counted twice because
-- each debt/payment links to exactly one transaction.
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer', 'loan_out', 'loan_in', 'payment_in', 'payment_out')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL CHECK (currency IN ('CRC', 'USD')),
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  to_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  to_amount INTEGER,
  rate REAL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  person_id INTEGER REFERENCES people(id) ON DELETE SET NULL,
  debt_id INTEGER REFERENCES debts(id) ON DELETE CASCADE,
  payment_id INTEGER REFERENCES debt_payments(id) ON DELETE CASCADE,
  description TEXT,
  notes TEXT,
  date TEXT NOT NULL,
  time TEXT,
  payment_method TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions (type);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions (category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions (account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_debt ON transactions (debt_id);
CREATE INDEX IF NOT EXISTS idx_debts_person ON debts (person_id);
CREATE INDEX IF NOT EXISTS idx_debts_direction ON debts (direction);
CREATE INDEX IF NOT EXISTS idx_debt_payments_debt ON debt_payments (debt_id);

-- A payment can only create one linked transaction.
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_payment_unique ON transactions (payment_id) WHERE payment_id IS NOT NULL;
-- A debt can only create one disbursement transaction.
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_debt_loan_unique ON transactions (debt_id, type) WHERE type IN ('loan_out', 'loan_in');

${SEED_SQL}
`,
  },
];
