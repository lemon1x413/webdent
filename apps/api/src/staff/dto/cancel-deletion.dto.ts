import { IsString, MaxLength } from 'class-validator';

export class CancelDeletionDto {
  @IsString()
  @MaxLength(100)
  token: string;
}
