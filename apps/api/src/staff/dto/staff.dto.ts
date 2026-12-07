import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PHONE_PATTERN } from '../../common/phone';

export class CreateStaffDto {
  @IsIn(['ADMIN', 'DOCTOR'])
  role: 'ADMIN' | 'DOCTOR';

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fullName: string;

  @IsOptional()
  @Matches(PHONE_PATTERN)
  phone?: string;

  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}

/** Role is fixed after creation: an administrator cannot turn a doctor into an administrator. */
export class UpdateStaffDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fullName?: string;

  @IsOptional()
  @Matches(PHONE_PATTERN)
  phone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

export class ListStaffQuery {
  @IsOptional()
  @IsIn(['OWNER', 'ADMIN', 'DOCTOR'])
  role?: 'OWNER' | 'ADMIN' | 'DOCTOR';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}
