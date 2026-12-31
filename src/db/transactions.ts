import { getDb } from './client';
import { convertMinor } from '../domain/money';
import { getExchangeRate } from './settings';
import type { Transaction, TransactionInput, TransactionRow } from './types';

const SELECT_SQL = `
SELECT t.*,
  c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
  a.name AS account_name, ta.name AS to_account_name, p.name AS person_name
FROM transactions t
LEFT JOIN categories c ON c.id = t.category_id
LEFT JOIN accounts a ON a.id = t.account_id
LEFT JOIN accounts ta ON ta.id = t.to_account_id
LEFT JOIN people p ON p.id = t.person_id
`;

/** All movements, newest first. Exact date and optional time are kept. */
export async function listTransactions(): Promise<TransactionRow[]> {
  const db = await getDb();
  return db.getAllAsync<TransactionRow>(
    `${SELECT_SQL} ORDER BY t.date DESC, COALESCE(t.time, '') DESC, t.id DESC`,
  );
}

export async function getTransaction(id: number): Promise<TransactionRow | null> {
  const db = await getDb();
  return db.getFirstAsync<TransactionRow>(`${SELECT_SQL} WHERE t.id = ?`, id);
}

interface AccountRow {
  id: number;
  name: string;
  currency: 'CRC' | 'USD';
}

async function getAccountRow(id: number): Promise<AccountRow | null> {
  const db = await getDb();
  return db.getFirstAsync<AccountRow>('SELECT id, name, currency FROM accounts WHERE id = ?', id);
}

async function validateInput(input: TransactionInput): Promise<void> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('El monto debe ser mayor que cero.');
  }
  if (!input.date) throw new Error('Selecciona una fecha.');
  if (input.type === 'transfer') {
    if (!input.accountId || !input.toAccountId) throw new Error('Selecciona la cuenta de origen y la de destino.');
    if (input.accountId === input.toAccountId) throw new Error('Las cuentas de origen y destino deben ser diferentes.');
    const from = await getAccountRow(input.accountId);
    const to = await getAccountRow(input.toAccountId);
    if (!from || !to) throw new Error('Una de las cuentas ya no existe.');
    if (from.currency !== input.currency) throw new Error('La moneda debe coincidir con la cuenta de origen.');
    return;
  }
  if (!input.accountId) throw new Error('Selecciona una cuenta.');
  const account = await getAccountRow(input.accountId);
  if (!account) throw new Error('La cuenta seleccionada ya no existe.');
  if (account.currency !== input.currency) throw new Error('La moneda debe coincidir con la cuenta seleccionada.');
  if (!input.categoryId) throw new Error('Selecciona una categoría.');
  if (input.type === 'income') {
    const db = await getDb();
    const category = await db.getFirstAsync<{ kind: string }>('SELECT kind FROM categories WHERE id = ?', input.categoryId);
    if (!category || category.kind !== 'income') throw new Error('Selecciona una categoría de ingreso.');
  }
}

async function transferTarget(amount: number, fromCurrency: 'CRC' | 'USD', toAccountId: number) {
  const to = await getAccountRow(toAccountId);
  if (!to) throw new Error('La cuenta de destino ya no existe.');
  if (to.currency === fromCurrency) return { toAmount: amount, rate: null as number | null };
  const rate = await getExchangeRate();
  return { toAmount: convertMinor(amount, fromCurrency, to.currency, rate), rate };
}

export async function createTransaction(input: TransactionInput): Promise<number> {
  await validateInput(input);
  const db = await getDb();
  const now = new Date().toISOString();

  let toAccountId: number | null = null;
  let toAmount: number | null = null;
  let rate: number | null = null;

  if (input.type === 'transfer') {
    toAccountId = input.toAccountId ?? null;
    const target = await transferTarget(input.amount, input.currency, toAccountId as number);
    toAmount = target.toAmount;
    rate = target.rate;
  }

  const result = await db.runAsync(
    `INSERT INTO transactions
      (type, amount, currency, account_id, to_account_id, to_amount, rate, category_id,
       description, notes, date, time, payment_method, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.type,
    input.amount,
    input.currency,
    input.accountId,
    toAccountId,
    toAmount,
    rate,
    input.type === 'transfer' ? null : input.categoryId ?? null,
    input.description?.trim() || null,
    input.notes?.trim() || null,
    input.date,
    input.time || null,
    input.type === 'expense' ? input.paymentMethod || null : null,
    now,
  );
  return result.lastInsertRowId;
}

export async function updateTransaction(id: number, input: TransactionInput): Promise<void> {
  const current = await getTransaction(id);
  if (!current) throw new Error('El movimiento no existe.');
  if (current.type !== input.type) {
    throw new Error('No se puede cambiar el tipo de un movimiento existente.');
  }
  if (current.type !== 'income' && current.type !== 'expense' && current.type !== 'transfer') {
    throw new Error('Los préstamos y abonos se editan desde el módulo de deudas.');
  }
  await validateInput(input);
  const db = await getDb();

  let toAccountId: number | null = null;
  let toAmount: number | null = null;
  let rate: number | null = null;
  if (input.type === 'transfer') {
    toAccountId = input.toAccountId ?? null;
    const target = await transferTarget(input.amount, input.currency, toAccountId as number);
    toAmount = target.toAmount;
    rate = target.rate;
  }

  await db.runAsync(
    `UPDATE transactions SET
       amount = ?, currency = ?, account_id = ?, to_account_id = ?, to_amount = ?, rate = ?,
       category_id = ?, description = ?, notes = ?, date = ?, time = ?, payment_method = ?
     WHERE id = ?`,
    input.amount,
    input.currency,
    input.accountId,
    toAccountId,
    toAmount,
    rate,
    input.type === 'transfer' ? null : input.categoryId ?? null,
    input.description?.trim() || null,
    input.notes?.trim() || null,
    input.date,
    input.time || null,
    input.type === 'expense' ? input.paymentMethod || null : null,
    id,
  );
}

/** Delete a regular movement. Loan and payment rows are handled by the debts module. */
export async function deleteTransaction(id: number): Promise<void> {
  const current = await getTransaction(id);
  if (!current) return;
  if (current.type !== 'income' && current.type !== 'expense' && current.type !== 'transfer') {
    throw new Error('Los préstamos y abonos se eliminan desde el módulo de deudas.');
  }
  const db = await getDb();
  await db.runAsync('DELETE FROM transactions WHERE id = ?', id);
}

/** Used internally to check whether a debt has a linked disbursement transaction. */
export async function getTransactionRaw(id: number): Promise<Transaction | null> {
  const db = await getDb();
  return db.getFirstAsync<Transaction>('SELECT * FROM transactions WHERE id = ?', id);
}
