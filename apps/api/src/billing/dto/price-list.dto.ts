import { PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
} from 'class-validator';
import { MAX_AMOUNT } from '../visit-total';

export class CreateServiceDto {
  @IsString()
  @Matches(/\S/, { message: 'name must not be blank' })
  @MaxLength(200)
  name: string;

  /** Hryvnias with kopecks. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_AMOUNT)
  price: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;
}

export class UpdateServiceDto extends PartialType(CreateServiceDto) {
  /** Brings a hidden service back to the price list. */
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}

export class SearchServicesQuery {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}
