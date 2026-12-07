import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';

/** Turns a duplicate email (unique constraint) into 409 instead of 500. */
export async function uniqueEmail<T>(query: PromiseLike<T>): Promise<T> {
  try {
    return await query;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ConflictException('Email is already registered');
    }
    throw e;
  }
}
