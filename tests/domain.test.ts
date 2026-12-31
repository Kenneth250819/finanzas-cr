import test from 'node:test';
import assert from 'node:assert/strict';

import {
  amountToInput,
  convertMinor,
  formatMoney,
  formatPercent,
  formatRate,
  formatSigned,
  parseAmount,
} from '../src/domain/money';
import {
  addMonths,
  daysInMonth,
  formatDateLong,
  isInRange,
  monthRange,
  relativeDayLabel,
  weekRange,
  yearRange,
} from '../src/domain/dates';
import {
  accountBalance,
  computeDebtStatus,
  consolidateBalance,
  debtOutstanding,
  filterTransactions,
  percentChange,
  periodRange,
  summarizeRange,
  totalBalanceForCurrency,
  txEffectOnAccount,
  type TxLike,
} from '../src/domain/finance';
import {
  balanceEvolution,
  dailyBuckets,
  expensesByBuckets,
  expensesByCategory,
  incomeExpenseByBuckets,
  monthlyBuckets,
  weeklyBuckets,
} from '../src/domain/stats';
import { buildCsv } from '../src/domain/csv';
import { decryptWithPassword, encryptWithPassword } from '../src/utils/crypto';

function tx(partial: Partial<TxLike> & Pick<TxLike, 'id' | 'type' | 'amount' | 'date'>): TxLike {
  return {
    currency: 'CRC',
    account_id: 1,
    to_account_id: null,
    to_amount: null,
    ...partial,
  };
}

test('money: formatMoney uses CRC and USD conventions', () => {
  assert.equal(formatMoney(5000000, 'CRC'), '₡50.000,00');
  assert.equal(formatMoney(125050, 'USD'), '$1,250.50');
  assert.equal(formatMoney(-3000000, 'CRC'), '-₡30.000,00');
  assert.equal(formatMoney(5000000, 'CRC', { decimals: false }), '₡50.000');
  assert.equal(formatSigned(100, 'USD'), '+$1.00');
  assert.equal(formatSigned(-100, 'USD'), '-$1.00');
  assert.equal(formatSigned(0, 'USD'), '$0.00');
});

test('money: parseAmount accepts common Costa Rican and US formats', () => {
  assert.equal(parseAmount('50000'), 5000000);
  assert.equal(parseAmount('50.000'), 5000000);
  assert.equal(parseAmount('50.000,50'), 5000050);
  assert.equal(parseAmount('50000.50'), 5000050);
  assert.equal(parseAmount('1,250.75'), 125075);
  assert.equal(parseAmount('1234,5'), 123450);
  assert.equal(parseAmount('₡5.000'), 500000);
  assert.equal(parseAmount('$12.50'), 1250);
  assert.equal(parseAmount('0'), 0);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('-50'), null);
});

test('money: amountToInput round-trips through parseAmount', () => {
  assert.equal(amountToInput(5000000), '50000');
  assert.equal(amountToInput(5000050), '50000.5');
  assert.equal(amountToInput(1250), '12.5');
  assert.equal(parseAmount(amountToInput(123456)), 123456);
});

test('money: conversion uses the manual rate without mixing currencies', () => {
  assert.equal(convertMinor(10000, 'USD', 'CRC', 510), 5100000);
  assert.equal(convertMinor(5100000, 'CRC', 'USD', 510), 10000);
  assert.equal(convertMinor(12345, 'CRC', 'CRC', 510), 12345);
  assert.equal(convertMinor(500, 'USD', 'USD', 510), 500);
  assert.equal(consolidateBalance({ CRC: 100000, USD: 10000 }, 'CRC', 510), 100000 + 5100000);
  assert.equal(consolidateBalance({ CRC: 5100000, USD: 0 }, 'USD', 510), 10000);
  assert.equal(formatRate(510), '₡510,00');
  assert.equal(formatRate(510.5), '₡510,50');
  assert.equal(formatPercent(-0.125, { signed: true }), '-12,5 %');
  assert.equal(formatPercent(0.5), '50,0 %');
});

test('dates: ranges and helpers', () => {
  assert.deepEqual(monthRange(2026, 11), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(yearRange(2026), { from: '2026-01-01', to: '2026-12-31' });
  // 31 Dec 2026 is a Thursday: the week runs from Monday 28 Dec to Sunday 3 Jan.
  assert.deepEqual(weekRange('2026-12-31'), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(addMonths(2026, 0, -1), { year: 2025, month: 11 });
  assert.equal(daysInMonth(2026, 1), 28);
  assert.equal(formatDateLong('2026-12-31'), '31 dic 2026');
  assert.equal(relativeDayLabel('2026-12-31', '2026-12-31'), 'Hoy');
  assert.equal(relativeDayLabel('2026-12-30', '2026-12-31'), 'Ayer');
  assert.equal(isInRange('2026-12-31', { from: '2026-12-01', to: '2026-12-31' }), true);
  assert.equal(isInRange('2027-01-01', { from: '2026-12-01', to: '2026-12-31' }), false);
  assert.deepEqual(periodRange('day', '2026-12-31'), { from: '2026-12-31', to: '2026-12-31' });
  assert.deepEqual(periodRange('month', '2026-12-31'), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(periodRange('custom', '2026-12-31', '2026-12-10', '2026-12-01'), { from: '2026-12-01', to: '2026-12-10' });
  assert.equal(periodRange('all', '2026-12-31'), null);
});

test('debts: status and outstanding balance follow partial payments, due date and full payment', () => {
  const principal = 5000000; // ₡50.000,00
  const paid = 2000000; // ₡20.000,00
  assert.equal(debtOutstanding(principal, paid), 3000000);
  assert.equal(debtOutstanding(principal, principal), 0);
  assert.equal(debtOutstanding(principal, principal + 100), 0);

  assert.equal(computeDebtStatus(principal, 0, null, '2026-12-31'), 'pending');
  assert.equal(computeDebtStatus(principal, 0, '2027-01-10', '2026-12-31'), 'pending');
  assert.equal(computeDebtStatus(principal, 0, '2026-12-01', '2026-12-31'), 'overdue');
  assert.equal(computeDebtStatus(principal, paid, '2027-01-10', '2026-12-31'), 'partial');
  assert.equal(computeDebtStatus(principal, paid, '2026-12-01', '2026-12-31'), 'overdue');
  assert.equal(computeDebtStatus(principal, principal, '2026-12-01', '2026-12-31'), 'paid');
});

test('accounts: effects of every movement type are signed correctly and never double counted', () => {
  const income = tx({ id: 1, type: 'income', amount: 500000, date: '2026-12-01' });
  const expense = tx({ id: 2, type: 'expense', amount: 200000, date: '2026-12-02' });
  const transferOut = tx({ id: 3, type: 'transfer', amount: 100000, date: '2026-12-03', account_id: 1, to_account_id: 2, to_amount: 100000 });
  const loanOut = tx({ id: 4, type: 'loan_out', amount: 5000000, date: '2026-12-04' });
  const paymentIn = tx({ id: 5, type: 'payment_in', amount: 2000000, date: '2026-12-05' });
  const loanIn = tx({ id: 6, type: 'loan_in', amount: 300000, date: '2026-12-06', account_id: 1 });
  const paymentOut = tx({ id: 7, type: 'payment_out', amount: 100000, date: '2026-12-07', account_id: 1 });

  assert.equal(txEffectOnAccount(income, 1), 500000);
  assert.equal(txEffectOnAccount(expense, 1), -200000);
  assert.equal(txEffectOnAccount(transferOut, 1), -100000);
  assert.equal(txEffectOnAccount(transferOut, 2), 100000);
  assert.equal(txEffectOnAccount(transferOut, 3), 0);
  assert.equal(txEffectOnAccount(loanOut, 1), -5000000);
  assert.equal(txEffectOnAccount(paymentIn, 1), 2000000);
  assert.equal(txEffectOnAccount(loanIn, 1), 300000);
  assert.equal(txEffectOnAccount(paymentOut, 1), -100000);
  assert.equal(txEffectOnAccount(income, 2), 0);

  const all = [income, expense, transferOut, loanOut, paymentIn, loanIn, paymentOut];
  // initial 1,000,000 + 500,000 - 200,000 - 100,000 - 5,000,000 + 2,000,000 + 300,000 - 100,000 = -1,600,000
  assert.equal(accountBalance(1000000, all, 1), -1600000);
  // Account 2 receives the transfer only.
  assert.equal(accountBalance(0, all, 2), 100000);
});

test('accounts: currency totals stay separate and a transfer only moves money', () => {
  const accounts = [
    { id: 1, currency: 'CRC' as const, initial_balance: 1000000 },
    { id: 2, currency: 'USD' as const, initial_balance: 50000 },
  ];
  const txs: TxLike[] = [
    tx({ id: 1, type: 'income', amount: 500000, date: '2026-12-01', account_id: 1 }),
    tx({ id: 2, type: 'expense', amount: 200000, date: '2026-12-02', account_id: 1 }),
    // Transfer $100.00 (10,000 cents) from USD account 2 to CRC account 1 at 510 => ₡51,000.00
    tx({ id: 3, type: 'transfer', amount: 10000, currency: 'USD', date: '2026-12-03', account_id: 2, to_account_id: 1, to_amount: 5100000 }),
  ];
  assert.equal(totalBalanceForCurrency(accounts, txs, 'CRC'), 1000000 + 500000 - 200000 + 5100000);
  assert.equal(totalBalanceForCurrency(accounts, txs, 'USD'), 50000 - 10000);
  // A same-currency transfer nets to zero.
  const same: TxLike[] = [tx({ id: 9, type: 'transfer', amount: 300000, date: '2026-12-04', account_id: 1, to_account_id: 1, to_amount: 300000 })];
  assert.equal(totalBalanceForCurrency([accounts[0]], same, 'CRC'), 1000000);
});

test('monthly summary ignores transfers, loans and payments; percent change handles zero base', () => {
  const range = { from: '2026-12-01', to: '2026-12-31' };
  const txs: TxLike[] = [
    tx({ id: 1, type: 'income', amount: 1000000, date: '2026-12-01' }),
    tx({ id: 2, type: 'expense', amount: 400000, date: '2026-12-05' }),
    tx({ id: 3, type: 'transfer', amount: 999999, date: '2026-12-06' }),
    tx({ id: 4, type: 'loan_out', amount: 500000, date: '2026-12-07' }),
    tx({ id: 5, type: 'payment_in', amount: 100000, date: '2026-12-08' }),
    tx({ id: 6, type: 'expense', amount: 700000, currency: 'USD', date: '2026-12-09' }),
    tx({ id: 7, type: 'expense', amount: 999, date: '2027-01-01' }),
  ];
  assert.deepEqual(summarizeRange(txs, range, 'CRC'), { income: 1000000, expense: 400000, balance: 600000 });
  assert.deepEqual(summarizeRange(txs, range, 'USD'), { income: 0, expense: 700000, balance: -700000 });
  assert.equal(percentChange(150, 100), 0.5);
  assert.equal(percentChange(100, 0), null);
});

test('history filters: period, type, currency, category, person, account and accent-insensitive search', () => {
  const today = '2026-12-31';
  const txs: TxLike[] = [
    tx({ id: 1, type: 'expense', amount: 500000, date: '2026-12-31', category_id: 1, category_name: 'Alimentación', description: 'Almuerzo', person_id: null }),
    tx({ id: 2, type: 'income', amount: 1000000, date: '2026-12-01', category_id: 2, category_name: 'Salario' }),
    tx({ id: 3, type: 'loan_out', amount: 5000000, date: '2026-11-15', person_id: 7, person_name: 'Carlos', debt_id: 3, account_id: null }),
    tx({ id: 4, type: 'transfer', amount: 20000, currency: 'USD', date: '2026-12-20', account_id: 2, to_account_id: 1, to_amount: 20000, account_name: 'Ahorros USD', to_account_name: 'Efectivo' }),
    tx({ id: 5, type: 'payment_in', amount: 2000000, date: '2026-12-28', person_id: 7, person_name: 'Carlos', debt_id: 3, account_id: 1 }),
  ];

  assert.equal(filterTransactions(txs, { period: 'day' }, today).length, 1);
  assert.equal(filterTransactions(txs, { period: 'month' }, today).length, 4);
  assert.equal(filterTransactions(txs, { period: 'year' }, today).length, 5);
  assert.deepEqual(filterTransactions(txs, { period: 'custom', from: '2026-11-01', to: '2026-11-30' }, today).map((t) => t.id), [3]);
  assert.deepEqual(filterTransactions(txs, { type: 'loan_out' }, today).map((t) => t.id), [3]);
  assert.deepEqual(filterTransactions(txs, { currency: 'USD' }, today).map((t) => t.id), [4]);
  assert.deepEqual(filterTransactions(txs, { categoryId: 1 }, today).map((t) => t.id), [1]);
  assert.deepEqual(filterTransactions(txs, { personId: 7 }, today).map((t) => t.id), [3, 5]);
  // Account filter matches source and destination accounts (transfers included).
  assert.deepEqual(filterTransactions(txs, { accountId: 1 }, today).map((t) => t.id), [1, 2, 4, 5]);
  assert.deepEqual(filterTransactions(txs, { search: 'CARLOS' }, today).map((t) => t.id), [3, 5]);
  assert.deepEqual(filterTransactions(txs, { search: 'alimentacion' }, today).map((t) => t.id), [1]);
  assert.deepEqual(filterTransactions(txs, { search: '50000' }, today).map((t) => t.id), [3]);
  assert.equal(filterTransactions(txs, { period: 'month', type: 'expense', search: 'almuerzo' }, today).length, 1);
  assert.equal(filterTransactions(txs, { period: 'month', type: 'expense', search: 'carlos' }, today).length, 0);
});

test('stats: bucket series aggregate by period and currency', () => {
  const txs: TxLike[] = [
    tx({ id: 1, type: 'income', amount: 1000000, date: '2026-12-01' }),
    tx({ id: 2, type: 'expense', amount: 100000, date: '2026-12-01', category_id: 10 }),
    tx({ id: 3, type: 'expense', amount: 50000, date: '2026-12-08', category_id: 10 }),
    tx({ id: 4, type: 'expense', amount: 25000, date: '2026-12-31', category_id: 11 }),
    tx({ id: 5, type: 'expense', amount: 999999, currency: 'USD', date: '2026-12-10', category_id: 10 }),
    tx({ id: 6, type: 'expense', amount: 777, date: '2026-01-02', category_id: 10 }),
  ];

  assert.equal(dailyBuckets(2026, 11).length, 31);
  assert.equal(monthlyBuckets(2026).length, 12);
  const weeks = weeklyBuckets(2026, 11);
  assert.equal(weeks.length, 5);
  assert.deepEqual(weeks[0], { label: 'S1', from: '2026-12-01', to: '2026-12-07' });
  assert.deepEqual(weeks[4], { label: 'S5', from: '2026-12-29', to: '2026-12-31' });

  const ie = incomeExpenseByBuckets(txs, weeks, 'CRC');
  assert.deepEqual(ie.first, [1000000, 0, 0, 0, 0]);
  assert.deepEqual(ie.second, [100000, 50000, 0, 0, 25000]);

  const monthly = expensesByBuckets(txs, monthlyBuckets(2026), 'CRC');
  assert.equal(monthly.values[11], 175000);
  assert.equal(monthly.values[0], 777);
  assert.equal(monthly.values.reduce((a, b) => a + b, 0), 175777);

  const range = { from: '2026-12-01', to: '2026-12-31' };
  assert.deepEqual(expensesByCategory(txs, range, 'CRC'), [
    { categoryId: 10, total: 150000 },
    { categoryId: 11, total: 25000 },
  ]);
  assert.deepEqual(expensesByCategory(txs, range, 'USD'), [{ categoryId: 10, total: 999999 }]);
});

test('stats: balance evolution starts from the initial balance and adds flows in order', () => {
  const accounts = [
    { id: 1, currency: 'CRC' as const, initial_balance: 100000 },
    { id: 2, currency: 'CRC' as const, initial_balance: 0 },
  ];
  const txs: TxLike[] = [
    tx({ id: 1, type: 'income', amount: 50000, date: '2026-11-30' }),
    tx({ id: 2, type: 'expense', amount: 20000, date: '2026-12-02' }),
    tx({ id: 3, type: 'income', amount: 70000, date: '2026-12-03' }),
    // Internal transfer: it must not change the total balance of the currency.
    tx({ id: 4, type: 'transfer', amount: 90000, date: '2026-12-03', account_id: 1, to_account_id: 2, to_amount: 90000 }),
  ];
  const buckets = dailyBuckets(2026, 11).slice(0, 3);
  const series = balanceEvolution(accounts, txs, 'CRC', buckets, '2026-12-01');
  // Opening: 100000 + 50000 = 150000; day 1: no flow; day 2: -20000; day 3: +70000 (transfer nets to zero).
  assert.deepEqual(series.values, [150000, 130000, 200000]);
});

test('csv: Excel friendly output with BOM, separator hint, decimal comma and escaping', () => {
  const csv = buildCsv([
    {
      date: '2026-12-31',
      time: '14:30',
      type: 'expense',
      description: 'Almuerzo "especial"; con nota',
      category: 'Alimentación',
      person: null,
      account: 'Efectivo',
      toAccount: null,
      amountMinor: 5000000,
      currency: 'CRC',
      toAmountMinor: null,
      toCurrency: 'CRC',
      rate: null,
      paymentMethod: 'Efectivo',
      notes: 'Primera línea\nsegunda línea',
    },
  ]);
  assert.ok(csv.startsWith('\uFEFFsep=;\r\n'));
  assert.ok(csv.includes('"Fecha";"Hora";"Tipo";"Descripción"'));
  assert.ok(
    csv.includes(
      '"31/12/2026";"14:30";"Gasto";"Almuerzo ""especial""; con nota";"Alimentación";"";"Efectivo";"";50000,00;"CRC";;"CRC";;"Efectivo";"Primera línea\nsegunda línea"',
    ),
  );
});

test('crypto: backups are encrypted with the password and fail with a wrong one', () => {
  const salt = '00112233445566778899aabbccddeeff';
  const iv = 'ffeeddccbbaa99887766554433221100';
  const envelope = encryptWithPassword('{"hola":"mundo"}', 'clave-segura', salt, iv, 100);
  assert.equal(envelope.format, 'finanzas-cr-backup');
  assert.notEqual(envelope.ciphertext, '{"hola":"mundo"}');
  assert.equal(decryptWithPassword(envelope, 'clave-segura'), '{"hola":"mundo"}');
  assert.throws(() => decryptWithPassword(envelope, 'clave-incorrecta'), /Contraseña incorrecta/);
  assert.throws(() => decryptWithPassword({ ...envelope, format: 'otro' as never }, 'clave-segura'), /no es una copia de seguridad válida/);
});
