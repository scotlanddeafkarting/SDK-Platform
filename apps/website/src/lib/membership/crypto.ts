import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Encryption for confidential membership data (medical answers, SDK bank details).
 * AES-256-GCM with a key from MEMBERSHIP_ENCRYPTION_KEY (32 random bytes, base64).
 * Someone with database access alone cannot read the data.
 */
export interface Sealed {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

function key(): Buffer {
  const raw = process.env.MEMBERSHIP_ENCRYPTION_KEY?.trim();
  if (!raw) throw new Error('MEMBERSHIP_ENCRYPTION_KEY is not set in .env, so confidential data cannot be saved.');
  const k = Buffer.from(raw, 'base64');
  if (k.length !== 32) throw new Error('MEMBERSHIP_ENCRYPTION_KEY must be 32 bytes in base64 (44 characters).');
  return k;
}

export function seal(value: unknown): Sealed {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return { v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}

export function open<T>(s: Sealed): T {
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(s.iv, 'base64'));
  d.setAuthTag(Buffer.from(s.tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(s.data, 'base64')), d.final()]).toString('utf8')) as T;
}

export const encryptionReady = (): boolean => {
  try {
    key();
    return true;
  } catch {
    return false;
  }
};
