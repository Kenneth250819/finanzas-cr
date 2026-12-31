import { getDb } from './client';
import type { DateRange } from '../domain/dates';
import type { Currency } from '../domain/money';
import type { BudgetWithUsage } from './types';

/** Budgets with the amount spent in the given range for each budget's category and currency. */
export async function listBudgetsWithUsage(range: DateRange): Promise<BudgetWithUsage[]> {
  const db = await getDb();
  return db.getAllAsync<BudgetWithUsage>(
    `SELECT b.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
       COALESCE((
         SELECT SUM(t.amount) FROM transactions t
         WHERE t.type = 'expense' AND t.category_id = b.category_id
           AND t.currency = b.currency AND t.date >= ? AND t.date <= ?
       ), 0) AS used
     FROM budgets b
     JOIN categories c ON c.id = b.category_id
     WHERE b.is_active = 1
     ORDER BY c.name COLLATE NOCASE`,
    range.from,
    range.to,
  );
}

/** Create or update the monthly budget of a category in a currency. */
export async function upsertBudget(input: { categoryId: number; currency: Currency; amount: number }): Promise<void> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('El presupuesto debe ser mayor que cero.');
  }
  const db = await getDb();
  const category = await db.getFirstAsync<{ kind: string }>('SELECT kind FROM categories WHERE id = ?', input.categoryId);
  if (!category) throw new Error('La categoría seleccionada no existe.');
  if (category.kind !== 'expense') throw new Error('Solo se pueden presupuestar categorías de gastos.');
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO budgets (category_id, currency, amount, is_active, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?)
     ON CONFLICT(category_id, currency) DO UPDATE SET amount = excluded.amount, is_active = 1, updated_at = excluded.updated_at`,
    input.categoryId,
    input.currency,
    input.amount,
    now,
    now,
  );
}

export async function deleteBudget(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM budgets WHERE id = ?', id);
}
