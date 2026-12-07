import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { TIME_PATTERN } from '../../common/clinic-time';

/** A Kyiv calendar day, YYYY-MM-DD. */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class ScheduleQuery {
  /** For the week view, any day of that week. */
  @Matches(DATE_PATTERN)
  @IsISO8601({ strict: true })
  date: string;

  @IsOptional()
  @IsIn(['day', 'week'])
  view?: 'day' | 'week';

  /** Ignored for doctors: they always see their own schedule (FR-9). */
  @IsOptional()
  @IsUUID()
  doctorId?: string;
}

export class SlotsQuery {
  @IsUUID()
  doctorId: string;

  @IsUUID()
  typeId: string;

  @Matches(DATE_PATTERN)
  @IsISO8601({ strict: true })
  date: string;
}

export class CreateAppointmentDto extends SlotsQuery {
  @IsUUID()
  patientId: string;

  /** Kyiv wall-clock start, "HH:MM", one of the free slots. */
  @Matches(TIME_PATTERN)
  start: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class CreateBreakDto {
  @IsUUID()
  doctorId: string;

  @Matches(DATE_PATTERN)
  @IsISO8601({ strict: true })
  date: string;

  @Matches(TIME_PATTERN)
  start: string;

  @Matches(TIME_PATTERN)
  end: string;

  /** For example "Обід". */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/** Date and start are both required: the client always shows the new slot it picked. */
export class RescheduleAppointmentDto {
  @Matches(DATE_PATTERN)
  @IsISO8601({ strict: true })
  date: string;

  @Matches(TIME_PATTERN)
  start: string;

  /** Another doctor of the clinic; the same one when left out. */
  @IsOptional()
  @IsUUID()
  doctorId?: string;
}

export class CancelAppointmentDto {
  /** Required for a visit, optional for a break (checked in the service). */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
