import { Prisma } from '../generated/prisma/client';

/** The largest amount a DECIMAL(10, 2) column holds: prices, visit totals, payments. */
export const MAX_AMOUNT = 99_999_999.99;

/** FR-19: the sum of price × quantity over the visit's own price copies, in exact decimals. */
export const visitTotal = (
  lines: { price: Prisma.Decimal | string | number; quantity: number }[],
) =>
  lines.reduce(
    (sum, l) => sum.plus(new Prisma.Decimal(l.price).times(l.quantity)),
    new Prisma.Decimal(0),
  );
