import { IsString, MaxLength } from 'class-validator';

/** Both are asked again so a stolen session or a misclick cannot delete the clinic. */
export class DeleteClinicDto {
  @IsString()
  @MaxLength(128)
  password: string;

  @IsString()
  @MaxLength(200)
  clinicName: string;
}
