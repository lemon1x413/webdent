import { Module } from '@nestjs/common';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';
import { PriceListController } from './price-list.controller';
import { PriceListService } from './price-list.service';

@Module({
  controllers: [PriceListController, InvoicesController],
  providers: [PriceListService, InvoicesService],
})
export class BillingModule {}
