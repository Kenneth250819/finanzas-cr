/**
 * Pure financial calculations shared by the UI and the tests.
 * No React Native or database imports here.
 */

import { convertMinor, type Currency } from './money';
import { addDaysISO, isInRange, monthRange, todayISO, weekRange, yearRange, type DateRange } from './dates';

export type TxType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'loan_out'
  | 'loan_in'
  | 'payment_in'
  | 'payment_out';

export const TX_TYPES: TxType[] = [
  'income', 'expense', 'transfer', 'loan_out', 'loan_in', 'payment_in', 'payment_out',
];

export const TX_TYPE_LABELS: Record<TxType, string> = {
  income: 'Ingreso',
  expense: 'Gasto',
  transfer: 'Transferencia',
  loan_out: 'Dinero prestado',
  loan_in: 'Dinero recibido en préstamo',
  payment_in: 'Abono recibido',
  payment_out: 'Abono pagado',
};

export type DebtDirection = 'owed_to_me' | 'i_owe';
export const DEBT_DIRECTION_LABELS: Record<DebtDirection, string> = {
  owed_to_me: 'Me deben',
  i_owe: 'Debo',
};

export type DebtStatus = 'pending' | 'partial' | 'paid' | 'overdue';
export const DEBT_STATUS_LABELS: Record<DebtStatus, string> = {
  pending: 'Pendiente',
  partial: 'Parcialmente pagado',
  paid: 'Pagado',
  overdue: 'Vencido',
};

export interface TxLike {
  id: number;
  type: TxType;
  amount: number;
  currency: Currency;
  account_id: number | null;
  to_account_id: number | null;
  to_amount: number | null;
  category_id?: number | null;
  person_id?: number | null;
  debt_id?: number | null;
  date: string;
  time?: string | null;
  description?: string | null;
  notes?: string | null;
  category_name?: string | null;
  person_name?: string | null;
  account_name?: string | null;
  to_account_name?: string | null;
}

export interface AccountLike {
  id: number;
  currency: Currency;
  initial_balance: number;
}

/** Signed effect of a transaction on one account, in that account's currency. */
export function txEffectOnAccount(tx: TxLike, accountId: number): number {
  switch (tx.type) {
    case 'income':
    case 'loan_in':
    case 'payment_in':
      return tx.account_id === accountId ? tx.amount : 0;
    case 'expense':
    case 'loan_out':
    case 'payment_out':
      return tx.account_id === accountId ? -tx.amount : 0;
    case 'transfer': {
      let effect = 0;
      if (tx.account_id === accountId) effect -= tx.amount;
      if (tx.to_account_id === accountId) effect += tx.to_amount ?? tx.amount;
      return effect;
    }
    default:
      return 0;
  }
}

/** Current balance of an account: initial balance plus all its movements. */
export function accountBalance(initialBalance: number, txs: TxLike[], accountId: number): number {
  return txs.reduce((acc, tx) => acc + txEffectOnAccount(tx, accountId), initialBalance);
}

/** Sum of the balances of all accounts that use the given currency. */
export function totalBalanceForCurrency(accounts: AccountLike[], txs: TxLike[], currency: Currency): number {
  const ids = new Set(accounts.filter((a) => a.currency === currency).map((a) => a.id));
  let total = 0;
  for (const account of accounts) {
    if (ids.has(account.id)) total += account.initial_balance;
  }
  for (const tx of txs) {
    if (tx.account_id != null && ids.has(tx.account_id)) {
      total += txEffectOnAccount(tx, tx.account_id);
    }
    if (
      tx.type === 'transfer' &&
      tx.to_account_id != null &&
      tx.to_account_id !== tx.account_id &&
      ids.has(tx.to_account_id)
    ) {
      total += tx.to_amount ?? tx.amount;
    }
  }
  return total;
}

/** Sum of income and expenses inside a range for one currency. */
export function summarizeRange(
  txs: TxLike[],
  range: DateRange,
  currency: Currency,
): { income: number; expense: number; balance: number } {
  let income = 0;
  let expense = 0;
  for (const tx of txs) {
    if (!isInRange(tx.date, range) || tx.currency !== currency) continue;
    if (tx.type === 'income') income += tx.amount;
    if (tx.type === 'expense') expense += tx.amount;
  }
  return { income, expense, balance: income - expense };
}

/** Effective status of a debt from its numbers and due date. */
export function computeDebtStatus(
  principal: number,
  paid: number,
  dueDate: string | null | undefined,
  today: string,
): DebtStatus {
  if (paid >= principal) return 'paid';
  if (dueDate && dueDate < today) return 'overdue';
  if (paid > 0) return 'partial';
  return 'pending';
}

export function debtOutstanding(principal: number, paid: number): number {
  return Math.max(0, principal - paid);
}

/** Consolidated balance from separate currency totals, converted with the manual rate. */
export function consolidateBalance(
  balances: Record<Currency, number>,
  display: Currency,
  rateCrcPerUsd: number,
): number {
  const converted = convertMinor(balances.USD, 'USD', 'CRC', rateCrcPerUsd);
  if (display === 'CRC') {
    return balances.CRC + converted;
  }
  return balances.USD + convertMinor(balances.CRC, 'CRC', 'USD', rateCrcPerUsd);
}

/** Percentage change between two amounts. Returns null when the base is zero. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return (current - previous) / previous;
}

export type PeriodFilter = 'all' | 'day' | 'week' | 'month' | 'year' | 'custom';

export interface TxFilters {
  period?: PeriodFilter;
  from?: string | null;
  to?: string | null;
  type?: TxType | 'all';
  currency?: Currency | 'all';
  categoryId?: number | null;
  personId?: number | null;
  accountId?: number | null;
  search?: string;
}

/** Resolve the date range of a period filter. */
export function periodRange(period: PeriodFilter, today: string, from?: string | null, to?: string | null): DateRange | null {
  switch (period) {
    case 'all':
      return null;
    case 'day':
      return { from: today, to: today };
    case 'week':
      return weekRange(today);
    case 'month': {
      const d = new Date(`${today}T12:00:00`);
      return monthRange(d.getFullYear(), d.getMonth());
    }
    case 'year': {
      const d = new Date(`${today}T12:00:00`);
      return yearRange(d.getFullYear());
    }
    case 'custom': {
      const a = from || '0000-01-01';
      const b = to || addDaysISO(today, 3650);
      return a <= b ? { from: a, to: b } : { from: b, to: a };
    }
    default:
      return null;
  }
}

/** Normalize text for case and accent insensitive searches. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Filter and search transactions. The list keeps the order it receives. */
export function filterTransactions<T extends TxLike>(txs: T[], filters: TxFilters, today: string = todayISO()): T[] {
  const range = periodRange(filters.period ?? 'all', today, filters.from, filters.to);
  const type = filters.type ?? 'all';
  const currency = filters.currency ?? 'all';
  const categoryId = filters.categoryId ?? null;
  const personId = filters.personId ?? null;
  const accountId = filters.accountId ?? null;
  const search = normalizeText(filters.search ?? '');

  return txs.filter((tx) => {
    if (range && !isInRange(tx.date, range)) return false;
    if (type !== 'all' && tx.type !== type) return false;
    if (currency !== 'all' && tx.currency !== currency) return false;
    if (categoryId != null && tx.category_id !== categoryId) return false;
    if (personId != null && tx.person_id !== personId) return false;
    if (accountId != null && tx.account_id !== accountId && tx.to_account_id !== accountId) return false;
    if (search) {
      const haystack = [
        tx.description ?? '',
        tx.notes ?? '',
        tx.category_name ?? '',
        tx.person_name ?? '',
        tx.account_name ?? '',
        tx.to_account_name ?? '',
        TX_TYPE_LABELS[tx.type] ?? '',
        (tx.amount / 100).toFixed(2),
        String(Math.round(tx.amount / 100)),
      ]
        .join(' ')
        .toString();
      if (!normalizeText(haystack).includes(search)) return false;
    }
    return true;
  });
}
