import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { CreatePaymentDto } from './dto/payment.dto';
import { PaymentsService } from './payments.service';

/** The administrator confirms a payment after the cash is taken or the terminal approves the card. */
@Roles(['OWNER', 'ADMIN'])
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  pay(@CurrentUser() session: SessionPayload, @Body() dto: CreatePaymentDto) {
    return this.payments.pay(session, dto);
  }
}
