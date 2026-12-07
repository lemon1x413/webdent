import {
  IsDateString,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { PHONE_PATTERN } from '../../common/phone';

export class CreatePatientDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fullName: string;

  @Matches(PHONE_PATTERN)
  phone: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  /** YYYY-MM-DD */
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  birthDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

/** Every field is optional; null clears email, birth date or notes entered by mistake. */
export class UpdatePatientDto extends PartialType(CreatePatientDto) {}

export class SearchPatientsQuery {
  /** Part of the full name or of the phone number. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}
