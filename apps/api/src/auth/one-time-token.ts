import { createHash, randomBytes } from 'node:crypto';

/** Only the hash is stored, so a leaked database does not give working links. */
export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function newToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}
