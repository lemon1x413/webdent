import type { CookieOptions, Response } from 'express';
import type { Role } from '../generated/prisma/client';

export const SESSION_COOKIE = 'session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

/** JWT payload: user id, clinic, role and the user's tokenVersion at sign-in. */
export interface SessionPayload {
  sub: string;
  clinicId: string;
  role: Role;
  tv: number;
}

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
};

export function setSession(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    ...sessionCookieOptions,
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
}
