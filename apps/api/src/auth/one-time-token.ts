import { BadRequestException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { Prisma, TokenPurpose } from '../generated/prisma/client';

/** Only the hash is stored, so a leaked database does not give working links. */
export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function newToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

/**
 * Marks an emailed link as used and returns its user. The conditional update makes the link
 * single-use even for two parallel requests. Links of removed staff no longer work.
 */
export async function consumeToken(
  tx: Prisma.TransactionClient,
  token: string,
  purpose: TokenPurpose,
) {
  const row = await tx.oneTimeToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  const used =
    row?.purpose === purpose &&
    !row.user.deletedAt &&
    (await tx.oneTimeToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    }));
  if (!row || !used || used.count !== 1) {
    throw new BadRequestException('The link is invalid or has expired');
  }
  return row.user;
}
