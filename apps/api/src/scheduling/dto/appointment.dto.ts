import { IsIn, IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';

export class ScheduleQuery {
  /** A Kyiv calendar day; for the week view, any day of that week. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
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
