/**
 * Default catalogs seeded on first launch and shared lists used by forms.
 */

export interface SeedCategory {
  name: string;
  icon: string;
  color: string;
}

export const DEFAULT_EXPENSE_CATEGORIES: SeedCategory[] = [
  { name: 'Alimentación', icon: 'restaurant', color: '#F97316' },
  { name: 'Transporte', icon: 'bus', color: '#3B82F6' },
  { name: 'Gasolina', icon: 'speedometer', color: '#EF4444' },
  { name: 'Servicios públicos', icon: 'flash', color: '#F59E0B' },
  { name: 'Internet', icon: 'wifi', color: '#06B6D4' },
  { name: 'Salud', icon: 'medkit', color: '#EC4899' },
  { name: 'Entretenimiento', icon: 'film', color: '#8B5CF6' },
  { name: 'Videojuegos', icon: 'game-controller', color: '#6366F1' },
  { name: 'Tecnología', icon: 'laptop', color: '#14B8A6' },
  { name: 'Ropa', icon: 'shirt', color: '#A855F7' },
  { name: 'Educación', icon: 'school', color: '#22C55E' },
  { name: 'Mantenimiento del vehículo', icon: 'construct', color: '#64748B' },
  { name: 'Suscripciones', icon: 'tv', color: '#E11D48' },
  { name: 'Otros', icon: 'apps', color: '#94A3B8' },
];

export const DEFAULT_INCOME_CATEGORIES: SeedCategory[] = [
  { name: 'Salario', icon: 'briefcase', color: '#22C55E' },
  { name: 'Bonificaciones', icon: 'gift', color: '#10B981' },
  { name: 'Trabajos adicionales', icon: 'hammer', color: '#0EA5E9' },
  { name: 'Ventas', icon: 'cart', color: '#F59E0B' },
  { name: 'Reembolsos', icon: 'arrow-undo', color: '#3B82F6' },
  { name: 'Otros ingresos', icon: 'cash', color: '#64748B' },
];

export const PAYMENT_METHODS = [
  'Efectivo',
  'Tarjeta débito',
  'Tarjeta crédito',
  'SINPE Móvil',
  'Transferencia',
  'Otro',
];

export const CATEGORY_ICONS = [
  'restaurant', 'bus', 'car', 'speedometer', 'flash', 'wifi', 'water', 'medkit',
  'film', 'game-controller', 'laptop', 'shirt', 'school', 'construct', 'tv', 'apps',
  'briefcase', 'gift', 'hammer', 'cart', 'arrow-undo', 'cash', 'wallet', 'book',
  'airplane', 'fitness', 'paw', 'musical-notes', 'cafe', 'heart', 'home', 'receipt',
];

export const CATEGORY_COLORS = [
  '#3B82F6', '#22C55E', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6',
  '#F97316', '#6366F1', '#06B6D4', '#84CC16', '#E11D48', '#A855F7', '#64748B',
];

export const ACCOUNT_COLORS = [
  '#22C55E', '#3B82F6', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316', '#64748B',
];

export const ACCOUNT_ICONS = ['wallet', 'cash', 'business', 'card', 'library', 'home', 'save', 'briefcase'];

/** Auto-lock choices in minutes. */
export const AUTO_LOCK_OPTIONS = [
  { value: 1, label: '1 minuto' },
  { value: 5, label: '5 minutos' },
  { value: 15, label: '15 minutos' },
  { value: 30, label: '30 minutos' },
];
