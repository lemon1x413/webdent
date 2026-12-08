import { IsIn, IsUUID } from 'class-validator';

export class CreatePaymentDto {
  @IsUUID()
  visitId: string;

  @IsIn(['CASH', 'CARD'])
  method: 'CASH' | 'CARD';
}
