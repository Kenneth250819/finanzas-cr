/**
 * Aggregations for the statistics screen and charts.
 * Pure functions: they receive transactions and return chart-ready series.
 */

import type { Currency } from './money';
import {
  MONTHS_SHORT,
  addDaysISO,
  daysInMonth,
  isInRange,
  monthRange,
  parseISODate,
  toISODate,
  yearRange,
  type DateRange,
} from './dates';
import { txEffectOnAccount, type AccountLike, type TxLike } from './finance';

export interface PeriodBucket {
  label: string;
  from: string;
  to: string;
}

export interface Series {
  labels: string[];
  values: number[];
}

export interface DualSeries {
  labels: string[];
  first: number[];
  second: number[];
}

/** Days 1..N of a month as buckets. */
export function dailyBuckets(year: number, month0: number): PeriodBucket[] {
  const total = daysInMonth(year, month0);
  const buckets: PeriodBucket[] = [];
  for (let day = 1; day <= total; day++) {
    const iso = toISODate(new Date(year, month0, day));
    buckets.push({ label: String(day), from: iso, to: iso });
  }
  return buckets;
}

/** Five week groups of a month: days 1-7, 8-14, 15-21, 22-28 and the rest. */
export function weeklyBuckets(year: number, month0: number): PeriodBucket[] {
  const total = daysInMonth(year, month0);
  const buckets: PeriodBucket[] = [];
  let day = 1;
  let index = 1;
  while (day <= total) {
    const end = Math.min(day + 6, total);
    buckets.push({
      label: `S${index}`,
      from: toISODate(new Date(year, month0, day)),
      to: toISODate(new Date(year, month0, end)),
    });
    day = end + 1;
    index++;
  }
  return buckets;
}

/** The 12 months of a year as buckets. */
export function monthlyBuckets(year: number): PeriodBucket[] {
  return Array.from({ length: 12 }, (_, m) => {
    const range = monthRange(year, m);
    return { label: MONTHS_SHORT[m], from: range.from, to: range.to };
  });
}

/**
 * Sum income and expenses per bucket for one currency.
 * Returns two parallel arrays aligned with the buckets.
 */
export function incomeExpenseByBuckets(txs: TxLike[], buckets: PeriodBucket[], currency: Currency): DualSeries {
  const labels = buckets.map((b) => b.label);
  const income = buckets.map(() => 0);
  const expense = buckets.map(() => 0);
  for (const tx of txs) {
    if (tx.currency !== currency) continue;
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    const idx = buckets.findIndex((b) => isInRange(tx.date, b));
    if (idx < 0) continue;
    if (tx.type === 'income') income[idx] += tx.amount;
    else expense[idx] += tx.amount;
  }
  return { labels, first: income, second: expense };
}

/** Total expenses per bucket for one currency. */
export function expensesByBuckets(txs: TxLike[], buckets: PeriodBucket[], currency: Currency): Series {
  const values = buckets.map(() => 0);
  for (const tx of txs) {
    if (tx.currency !== currency || tx.type !== 'expense') continue;
    const idx = buckets.findIndex((b) => isInRange(tx.date, b));
    if (idx >= 0) values[idx] += tx.amount;
  }
  return { labels: buckets.map((b) => b.label), values };
}

/** Expenses grouped by category inside a range, sorted from largest to smallest. */
export function expensesByCategory(
  txs: TxLike[],
  range: DateRange,
  currency: Currency,
): { categoryId: number; total: number }[] {
  const map = new Map<number, number>();
  let uncategorized = 0;
  for (const tx of txs) {
    if (tx.type !== 'expense' || tx.currency !== currency || !isInRange(tx.date, range)) continue;
    if (tx.category_id == null) {
      uncategorized += tx.amount;
      continue;
    }
    map.set(tx.category_id, (map.get(tx.category_id) ?? 0) + tx.amount);
  }
  const result = Array.from(map.entries()).map(([categoryId, total]) => ({ categoryId, total }));
  if (uncategorized > 0) result.push({ categoryId: 0, total: uncategorized });
  return result.sort((a, b) => b.total - a.total);
}

/**
 * Running balance per bucket for the accounts of one currency.
 * Starts with the account initial balances plus every movement before the range,
 * then adds the net flow of each bucket.
 */
export function balanceEvolution(
  accounts: AccountLike[],
  txs: TxLike[],
  currency: Currency,
  buckets: PeriodBucket[],
  rangeStart: string,
): Series {
  const ids = new Set(accounts.filter((a) => a.currency === currency).map((a) => a.id));

  const effectOnCurrency = (tx: TxLike): number => {
    let effect = 0;
    if (tx.account_id != null && ids.has(tx.account_id)) effect += txEffectOnAccount(tx, tx.account_id);
    if (
      tx.type === 'transfer' &&
      tx.to_account_id != null &&
      tx.to_account_id !== tx.account_id &&
      ids.has(tx.to_account_id)
    ) {
      effect += tx.to_amount ?? tx.amount;
    }
    return effect;
  };

  let running = accounts.reduce((acc, a) => (ids.has(a.id) ? acc + a.initial_balance : acc), 0);
  for (const tx of txs) {
    if (tx.date < rangeStart) running += effectOnCurrency(tx);
  }

  const values = buckets.map((bucket) => {
    for (const tx of txs) {
      if (tx.date >= bucket.from && tx.date <= bucket.to) running += effectOnCurrency(tx);
    }
    return running;
  });

  return { labels: buckets.map((b) => b.label), values };
}

/** Sum of a transaction type inside a range for one currency. */
export function sumByType(txs: TxLike[], range: DateRange, currency: Currency, type: TxLike['type']): number {
  return txs.reduce(
    (acc, tx) => (tx.type === type && tx.currency === currency && isInRange(tx.date, range) ? acc + tx.amount : acc),
    0,
  );
}

/** Buckets for the monthly view: weeks for the comparison chart and days for the daily chart. */
export function monthBuckets(year: number, month0: number): { weeks: PeriodBucket[]; days: PeriodBucket[] } {
  return { weeks: weeklyBuckets(year, month0), days: dailyBuckets(year, month0) };
}

export function rangeForMode(mode: 'month' | 'year', year: number, month0: number): DateRange {
  return mode === 'month' ? monthRange(year, month0) : yearRange(year);
}

/** Helper used by CSV tests and reports: sum of every expense in a range. */
export function totalExpenses(txs: TxLike[], range: DateRange, currency: Currency): number {
  return sumByType(txs, range, currency, 'expense');
}

/** Date of the end of the previous month, used in labels. */
export function previousMonthOf(year: number, month0: number): { year: number; month: number } {
  const d = parseISODate(addDaysISO(monthRange(year, month0).from, -1));
  return { year: d.getFullYear(), month: d.getMonth() };
}
