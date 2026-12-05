import crypto from 'node:crypto';

/**
 * Hash a password using Node's built-in scrypt with a per-user random salt.
 * Format: scrypt$<saltHex>$<derivedKeyHex>
 */
export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Returns a UTC Date corresponding to (daysAgo) at (hourIst:minuteIst) in Asia/Kolkata (UTC+05:30).
 * Ensures deterministic relative dates for "today", "yesterday", and "last 7 days" in IST.
 */
export function istDaysAgo(daysAgo: number, hourIst = 11, minuteIst = 0): Date {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowUtcMs = Date.now();
  const nowIst = new Date(nowUtcMs + IST_OFFSET_MS);

  const targetIstYear = nowIst.getUTCFullYear();
  const targetIstMonth = nowIst.getUTCMonth();
  const targetIstDate = nowIst.getUTCDate() - daysAgo;

  const targetIstMidnightUtcMs = Date.UTC(
    targetIstYear,
    targetIstMonth,
    targetIstDate,
    hourIst,
    minuteIst,
    0,
    0,
  );

  return new Date(targetIstMidnightUtcMs - IST_OFFSET_MS);
}
