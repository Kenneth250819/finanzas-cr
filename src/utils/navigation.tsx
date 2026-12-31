import { router } from 'expo-router';
import type { TxType } from '@/domain/finance';

/** Open the right screen for a movement row. Loans and payments open the debt detail. */
export function openTransaction(tx: { id: number; type: TxType; debt_id?: number | null }): void {
  if (tx.type === 'income' || tx.type === 'expense' || tx.type === 'transfer') {
    router.push({ pathname: '/transaccion', params: { id: String(tx.id) } });
    return;
  }
  if (tx.debt_id != null) {
    router.push({ pathname: '/deuda/[id]', params: { id: String(tx.debt_id) } });
  }
}

export function percentRatio(part: number, total: number): number {
  if (total <= 0) return 0;
  return part / total;
}
