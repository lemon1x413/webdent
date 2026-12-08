import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { CreateServiceDto, SearchServicesQuery, UpdateServiceDto } from './dto/price-list.dto';
import { PriceListService } from './price-list.service';

/** UC-11: the owner keeps the price list; every role reads it. */
@Roles(['OWNER'])
@Controller('price-list')
export class PriceListController {
  constructor(private readonly priceList: PriceListService) {}

  @Roles(['OWNER', 'ADMIN', 'DOCTOR'])
  @Get()
  list(@CurrentUser() session: SessionPayload, @Query() query: SearchServicesQuery) {
    return this.priceList.list(session.clinicId, query);
  }

  @Post()
  create(@CurrentUser() session: SessionPayload, @Body() dto: CreateServiceDto) {
    return this.priceList.create(session.clinicId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() session: SessionPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.priceList.update(session.clinicId, id, dto);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() session: SessionPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.priceList.remove(session.clinicId, id);
  }
}
