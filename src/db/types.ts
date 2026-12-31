import type { Currency } from '../domain/money';
import type { DebtDirection, DebtStatus, TxType } from '../domain/finance';

export interface Account {
  id: number;
  name: string;
  currency: Currency;
  initial_balance: number;
  icon: string | null;
  color: string | null;
  is_archived: number;
  created_at: string;
}

export interface AccountWithBalance extends Account {
  balance: number;
}

export interface Category {
  id: number;
  name: string;
  kind: 'expense' | 'income';
  icon: string;
  color: string;
  is_custom: number;
  is_archived: number;
  created_at: string;
}

export interface Person {
  id: number;
  name: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
}

export interface Debt {
  id: number;
  direction: DebtDirection;
  person_id: number;
  principal: number;
  currency: Currency;
  loan_date: string;
  due_date: string | null;
  reason: string | null;
  notes: string | null;
  status: DebtStatus;
  account_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface DebtWithDetails extends Debt {
  person_name: string;
  paid: number;
  outstanding: number;
  effective_status: DebtStatus;
  payments_count: number;
  account_name: string | null;
}

export interface DebtPayment {
  id: number;
  debt_id: number;
  amount: number;
  date: string;
  account_id: number | null;
  notes: string | null;
  created_at: string;
}

export interface DebtPaymentWithDetails extends DebtPayment {
  account_name: string | null;
  debt_direction?: DebtDirection;
  person_name?: string;
  currency?: Currency;
}

export interface Transaction {
  id: number;
  type: TxType;
  amount: number;
  currency: Currency;
  account_id: number | null;
  to_account_id: number | null;
  to_amount: number | null;
  rate: number | null;
  category_id: number | null;
  person_id: number | null;
  debt_id: number | null;
  payment_id: number | null;
  description: string | null;
  notes: string | null;
  date: string;
  time: string | null;
  payment_method: string | null;
  created_at: string;
}

export interface TransactionRow extends Transaction {
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  account_name: string | null;
  to_account_name: string | null;
  person_name: string | null;
}

export interface Budget {
  id: number;
  category_id: number;
  currency: Currency;
  amount: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface BudgetWithUsage extends Budget {
  category_name: string;
  category_icon: string;
  category_color: string;
  used: number;
}

export interface ExchangeRateEntry {
  id: number;
  rate: number;
  effective_at: string;
  note: string | null;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  exchangeRate: number;
  exchangeRateDate: string | null;
  consolidatedCurrency: Currency;
  defaultCurrency: Currency;
}

export interface AccountInput {
  name: string;
  currency: Currency;
  initialBalance: number;
  icon?: string | null;
  color?: string | null;
}

export interface TransactionInput {
  type: Extract<TxType, 'income' | 'expense' | 'transfer'>;
  amount: number;
  currency: Currency;
  accountId: number | null;
  toAccountId?: number | null;
  categoryId?: number | null;
  description?: string | null;
  notes?: string | null;
  date: string;
  time?: string | null;
  paymentMethod?: string | null;
}

export interface DebtInput {
  direction: DebtDirection;
  personName: string;
  personId?: number | null;
  amount: number;
  currency: Currency;
  loanDate: string;
  dueDate?: string | null;
  reason?: string | null;
  notes?: string | null;
  accountId?: number | null;
}

export interface PaymentInput {
  debtId: number;
  amount: number;
  date: string;
  accountId?: number | null;
  notes?: string | null;
}
