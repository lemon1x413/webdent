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
import { CreateStaffDto, ListStaffQuery, UpdateStaffDto } from './dto/staff.dto';
import { StaffService } from './staff.service';

@Roles(['OWNER', 'ADMIN'])
@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(@CurrentUser() session: SessionPayload, @Query() query: ListStaffQuery) {
    return this.staff.list(session, query);
  }

  @Post()
  create(@CurrentUser() session: SessionPayload, @Body() dto: CreateStaffDto) {
    return this.staff.create(session, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() session: SessionPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.staff.update(session, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() session: SessionPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.staff.remove(session, id);
  }
}
