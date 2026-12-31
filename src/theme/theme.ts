/**
 * Design tokens for Finanzas CR.
 * Dark mode is the default theme. Light mode keeps the same semantic colors
 * with a soft, high-contrast palette.
 */

export type ThemeMode = 'dark' | 'light';

export interface Palette {
  mode: ThemeMode;
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  income: string;
  expense: string;
  info: string;
  warning: string;
  purple: string;
  primary: string;
  primarySoft: string;
  incomeSoft: string;
  expenseSoft: string;
  warningSoft: string;
  infoSoft: string;
  tabBar: string;
  overlay: string;
  inputBg: string;
  danger: string;
}

export const palettes: Record<ThemeMode, Palette> = {
  dark: {
    mode: 'dark',
    bg: '#0F172A',
    card: '#1E293B',
    cardAlt: '#243247',
    border: '#334155',
    text: '#F8FAFC',
    textMuted: '#94A3B8',
    textFaint: '#64748B',
    income: '#22C55E',
    expense: '#EF4444',
    info: '#3B82F6',
    warning: '#F59E0B',
    purple: '#A78BFA',
    primary: '#3B82F6',
    primarySoft: 'rgba(59,130,246,0.16)',
    incomeSoft: 'rgba(34,197,94,0.16)',
    expenseSoft: 'rgba(239,68,68,0.16)',
    warningSoft: 'rgba(245,158,11,0.16)',
    infoSoft: 'rgba(59,130,246,0.16)',
    tabBar: '#111C33',
    overlay: 'rgba(2,6,23,0.72)',
    inputBg: '#0F1A2E',
    danger: '#EF4444',
  },
  light: {
    mode: 'light',
    bg: '#F1F5F9',
    card: '#FFFFFF',
    cardAlt: '#F8FAFC',
    border: '#E2E8F0',
    text: '#0F172A',
    textMuted: '#64748B',
    textFaint: '#94A3B8',
    income: '#16A34A',
    expense: '#DC2626',
    info: '#2563EB',
    warning: '#D97706',
    purple: '#7C3AED',
    primary: '#2563EB',
    primarySoft: 'rgba(37,99,235,0.10)',
    incomeSoft: 'rgba(22,163,74,0.12)',
    expenseSoft: 'rgba(220,38,38,0.10)',
    warningSoft: 'rgba(217,119,6,0.12)',
    infoSoft: 'rgba(37,99,235,0.10)',
    tabBar: '#FFFFFF',
    overlay: 'rgba(15,23,42,0.45)',
    inputBg: '#F8FAFC',
    danger: '#DC2626',
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 999,
} as const;

export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 26,
  display: 32,
} as const;

/** Soft elevation used on cards. Keeps shadows subtle on both themes. */
export function cardShadow(mode: ThemeMode) {
  return mode === 'dark'
    ? { shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 }
    : { shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 };
}
