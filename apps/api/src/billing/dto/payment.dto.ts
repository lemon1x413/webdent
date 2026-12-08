import { IsIn, IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';

export class CreatePaymentDto {
  @IsUUID()
  visitId: string;

  @IsIn(['CASH', 'CARD'])
  method: 'CASH' | 'CARD';
}

/** Kyiv calendar days, both included; without them, the last 30 days. */
export class PaymentHistoryQuery {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  to?: string;
}
