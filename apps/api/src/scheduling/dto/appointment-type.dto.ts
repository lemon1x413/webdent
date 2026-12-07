import { PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Matches,
} from 'class-validator';

export class CreateAppointmentTypeDto {
  @IsString()
  @Matches(/\S/, { message: 'name must not be blank' })
  @MaxLength(100)
  name: string;

  /** On the 15-minute slot grid (checked in the service), at most 8 hours. */
  @IsInt()
  @Min(15)
  @Max(480)
  durationMinutes: number;
}

/** A type is hidden instead of deleted, so past appointments keep it. */
export class UpdateAppointmentTypeDto extends PartialType(CreateAppointmentTypeDto) {
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}
