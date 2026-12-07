import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, Matches, Max, Min, ValidateNested } from 'class-validator';
import { TIME_PATTERN } from '../../common/clinic-time';

export class WorkingDayDto {
  /** 1 = Monday ... 7 = Sunday. */
  @IsInt()
  @Min(1)
  @Max(7)
  weekday: number;

  /** "09:00", on the 15-minute grid of the booking slots. */
  @Matches(TIME_PATTERN)
  start: string;

  @Matches(TIME_PATTERN)
  end: string;
}

/** The whole week at once; days that are missing are days off. */
export class SetScheduleDto {
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => WorkingDayDto)
  days: WorkingDayDto[];
}
