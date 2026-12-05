export type RelativeDateRange = 'TODAY' | 'YESTERDAY' | 'LAST_7_DAYS';

export interface UtcDateInterval {
  start: Date;
  end: Date;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes a half-open UTC interval [start, end) derived from Asia/Kolkata (UTC+05:30)
 * calendar dates.
 */
export function resolveIstDateInterval(
  range: RelativeDateRange,
  referenceNow: Date = new Date(),
): UtcDateInterval {
  const istNow = new Date(referenceNow.getTime() + IST_OFFSET_MS);
  const year = istNow.getUTCFullYear();
  const month = istNow.getUTCMonth();
  const day = istNow.getUTCDate();

  const todayStartUtcMs = Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
  const tomorrowStartUtcMs = todayStartUtcMs + ONE_DAY_MS;

  if (range === 'TODAY') {
    return {
      start: new Date(todayStartUtcMs),
      end: new Date(tomorrowStartUtcMs),
    };
  }

  if (range === 'YESTERDAY') {
    return {
      start: new Date(todayStartUtcMs - ONE_DAY_MS),
      end: new Date(todayStartUtcMs),
    };
  }

  // LAST_7_DAYS: inclusive of today and the 6 preceding IST calendar days
  return {
    start: new Date(todayStartUtcMs - 6 * ONE_DAY_MS),
    end: new Date(tomorrowStartUtcMs),
  };
}
