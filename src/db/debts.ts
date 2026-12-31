import { getDb, withTransaction } from './client';
import { computeDebtStatus, debtOutstanding, type DebtDirection } from '../domain/finance';
import { todayISO } from '../domain/dates';
import type { Currency } from '../domain/money';
import type {
  Debt,
  DebtInput,
  DebtPaymentWithDetails,
  DebtWithDetails,
  PaymentInput,
  Person,
} from './types';

/** Minimal database surface shared by the main connection and transactions. */
interface Executor {
  runAsync(source: string, ...params: any[]): Promise<{ lastInsertRowId: number; changes: number }>;
  getFirstAsync<T>(source: string, ...params: any[]): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: any[]): Promise<T[]>;
}

const DEBT_SELECT = `
SELECT d.*, p.name AS person_name, a.name AS account_name,
  COALESCE((SELECT SUM(dp.amount) FROM debt_payments dp WHERE dp.debt_id = d.id), 0) AS paid,
  (SELECT COUNT(*) FROM debt_payments dp WHERE dp.debt_id = d.id) AS payments_count
FROM debts d
JOIN people p ON p.id = d.person_id
LEFT JOIN accounts a ON a.id = d.account_id
`;

function decorateDebt(row: DebtWithDetails, today: string): DebtWithDetails {
  const paid = row.paid ?? 0;
  return {
    ...row,
    paid,
    outstanding: debtOutstanding(row.principal, paid),
    effective_status: computeDebtStatus(row.principal, paid, row.due_date, today),
  };
}

/** All debts with computed totals and effective status, optionally filtered by direction. */
export async function listDebts(direction?: DebtDirection): Promise<DebtWithDetails[]> {
  const db = await getDb();
  const today = todayISO();
  const rows = direction
    ? await db.getAllAsync<DebtWithDetails>(
        `${DEBT_SELECT} WHERE d.direction = ? ORDER BY CASE WHEN d.status = 'paid' THEN 1 ELSE 0 END, COALESCE(d.due_date, '9999-12-31') ASC, d.loan_date DESC, d.id DESC`,
        direction,
      )
    : await db.getAllAsync<DebtWithDetails>(
        `${DEBT_SELECT} ORDER BY CASE WHEN d.status = 'paid' THEN 1 ELSE 0 END, COALESCE(d.due_date, '9999-12-31') ASC, d.loan_date DESC, d.id DESC`,
      );
  return rows.map((row) => decorateDebt(row, today));
}

export async function getDebt(id: number): Promise<DebtWithDetails | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<DebtWithDetails>(`${DEBT_SELECT} WHERE d.id = ?`, id);
  return row ? decorateDebt(row, todayISO()) : null;
}

export async function listPeople(): Promise<Person[]> {
  const db = await getDb();
  return db.getAllAsync<Person>('SELECT * FROM people ORDER BY name COLLATE NOCASE');
}

export async function getPerson(id: number): Promise<Person | null> {
  const db = await getDb();
  return db.getFirstAsync<Person>('SELECT * FROM people WHERE id = ?', id);
}

async function findOrCreatePerson(txn: Executor, name: string, personId?: number | null): Promise<number> {
  if (personId != null) {
    const existing = await txn.getFirstAsync<Person>('SELECT * FROM people WHERE id = ?', personId);
    if (!existing) throw new Error('La persona seleccionada no existe.');
    return existing.id;
  }
  const clean = name.trim();
  if (!clean) throw new Error('Escribe el nombre de la persona.');
  const existing = await txn.getFirstAsync<{ id: number }>(
    'SELECT id FROM people WHERE lower(name) = lower(?) LIMIT 1',
    clean,
  );
  if (existing) return existing.id;
  const result = await txn.runAsync('INSERT INTO people (name, created_at) VALUES (?, ?)', clean, new Date().toISOString());
  return result.lastInsertRowId;
}

async function paidSum(txn: Executor, debtId: number): Promise<number> {
  const row = await txn.getFirstAsync<{ paid: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS paid FROM debt_payments WHERE debt_id = ?',
    debtId,
  );
  return row?.paid ?? 0;
}

async function refreshStatus(txn: Executor, debtId: number): Promise<void> {
  const debt = await txn.getFirstAsync<{ principal: number; due_date: string | null }>(
    'SELECT principal, due_date FROM debts WHERE id = ?',
    debtId,
  );
  if (!debt) return;
  const paid = await paidSum(txn, debtId);
  const status = computeDebtStatus(debt.principal, paid, debt.due_date, todayISO());
  await txn.runAsync('UPDATE debts SET status = ?, updated_at = ? WHERE id = ?', status, new Date().toISOString(), debtId);
}

async function getAccountCurrency(txn: Executor, accountId: number): Promise<Currency> {
  const account = await txn.getFirstAsync<{ currency: Currency; name: string }>(
    'SELECT currency, name FROM accounts WHERE id = ?',
    accountId,
  );
  if (!account) throw new Error('La cuenta seleccionada ya no existe.');
  return account.currency;
}

function loanDescription(direction: DebtDirection, personName: string): string {
  return direction === 'owed_to_me' ? `Préstamo a ${personName}` : `Préstamo de ${personName}`;
}

/** Recalculate the stored status of every debt (used after restore). */
export async function refreshAllDebtStatuses(): Promise<void> {
  const db = await getDb();
  const debts = await db.getAllAsync<{ id: number; principal: number; due_date: string | null }>(
    'SELECT id, principal, due_date FROM debts',
  );
  const today = todayISO();
  for (const debt of debts) {
    const paid = await paidSum(db, debt.id);
    const status = computeDebtStatus(debt.principal, paid, debt.due_date, today);
    await db.runAsync('UPDATE debts SET status = ? WHERE id = ?', status, debt.id);
  }
}

/**
 * Register a loan (money I lent) or a debt (money I borrowed).
 * Creates the debt, the person if needed and exactly one linked account movement.
 */
export async function createDebt(input: DebtInput): Promise<number> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('El monto debe ser mayor que cero.');
  if (!input.loanDate) throw new Error('Selecciona la fecha del préstamo.');
  if (input.dueDate && input.dueDate < input.loanDate) {
    throw new Error('La fecha esperada de devolución no puede ser anterior a la fecha del préstamo.');
  }
  const personName = input.personName.trim();
  if (!personName) throw new Error('Escribe el nombre de la persona.');

  return withTransaction(async (txnRaw) => {
    const txn = txnRaw as unknown as Executor;
    if (input.accountId != null) {
      const currency = await getAccountCurrency(txn, input.accountId);
      if (currency !== input.currency) throw new Error('La cuenta debe usar la misma moneda que el préstamo.');
    }
    const personId = await findOrCreatePerson(txn, personName, input.personId);
    const now = new Date().toISOString();
    const result = await txn.runAsync(
      `INSERT INTO debts (direction, person_id, principal, currency, loan_date, due_date, reason, notes, status, account_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      input.direction,
      personId,
      input.amount,
      input.currency,
      input.loanDate,
      input.dueDate || null,
      input.reason?.trim() || null,
      input.notes?.trim() || null,
      input.accountId ?? null,
      now,
      now,
    );
    const debtId = result.lastInsertRowId;
    const txType = input.direction === 'owed_to_me' ? 'loan_out' : 'loan_in';
    await txn.runAsync(
      `INSERT INTO transactions (type, amount, currency, account_id, person_id, debt_id, description, date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      txType,
      input.amount,
      input.currency,
      input.accountId ?? null,
      personId,
      debtId,
      loanDescription(input.direction, personName),
      input.loanDate,
      now,
    );
    await refreshStatus(txn, debtId);
    return debtId;
  });
}

/** Edit a debt and keep its linked movement in sync. */
export async function updateDebt(id: number, input: DebtInput): Promise<void> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('El monto debe ser mayor que cero.');
  if (!input.loanDate) throw new Error('Selecciona la fecha del préstamo.');
  if (input.dueDate && input.dueDate < input.loanDate) {
    throw new Error('La fecha esperada de devolución no puede ser anterior a la fecha del préstamo.');
  }
  const personName = input.personName.trim();
  if (!personName) throw new Error('Escribe el nombre de la persona.');

  await withTransaction(async (txnRaw) => {
    const txn = txnRaw as unknown as Executor;
    const current = await txn.getFirstAsync<Debt>('SELECT * FROM debts WHERE id = ?', id);
    if (!current) throw new Error('La deuda no existe.');
    const paid = await paidSum(txn, id);
    const paymentsCount = await txn.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM debt_payments WHERE debt_id = ?',
      id,
    );
    if (input.amount < paid) {
      throw new Error('El monto no puede ser menor que el total ya abonado.');
    }
    if (current.currency !== input.currency && (paymentsCount?.n ?? 0) > 0) {
      throw new Error('No puedes cambiar la moneda porque ya hay abonos registrados.');
    }
    if (current.direction !== input.direction && (paymentsCount?.n ?? 0) > 0) {
      throw new Error('No puedes cambiar el sentido del préstamo porque ya hay abonos registrados.');
    }
    if (input.accountId != null) {
      const currency = await getAccountCurrency(txn, input.accountId);
      if (currency !== input.currency) throw new Error('La cuenta debe usar la misma moneda que el préstamo.');
    }
    const personId = await findOrCreatePerson(txn, personName, input.personId);
    const now = new Date().toISOString();
    await txn.runAsync(
      `UPDATE debts SET direction = ?, person_id = ?, principal = ?, currency = ?, loan_date = ?, due_date = ?,
        reason = ?, notes = ?, account_id = ?, updated_at = ? WHERE id = ?`,
      input.direction,
      personId,
      input.amount,
      input.currency,
      input.loanDate,
      input.dueDate || null,
      input.reason?.trim() || null,
      input.notes?.trim() || null,
      input.accountId ?? null,
      now,
      id,
    );
    const txType = input.direction === 'owed_to_me' ? 'loan_out' : 'loan_in';
    await txn.runAsync(
      `UPDATE transactions SET type = ?, amount = ?, currency = ?, account_id = ?, person_id = ?, date = ?, description = ?
       WHERE debt_id = ? AND type IN ('loan_out', 'loan_in')`,
      txType,
      input.amount,
      input.currency,
      input.accountId ?? null,
      personId,
      input.loanDate,
      loanDescription(input.direction, personName),
      id,
    );
    await refreshStatus(txn, id);
  });
}

/** Delete a debt together with its linked movement and payments. */
export async function deleteDebt(id: number): Promise<void> {
  await withTransaction(async (txnRaw) => {
    const txn = txnRaw as unknown as Executor;
    // Delete linked movements first so the ledger stays consistent even if cascades change.
    await txn.runAsync('DELETE FROM transactions WHERE debt_id = ?', id);
    await txn.runAsync('DELETE FROM debt_payments WHERE debt_id = ?', id);
    await txn.runAsync('DELETE FROM debts WHERE id = ?', id);
  });
}

export async function addPayment(input: PaymentInput): Promise<number> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('El abono debe ser mayor que cero.');
  if (!input.date) throw new Error('Selecciona la fecha del abono.');

  return withTransaction(async (txnRaw) => {
    const txn = txnRaw as unknown as Executor;
    const debt = await txn.getFirstAsync<Debt & { person_name: string }>(
      `SELECT d.*, p.name AS person_name FROM debts d JOIN people p ON p.id = d.person_id WHERE d.id = ?`,
      input.debtId,
    );
    if (!debt) throw new Error('La deuda no existe.');
    const paid = await paidSum(txn, input.debtId);
    const outstanding = debtOutstanding(debt.principal, paid);
    if (outstanding <= 0) throw new Error('Esta deuda ya está pagada por completo.');
    if (input.amount > outstanding) throw new Error('El abono supera el saldo pendiente de la deuda.');
    if (input.accountId != null) {
      const currency = await getAccountCurrency(txn, input.accountId);
      if (currency !== debt.currency) throw new Error('La cuenta debe usar la misma moneda que la deuda.');
    }

    const now = new Date().toISOString();
    const payment = await txn.runAsync(
      'INSERT INTO debt_payments (debt_id, amount, date, account_id, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      input.debtId,
      input.amount,
      input.date,
      input.accountId ?? null,
      input.notes?.trim() || null,
      now,
    );
    const paymentId = payment.lastInsertRowId;
    const txType = debt.direction === 'owed_to_me' ? 'payment_in' : 'payment_out';
    const description =
      debt.direction === 'owed_to_me' ? `Abono de ${debt.person_name}` : `Abono a ${debt.person_name}`;
    await txn.runAsync(
      `INSERT INTO transactions (type, amount, currency, account_id, person_id, debt_id, payment_id, description, date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      txType,
      input.amount,
      debt.currency,
      input.accountId ?? null,
      debt.person_id,
      input.debtId,
      paymentId,
      description,
      input.date,
      now,
    );
    await refreshStatus(txn, input.debtId);
    return paymentId;
  });
}

/** Delete one payment; its linked movement is removed by the foreign key cascade. */
export async function deletePayment(paymentId: number): Promise<void> {
  await withTransaction(async (txnRaw) => {
    const txn = txnRaw as unknown as Executor;
    const payment = await txn.getFirstAsync<{ debt_id: number }>('SELECT debt_id FROM debt_payments WHERE id = ?', paymentId);
    if (!payment) return;
    await txn.runAsync('DELETE FROM debt_payments WHERE id = ?', paymentId);
    await refreshStatus(txn, payment.debt_id);
  });
}

export async function listPayments(debtId: number): Promise<DebtPaymentWithDetails[]> {
  const db = await getDb();
  return db.getAllAsync<DebtPaymentWithDetails>(
    `SELECT dp.*, a.name AS account_name FROM debt_payments dp
     LEFT JOIN accounts a ON a.id = dp.account_id
     WHERE dp.debt_id = ? ORDER BY dp.date DESC, dp.id DESC`,
    debtId,
  );
}

/** Every debt and payment of one person, newest first. */
export async function listPersonPayments(personId: number): Promise<DebtPaymentWithDetails[]> {
  const db = await getDb();
  return db.getAllAsync<DebtPaymentWithDetails>(
    `SELECT dp.*, a.name AS account_name, d.direction AS debt_direction, d.currency AS currency, p.name AS person_name
     FROM debt_payments dp
     JOIN debts d ON d.id = dp.debt_id
     JOIN people p ON p.id = d.person_id
     LEFT JOIN accounts a ON a.id = dp.account_id
     WHERE d.person_id = ? ORDER BY dp.date DESC, dp.id DESC`,
    personId,
  );
}

export async function listPersonDebts(personId: number): Promise<DebtWithDetails[]> {
  const all = await listDebts();
  return all.filter((d) => d.person_id === personId);
}
