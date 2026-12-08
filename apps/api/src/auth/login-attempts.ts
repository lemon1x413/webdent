import { ThrottlerException } from '@nestjs/throttler';

export const LOGIN_FAILURES_LIMIT = 5;
const WINDOW_MS = 15 * 60_000;

/**
 * Password guessing on one account: 5 failed logins per 15 minutes from one IP. Unlike the
 * throttler, a successful login wipes the count, so staff who sign in and out often are never
 * locked out. Keyed by IP too, so nobody can lock a doctor out by failing logins on purpose.
 * shortcut: counters live in process memory like the throttler's; move to Redis when scaling out.
 */
export class LoginAttempts {
  private readonly failures = new Map<string, { count: number; until: number }>();
  private sweptAt = 0;

  /**
   * Counts the attempt before the password is checked, so parallel requests cannot all slip
   * past the limit while Argon2 is busy; succeed() takes it back.
   */
  begin(key: string, now = Date.now()) {
    const entry = this.failures.get(key);
    if (!entry || entry.until <= now) {
      this.sweep(now);
      this.failures.set(key, { count: 1, until: now + WINDOW_MS });
      return;
    }
    if (entry.count >= LOGIN_FAILURES_LIMIT) throw new ThrottlerException();
    entry.count++;
  }

  succeed(key: string) {
    this.failures.delete(key);
  }

  /** Drops expired entries at most once a minute, so the map does not grow forever. */
  private sweep(now: number) {
    if (now - this.sweptAt < 60_000) return;
    this.sweptAt = now;
    for (const [key, entry] of this.failures) if (entry.until <= now) this.failures.delete(key);
  }
}
