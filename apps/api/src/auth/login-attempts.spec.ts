import { ThrottlerException } from '@nestjs/throttler';
import { LOGIN_FAILURES_LIMIT, LoginAttempts } from './login-attempts';

describe('LoginAttempts', () => {
  const t0 = Date.UTC(2026, 11, 9);

  it('refuses after the limit, until the 15-minute window passes', () => {
    const attempts = new LoginAttempts();
    for (let i = 0; i < LOGIN_FAILURES_LIMIT; i++) attempts.begin('ip:a', t0);
    expect(() => attempts.begin('ip:a', t0)).toThrow(ThrottlerException);
    expect(() => attempts.begin('ip:b', t0)).not.toThrow();
    expect(() => attempts.begin('ip:a', t0 + 15 * 60_000)).not.toThrow();
  });

  it('forgets the failures of a key after a success', () => {
    const attempts = new LoginAttempts();
    for (let i = 0; i < LOGIN_FAILURES_LIMIT; i++) attempts.begin('ip:a', t0);
    attempts.succeed('ip:a');
    expect(() => attempts.begin('ip:a', t0)).not.toThrow();
  });
});
