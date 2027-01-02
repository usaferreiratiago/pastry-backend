import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ReceiptItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  insumoId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  nome!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  quantidade!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  unidadeMedida!: string;
}

export class CreateReceiptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  orderId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  orderCode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  locationId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  location!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  receivedBy!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  createdAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  receivedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ReceiptItemDto)
  items!: ReceiptItemDto[];
}

export class QueryReceiptsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  orderId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  locationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;
}

export interface ReceiptRecord {
  id: string;
  orderId: string;
  orderCode: string;
  locationId?: string;
  location: string;
  receivedBy: string;
  createdAt: string;
  receivedAt: string;
  durationSeconds: number;
  durationMinutes: number;
  notes?: string;
  items: ReceiptItemDto[];
  createdRecordAt: string;
}
