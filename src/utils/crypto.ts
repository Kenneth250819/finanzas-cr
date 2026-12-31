/**
 * Password based encryption for local backups (AES-256-CBC + PBKDF2-SHA256).
 * Runs fully offline with crypto-js. Values are pure functions so they can
 * be unit tested outside React Native.
 */

import CryptoJS from 'crypto-js';

export interface EncryptedEnvelope {
  format: 'finanzas-cr-backup';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

export const BACKUP_FORMAT = 'finanzas-cr-backup';
export const PBKDF2_ITERATIONS = 10000;

function deriveKey(password: string, saltHex: string, iterations: number): CryptoJS.lib.WordArray {
  return CryptoJS.PBKDF2(password, CryptoJS.enc.Hex.parse(saltHex), {
    keySize: 256 / 32,
    iterations,
    hasher: CryptoJS.algo.SHA256,
  });
}

function isHex(value: string, bytes: number): boolean {
  return typeof value === 'string' && value.length === bytes * 2 && /^[0-9a-fA-F]+$/.test(value);
}

export function encryptWithPassword(
  plainText: string,
  password: string,
  saltHex: string,
  ivHex: string,
  iterations: number = PBKDF2_ITERATIONS,
): EncryptedEnvelope {
  if (!password) throw new Error('La contraseña no puede estar vacía.');
  if (!isHex(saltHex, 16)) throw new Error('Salt inválido.');
  if (!isHex(ivHex, 16)) throw new Error('IV inválido.');
  const key = deriveKey(password, saltHex, iterations);
  const encrypted = CryptoJS.AES.encrypt(plainText, key, {
    iv: CryptoJS.enc.Hex.parse(ivHex),
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return {
    format: BACKUP_FORMAT,
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: saltHex,
    iv: ivHex,
    ciphertext: encrypted.ciphertext.toString(CryptoJS.enc.Base64),
  };
}

export function decryptWithPassword(envelope: EncryptedEnvelope, password: string): string {
  if (!envelope || envelope.format !== BACKUP_FORMAT || typeof envelope.ciphertext !== 'string') {
    throw new Error('El archivo no es una copia de seguridad válida de Finanzas CR.');
  }
  if (!isHex(envelope.salt, 16) || !isHex(envelope.iv, 16)) {
    throw new Error('El archivo de copia de seguridad está dañado.');
  }
  const iterations = Number.isFinite(envelope.iterations) && envelope.iterations > 0 ? envelope.iterations : PBKDF2_ITERATIONS;
  let text = '';
  try {
    const key = deriveKey(password, envelope.salt, iterations);
    const decrypted = CryptoJS.AES.decrypt(
      { ciphertext: CryptoJS.enc.Base64.parse(envelope.ciphertext) } as CryptoJS.lib.CipherParams,
      key,
      {
        iv: CryptoJS.enc.Hex.parse(envelope.iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
      },
    );
    text = decrypted.toString(CryptoJS.enc.Utf8);
  } catch {
    text = '';
  }
  if (!text) throw new Error('Contraseña incorrecta o archivo dañado.');
  return text;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
