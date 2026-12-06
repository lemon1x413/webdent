import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  clinicName: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fullName: string;

  @IsEmail()
  @MaxLength(254)
  email: string;

  // Upper bound keeps Argon2 hashing time predictable.
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
