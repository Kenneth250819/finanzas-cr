/**
 * Money helpers.
 * All amounts are stored as integer minor units (céntimos / cents) to avoid
 * floating point rounding errors. 1 CRC = 100 minor units, 1 USD = 100 minor units.
 */

export type Currency = 'CRC' | 'USD';

export const CURRENCY_CODES: Currency[] = ['CRC', 'USD'];

export const CURRENCIES: Record<Currency, { code: Currency; symbol: string; name: string }> = {
  CRC: { code: 'CRC', symbol: '₡', name: 'Colón costarricense' },
  USD: { code: 'USD', symbol: '$', name: 'Dólar estadounidense' },
};

/** Default manual exchange rate: colones per 1 US dollar. */
export const DEFAULT_EXCHANGE_RATE = 510;

export function isCurrency(value: string): value is Currency {
  return value === 'CRC' || value === 'USD';
}

/**
 * Parse a user typed amount into integer minor units.
 * Accepts "50000", "50.000", "50.000,50", "50000.50", "1,250.75", "₡5000".
 * Returns null when the text is not a valid positive/non-negative amount.
 */
export function parseAmount(input: string): number | null {
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/\s/g, '').replace(/[₡$]/g, '');
  if (!s || s.startsWith('-') || s.startsWith('+')) return null;

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  if (hasDot && hasComma) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(/,/g, '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      s = parts[0] + '.' + parts[1];
    } else {
      // Multiple separators, or 3 digits after a single comma: thousands separator.
      s = parts.join('');
    }
  } else if (hasDot) {
    const parts = s.split('.');
    if (parts.length === 2) {
      // "50.000" (Costa Rican thousands) vs "50.00" (decimal).
      if (parts[1].length === 3 && parts[0].length > 0) {
        s = parts.join('');
      } else {
        s = parts[0] + '.' + parts[1];
      }
    } else {
      s = parts.join('');
    }
  }

  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const value = Number(s);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

/** Plain amount for editing in inputs: 5000000 -> "50000", 5050 -> "50.5". */
export function amountToInput(minor: number): string {
  const abs = Math.abs(Math.round(minor));
  const intPart = Math.floor(abs / 100);
  const frac = abs % 100;
  if (frac === 0) return String(intPart);
  return `${intPart}.${frac.toString().padStart(2, '0').replace(/0$/, '')}`;
}

/**
 * Format minor units for display.
 * CRC: ₡50.000,00 — USD: $1,250.00. Negative values get a leading minus.
 */
export function formatMoney(minor: number, currency: Currency, options: { decimals?: boolean; compact?: boolean } = {}): string {
  const decimals = options.decimals !== false;
  const currency$ = CURRENCIES[currency] ? currency : 'CRC';
  const rounded = Math.round(minor);
  const negative = rounded < 0;
  const abs = Math.abs(rounded);
  const intPart = Math.floor(abs / 100);
  const frac = abs % 100;
  const groupSep = currency$ === 'CRC' ? '.' : ',';
  const decSep = currency$ === 'CRC' ? ',' : '.';
  const intStr = intPart.toString().replace(/\B(?=(\d{3})+(?!\d))/g, groupSep);
  const fracStr = decimals ? decSep + frac.toString().padStart(2, '0') : '';
  return `${negative ? '-' : ''}${CURRENCIES[currency$].symbol}${intStr}${fracStr}`;
}

/** Format a signed amount with an explicit plus sign for positive values. */
export function formatSigned(minor: number, currency: Currency): string {
  const base = formatMoney(Math.abs(minor), currency);
  if (minor > 0) return `+${base}`;
  if (minor < 0) return `-${base}`;
  return base;
}

/**
 * Convert minor units between currencies using the manual rate (CRC per 1 USD).
 * Returns the same value when both currencies are equal.
 */
export function convertMinor(minor: number, from: Currency, to: Currency, rateCrcPerUsd: number): number {
  if (from === to) return minor;
  if (!Number.isFinite(rateCrcPerUsd) || rateCrcPerUsd <= 0) return minor;
  return from === 'USD' ? Math.round(minor * rateCrcPerUsd) : Math.round(minor / rateCrcPerUsd);
}

/** Format the exchange rate: ₡510,00 por $1 (CRC grouping rules). */
export function formatRate(rate: number): string {
  const [intPart, decPart = '00'] = rate.toFixed(2).split('.');
  const grouped = Number(intPart).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `₡${grouped},${decPart}`;
}

/** Format a percentage from a ratio (0.125 -> "+12,5 %" or "12,5 %"). */
export function formatPercent(ratio: number, options: { signed?: boolean } = {}): string {
  if (!Number.isFinite(ratio)) return '—';
  const pct = ratio * 100;
  const abs = Math.abs(pct);
  const digits = abs >= 100 ? 0 : 1;
  const text = abs.toFixed(digits).replace('.', ',') + ' %';
  if (pct < 0) return `-${text}`;
  if (options.signed && pct > 0) return `+${text}`;
  return text;
}
