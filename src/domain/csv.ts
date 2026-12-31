/**
 * Excel friendly CSV for the movements history.
 * - UTF-8 BOM so Excel detects the encoding.
 * - "sep=;" first line so Excel knows the delimiter.
 * - Amounts use a decimal comma (CRC and USD both have 2 decimals).
 */

import type { TxType } from './finance';
import { TX_TYPE_LABELS } from './finance';
import { formatDateShort } from './dates';

export interface CsvRow {
  date: string;
  time: string | null;
  type: TxType;
  description: string | null;
  category: string | null;
  person: string | null;
  account: string | null;
  toAccount: string | null;
  amountMinor: number;
  currency: string;
  toAmountMinor: number | null;
  toCurrency: string | null;
  rate: number | null;
  paymentMethod: string | null;
  notes: string | null;
}

export const CSV_HEADERS = [
  'Fecha',
  'Hora',
  'Tipo',
  'Descripción',
  'Categoría',
  'Persona',
  'Cuenta',
  'Cuenta destino',
  'Monto',
  'Moneda',
  'Monto destino',
  'Moneda destino',
  'Tipo de cambio',
  'Método de pago',
  'Notas',
];

function moneyNumber(minor: number | null): string {
  if (minor == null) return '';
  return (minor / 100).toFixed(2).replace('.', ',');
}

function rateNumber(rate: number | null): string {
  if (rate == null) return '';
  return String(rate).replace('.', ',');
}

function textCell(value: string | null | undefined): string {
  const text = value == null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildCsv(rows: CsvRow[]): string {
  const lines: string[] = ['sep=;', CSV_HEADERS.map(textCell).join(';')];
  for (const row of rows) {
    const cells = [
      textCell(formatDateShort(row.date)),
      textCell(row.time ?? ''),
      textCell(TX_TYPE_LABELS[row.type] ?? row.type),
      textCell(row.description ?? ''),
      textCell(row.category ?? ''),
      textCell(row.person ?? ''),
      textCell(row.account ?? ''),
      textCell(row.toAccount ?? ''),
      moneyNumber(row.amountMinor),
      textCell(row.currency),
      moneyNumber(row.toAmountMinor),
      textCell(row.toCurrency ?? ''),
      rateNumber(row.rate),
      textCell(row.paymentMethod ?? ''),
      textCell(row.notes ?? ''),
    ];
    lines.push(cells.join(';'));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
