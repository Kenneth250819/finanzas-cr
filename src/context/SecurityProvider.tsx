import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { bytesToHex } from '@/utils/crypto';

const KEY_HASH = 'finanzascr.pinHash';
const KEY_SALT = 'finanzascr.pinSalt';
const KEY_BIOMETRIC = 'finanzascr.biometric';
const KEY_AUTOLOCK = 'finanzascr.autolock';
const DEFAULT_AUTOLOCK_MINUTES = 1;

export type SecurityStatus = 'loading' | 'unlocked' | 'locked';

interface SecurityContextValue {
  status: SecurityStatus;
  hasPin: boolean;
  biometricEnabled: boolean;
  autoLockMinutes: number;
  biometricAvailable: boolean;
  verifyPin: (pin: string) => Promise<boolean>;
  setPin: (pin: string) => Promise<void>;
  changePin: (currentPin: string, nextPin: string) => Promise<void>;
  disablePin: (currentPin: string) => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  setAutoLockMinutes: (minutes: number) => Promise<void>;
  unlockWithBiometric: () => Promise<boolean>;
  lock: () => void;
}

const SecurityContext = createContext<SecurityContextValue | null>(null);

const PIN_PATTERN = /^\d{4}$/;

async function hashPin(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

async function readBiometricAvailability(): Promise<boolean> {
  try {
    const hardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return hardware && enrolled;
  } catch {
    return false;
  }
}

export function SecurityProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SecurityStatus>('loading');
  const [hasPin, setHasPin] = useState(false);
  const [biometricEnabled, setBiometricState] = useState(false);
  const [autoLockMinutes, setAutoLockState] = useState(DEFAULT_AUTOLOCK_MINUTES);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  const statusRef = useRef<SecurityStatus>('loading');
  const hasPinRef = useRef(false);
  const autoLockRef = useRef(DEFAULT_AUTOLOCK_MINUTES);
  const backgroundAtRef = useRef<number | null>(null);
  const appStateRef = useRef<AppStateStatus>((AppState.currentState ?? 'active') as AppStateStatus);

  const updateStatus = useCallback((next: SecurityStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [hash, salt, bio, autoLock, available] = await Promise.all([
          SecureStore.getItemAsync(KEY_HASH),
          SecureStore.getItemAsync(KEY_SALT),
          SecureStore.getItemAsync(KEY_BIOMETRIC),
          SecureStore.getItemAsync(KEY_AUTOLOCK),
          readBiometricAvailability(),
        ]);
        if (!active) return;
        const pinSet = !!hash && !!salt;
        const minutes = Number(autoLock);
        const lockMinutes = Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_AUTOLOCK_MINUTES;
        hasPinRef.current = pinSet;
        autoLockRef.current = lockMinutes;
        setHasPin(pinSet);
        setBiometricState(bio === '1' && pinSet && available);
        setAutoLockState(lockMinutes);
        setBiometricAvailable(available);
        updateStatus(pinSet ? 'locked' : 'unlocked');
      } catch {
        if (active) updateStatus('unlocked');
      }
    })();
    return () => {
      active = false;
    };
  }, [updateStatus]);

  // Auto-lock after inactivity in background.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      const prev = appStateRef.current;
      appStateRef.current = next;
      if (next === 'background' || next === 'inactive') {
        if (prev === 'active' && backgroundAtRef.current == null) {
          backgroundAtRef.current = Date.now();
        }
        return;
      }
      if (next === 'active' && backgroundAtRef.current != null) {
        const elapsed = Date.now() - backgroundAtRef.current;
        backgroundAtRef.current = null;
        if (hasPinRef.current && statusRef.current === 'unlocked' && elapsed >= autoLockRef.current * 60000) {
          updateStatus('locked');
        }
      }
    });
    return () => subscription.remove();
  }, [updateStatus]);

  const verifyPin = useCallback(async (pin: string): Promise<boolean> => {
    if (!PIN_PATTERN.test(pin)) return false;
    const [hash, salt] = await Promise.all([SecureStore.getItemAsync(KEY_HASH), SecureStore.getItemAsync(KEY_SALT)]);
    if (!hash || !salt) return false;
    const candidate = await hashPin(pin, salt);
    return candidate === hash;
  }, []);

  const setPin = useCallback(async (pin: string): Promise<void> => {
    if (!PIN_PATTERN.test(pin)) throw new Error('El PIN debe tener exactamente 4 dígitos.');
    const salt = bytesToHex(Crypto.getRandomBytes(16));
    const hash = await hashPin(pin, salt);
    await SecureStore.setItemAsync(KEY_SALT, salt);
    await SecureStore.setItemAsync(KEY_HASH, hash);
    hasPinRef.current = true;
    setHasPin(true);
    updateStatus('unlocked');
  }, [updateStatus]);

  const changePin = useCallback(async (currentPin: string, nextPin: string): Promise<void> => {
    const ok = await verifyPin(currentPin);
    if (!ok) throw new Error('El PIN actual no es correcto.');
    await setPin(nextPin);
  }, [verifyPin, setPin]);

  const disablePin = useCallback(async (currentPin: string): Promise<void> => {
    const ok = await verifyPin(currentPin);
    if (!ok) throw new Error('El PIN actual no es correcto.');
    await Promise.all([
      SecureStore.deleteItemAsync(KEY_HASH),
      SecureStore.deleteItemAsync(KEY_SALT),
      SecureStore.deleteItemAsync(KEY_BIOMETRIC),
    ]);
    hasPinRef.current = false;
    setHasPin(false);
    setBiometricState(false);
    updateStatus('unlocked');
  }, [verifyPin, updateStatus]);

  const setBiometricEnabled = useCallback(async (enabled: boolean): Promise<void> => {
    if (enabled) {
      if (!hasPinRef.current) throw new Error('Primero crea un PIN de acceso.');
      const available = await readBiometricAvailability();
      setBiometricAvailable(available);
      if (!available) throw new Error('Este dispositivo no tiene biometría configurada.');
    }
    await SecureStore.setItemAsync(KEY_BIOMETRIC, enabled ? '1' : '0');
    setBiometricState(enabled);
  }, []);

  const setAutoLockMinutes = useCallback(async (minutes: number): Promise<void> => {
    if (!Number.isFinite(minutes) || minutes <= 0) throw new Error('Selecciona un tiempo válido.');
    await SecureStore.setItemAsync(KEY_AUTOLOCK, String(minutes));
    autoLockRef.current = minutes;
    setAutoLockState(minutes);
  }, []);

  const unlockWithBiometric = useCallback(async (): Promise<boolean> => {
    if (!hasPinRef.current || !biometricEnabled) return false;
    const available = await readBiometricAvailability();
    if (!available) return false;
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Desbloquea Finanzas CR',
        cancelLabel: 'Usar PIN',
        disableDeviceFallback: true,
      });
      if (result.success) {
        updateStatus('unlocked');
        return true;
      }
    } catch {
      // Authentication cancelled or failed: stay locked and let the user type the PIN.
    }
    return false;
  }, [biometricEnabled, updateStatus]);

  const lock = useCallback(() => {
    if (hasPinRef.current) updateStatus('locked');
  }, [updateStatus]);

  const value = useMemo<SecurityContextValue>(
    () => ({
      status,
      hasPin,
      biometricEnabled,
      autoLockMinutes,
      biometricAvailable,
      verifyPin,
      setPin,
      changePin,
      disablePin,
      setBiometricEnabled,
      setAutoLockMinutes,
      unlockWithBiometric,
      lock,
    }),
    [
      status, hasPin, biometricEnabled, autoLockMinutes, biometricAvailable,
      verifyPin, setPin, changePin, disablePin, setBiometricEnabled, setAutoLockMinutes, unlockWithBiometric, lock,
    ],
  );

  return <SecurityContext.Provider value={value}>{children}</SecurityContext.Provider>;
}

export function useSecurity(): SecurityContextValue {
  const ctx = useContext(SecurityContext);
  if (!ctx) throw new Error('useSecurity debe usarse dentro de SecurityProvider');
  return ctx;
}
