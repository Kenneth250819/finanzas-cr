import { getDb } from './client';
import type { Category } from './types';

export interface CategoryInput {
  name: string;
  kind: 'expense' | 'income';
  icon: string;
  color: string;
}

export async function listCategories(kind?: 'expense' | 'income'): Promise<Category[]> {
  const db = await getDb();
  if (kind) {
    return db.getAllAsync<Category>(
      'SELECT * FROM categories WHERE is_archived = 0 AND kind = ? ORDER BY is_custom, name COLLATE NOCASE',
      kind,
    );
  }
  return db.getAllAsync<Category>(
    'SELECT * FROM categories WHERE is_archived = 0 ORDER BY kind DESC, is_custom, name COLLATE NOCASE',
  );
}

export async function getCategory(id: number): Promise<Category | null> {
  const db = await getDb();
  return db.getFirstAsync<Category>('SELECT * FROM categories WHERE id = ?', id);
}

function validateInput(input: CategoryInput) {
  const name = input.name.trim();
  if (!name) throw new Error('Escribe un nombre para la categoría.');
  if (name.length > 40) throw new Error('El nombre de la categoría es demasiado largo.');
}

async function assertUniqueName(name: string, kind: 'expense' | 'income', ignoreId?: number) {
  const db = await getDb();
  const row = await db.getFirstAsync<{ id: number; name: string }>(
    'SELECT id, name FROM categories WHERE lower(name) = lower(?) AND kind = ?',
    name,
    kind,
  );
  if (row && row.id !== ignoreId) throw new Error(`Ya existe una categoría llamada "${row.name}".`);
}

export async function createCategory(input: CategoryInput): Promise<number> {
  validateInput(input);
  const name = input.name.trim();
  await assertUniqueName(name, input.kind);
  const db = await getDb();
  const result = await db.runAsync(
    'INSERT INTO categories (name, kind, icon, color, is_custom, created_at) VALUES (?, ?, ?, ?, 1, ?)',
    name,
    input.kind,
    input.icon,
    input.color,
    new Date().toISOString(),
  );
  return result.lastInsertRowId;
}

export async function updateCategory(id: number, input: Omit<CategoryInput, 'kind'>): Promise<void> {
  const current = await getCategory(id);
  if (!current) throw new Error('La categoría no existe.');
  if (!current.is_custom) throw new Error('Las categorías predeterminadas no se pueden editar.');
  const name = input.name.trim();
  if (!name) throw new Error('Escribe un nombre para la categoría.');
  await assertUniqueName(name, current.kind, id);
  const db = await getDb();
  await db.runAsync('UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?', name, input.icon, input.color, id);
}

export async function getCategoryUsage(id: number): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT
      (SELECT COUNT(*) FROM transactions WHERE category_id = ?) +
      (SELECT COUNT(*) FROM budgets WHERE category_id = ?) AS total`,
    id,
    id,
  );
  return row?.total ?? 0;
}

/** Delete a custom category only when it has no movements or budgets. */
export async function deleteCategory(id: number): Promise<void> {
  const current = await getCategory(id);
  if (!current) return;
  if (!current.is_custom) throw new Error('Las categorías predeterminadas no se pueden eliminar.');
  const usage = await getCategoryUsage(id);
  if (usage > 0) {
    throw new Error('La categoría tiene movimientos o presupuestos asociados y no se puede eliminar.');
  }
  const db = await getDb();
  await db.runAsync('DELETE FROM categories WHERE id = ?', id);
}
