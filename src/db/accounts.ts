import { getDb } from './client';
import type { Account, AccountInput, AccountWithBalance } from './types';

const BALANCE_SQL = `
SELECT a.*,
  a.initial_balance + COALESCE((
    SELECT SUM(CASE
      WHEN t.type IN ('income', 'loan_in', 'payment_in') AND t.account_id = a.id THEN t.amount
      WHEN t.type IN ('expense', 'loan_out', 'payment_out') AND t.account_id = a.id THEN -t.amount
      WHEN t.type = 'transfer' AND t.account_id = a.id THEN -t.amount
      WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN COALESCE(t.to_amount, t.amount)
      ELSE 0 END)
    FROM transactions t
    WHERE t.account_id = a.id OR t.to_account_id = a.id
  ), 0) AS balance
FROM accounts a
WHERE a.is_archived = 0
ORDER BY a.id
`;

/** Accounts with their current balance (initial balance + all movements). */
export async function listAccountsWithBalances(): Promise<AccountWithBalance[]> {
  const db = await getDb();
  return db.getAllAsync<AccountWithBalance>(BALANCE_SQL);
}

export async function listAccounts(): Promise<Account[]> {
  const db = await getDb();
  return db.getAllAsync<Account>('SELECT * FROM accounts WHERE is_archived = 0 ORDER BY id');
}

export async function getAccount(id: number): Promise<Account | null> {
  const db = await getDb();
  return db.getFirstAsync<Account>('SELECT * FROM accounts WHERE id = ?', id);
}

function validateInput(input: AccountInput) {
  const name = input.name.trim();
  if (!name) throw new Error('Escribe un nombre para la cuenta.');
  if (name.length > 40) throw new Error('El nombre de la cuenta es demasiado largo.');
  if (!Number.isInteger(input.initialBalance)) throw new Error('El saldo inicial no es válido.');
}

async function assertUniqueName(name: string, ignoreId?: number) {
  const db = await getDb();
  const row = await db.getFirstAsync<{ id: number; name: string }>(
    'SELECT id, name FROM accounts WHERE lower(name) = lower(?) AND is_archived = 0',
    name,
  );
  if (row && row.id !== ignoreId) throw new Error(`Ya existe una cuenta llamada "${row.name}".`);
}

export async function createAccount(input: AccountInput): Promise<number> {
  validateInput(input);
  const name = input.name.trim();
  await assertUniqueName(name);
  const db = await getDb();
  const result = await db.runAsync(
    'INSERT INTO accounts (name, currency, initial_balance, icon, color, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    name,
    input.currency,
    input.initialBalance,
    input.icon ?? 'wallet',
    input.color ?? '#3B82F6',
    new Date().toISOString(),
  );
  return result.lastInsertRowId;
}

export async function updateAccount(id: number, input: AccountInput): Promise<void> {
  validateInput(input);
  const current = await getAccount(id);
  if (!current) throw new Error('La cuenta no existe.');
  const name = input.name.trim();
  await assertUniqueName(name, id);

  const db = await getDb();
  if (current.currency !== input.currency) {
    const used = await getAccountReferenceCount(id);
    if (used > 0) {
      throw new Error('No puedes cambiar la moneda de una cuenta que ya tiene movimientos.');
    }
  }
  await db.runAsync(
    'UPDATE accounts SET name = ?, currency = ?, initial_balance = ?, icon = ?, color = ? WHERE id = ?',
    name,
    input.currency,
    input.initialBalance,
    input.icon ?? current.icon ?? 'wallet',
    input.color ?? current.color ?? '#3B82F6',
    id,
  );
}

/** Number of records that reference an account (movements, debts, payments). */
export async function getAccountReferenceCount(id: number): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT
      (SELECT COUNT(*) FROM transactions WHERE account_id = ? OR to_account_id = ?) +
      (SELECT COUNT(*) FROM debts WHERE account_id = ?) +
      (SELECT COUNT(*) FROM debt_payments WHERE account_id = ?) AS total`,
    id,
    id,
    id,
    id,
  );
  return row?.total ?? 0;
}

/** Delete an account only when nothing references it. */
export async function deleteAccount(id: number): Promise<void> {
  const current = await getAccount(id);
  if (!current) return;
  const used = await getAccountReferenceCount(id);
  if (used > 0) {
    throw new Error('La cuenta tiene movimientos o deudas asociadas. No se puede eliminar para no perder historial.');
  }
  const db = await getDb();
  await db.runAsync('DELETE FROM accounts WHERE id = ?', id);
}
