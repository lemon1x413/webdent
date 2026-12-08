import { Prisma } from '../generated/prisma/client';

/** FR-19: the sum of price × quantity over the visit's own price copies, in exact decimals. */
export const visitTotal = (
  lines: { price: Prisma.Decimal | string | number; quantity: number }[],
) =>
  lines.reduce(
    (sum, l) => sum.plus(new Prisma.Decimal(l.price).times(l.quantity)),
    new Prisma.Decimal(0),
  );
