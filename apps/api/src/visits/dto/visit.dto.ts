import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class StartVisitDto {
  @IsUUID()
  appointmentId: string;
}

export class ProvidedServiceDto {
  @IsUUID()
  serviceId: string;

  @IsInt()
  @Min(1)
  @Max(32)
  quantity: number;
}

/** The whole visit at once: each save replaces the chart, the diagnosis and the services. */
export class SaveVisitDto {
  @IsObject()
  toothChart: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  diagnosis?: string | null;

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProvidedServiceDto)
  services: ProvidedServiceDto[];
}
