import { addDays, utcToZonedParts, zonedTimeToUtc } from '@pme/contracts';

/** Today's date (YYYY-MM-DD) in a time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return utcToZonedParts(now, timeZone).date;
}

export interface SeedClock {
  today: string;
  /** The local date `offsetDays` from today. */
  date(offsetDays: number): string;
  /** The instant of a local time (HH:mm) `offsetDays` from today. */
  at(offsetDays: number, time: string): Date;
}

/**
 * Seeded dates are relative to the day the seed runs, so the countdown, overdue tasks and the
 * 14-day registration chart look the same whenever it runs.
 */
export function createSeedClock(today: string, timeZone: string): SeedClock {
  return {
    today,
    date: (offsetDays) => addDays(today, offsetDays),
    at: (offsetDays, time) => zonedTimeToUtc(addDays(today, offsetDays), time, timeZone),
  };
}
