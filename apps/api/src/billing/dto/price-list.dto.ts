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

export class CreateServiceDto {
  @IsString()
  @Matches(/\S/, { message: 'name must not be blank' })
  @MaxLength(200)
  name: string;

  /** Hryvnias with kopecks; the column is DECIMAL(10, 2). */
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99_999_999.99)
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
