/**
 * Date helpers. Dates are stored as local ISO strings "YYYY-MM-DD" and
 * optional times as "HH:mm", so they never shift because of time zones.
 */

export interface DateRange {
  from: string;
  to: string;
}

export const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MONTHS_LONG = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
export const WEEKDAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function nowTime(): string {
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function nowTimestamp(): string {
  return new Date().toISOString();
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function formatDateShort(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** "31 dic 2026" */
export function formatDateLong(iso: string): string {
  if (!iso) return '';
  const d = parseISODate(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** "jueves, 31 de diciembre de 2026" */
export function formatDateFull(iso: string): string {
  if (!iso) return '';
  const d = parseISODate(iso);
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS_LONG[d.getMonth()]} de ${d.getFullYear()}`;
}

/** "31 de diciembre de 2026" */
export function formatDateReadable(iso: string): string {
  if (!iso) return '';
  const d = parseISODate(iso);
  return `${d.getDate()} de ${MONTHS_LONG[d.getMonth()]} de ${d.getFullYear()}`;
}

/** "diciembre 2026" */
export function formatMonthYear(year: number, month0: number): string {
  return `${MONTHS_LONG[month0]} ${year}`;
}

export function dateToISO(d: Date): string {
  return toISODate(d);
}

export function isoToDate(iso: string): Date {
  return parseISODate(iso);
}

export function hoursMinutesToDate(time: string, base?: Date): Date {
  const d = base ? new Date(base.getTime()) : new Date();
  const [h, m] = time.split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

export function monthRange(year: number, month0: number): DateRange {
  const from = toISODate(new Date(year, month0, 1));
  const to = toISODate(new Date(year, month0 + 1, 0));
  return { from, to };
}

export function yearRange(year: number): DateRange {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

/** Week starting on Monday. */
export function weekRange(iso: string): DateRange {
  const d = parseISODate(iso);
  const day = d.getDay(); // 0 = domingo
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return { from: toISODate(monday), to: toISODate(sunday) };
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0).getDate();
}

export function addMonths(year: number, month0: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month0 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function isInRange(iso: string, range: DateRange): boolean {
  return iso >= range.from && iso <= range.to;
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO).getTime();
  const b = parseISODate(toISO).getTime();
  return Math.round((b - a) / 86400000);
}

/** True when the due date is before today. */
export function isPastDue(dueDate: string | null | undefined, today: string): boolean {
  return !!dueDate && dueDate < today;
}

export function daysUntil(iso: string, today: string): number {
  return daysBetween(today, iso);
}

/** "Hoy", "Ayer" or a readable date. */
export function relativeDayLabel(iso: string, today: string): string {
  if (iso === today) return 'Hoy';
  if (iso === addDaysISO(today, -1)) return 'Ayer';
  const d = parseISODate(iso);
  const base = parseISODate(today);
  const diffYear = d.getFullYear() !== base.getFullYear();
  const weekday = WEEKDAYS_LONG[d.getDay()];
  const cap = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${cap} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${diffYear ? ' ' + d.getFullYear() : ''}`;
}

export function timeLabel(time?: string | null): string {
  return time ? time : '';
}
