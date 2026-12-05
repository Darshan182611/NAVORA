import crypto from 'node:crypto';

/**
 * Verifies a plaintext password against a stored scrypt hash
 * in the format: scrypt$<saltHex>$<derivedKeyHex>.
 * Enforces even-length hex for salt and exact 128 hex chars (64 bytes) for derived key.
 */
export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }

  const [, saltHex, keyHex] = parts;
  if (
    !saltHex ||
    !keyHex ||
    saltHex.length % 2 !== 0 ||
    !/^[0-9a-f]+$/i.test(saltHex) ||
    !/^[0-9a-f]{128}$/i.test(keyHex)
  ) {
    return false;
  }

  try {
    const expectedBuffer = Buffer.from(keyHex, 'hex');
    const derivedBuffer = crypto.scryptSync(password, saltHex, 64);

    if (expectedBuffer.length !== 64 || expectedBuffer.length !== derivedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuffer, derivedBuffer);
  } catch {
    return false;
  }
}
