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
  ValidateNested,
} from 'class-validator';

export const QUANTITY_MAX = 999;

export class QuantityControlConfigDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  supplyId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(QUANTITY_MAX)
  minimum?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(QUANTITY_MAX)
  maximum?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  itemNumber?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  value?: string;
}

export class AdjustQuantityControlDto extends QuantityControlConfigDto {
  @Type(() => Number)
  @IsInt()
  @Min(-QUANTITY_MAX)
  @Max(QUANTITY_MAX)
  step!: number;
}

export class BulkQuantityControlDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => QuantityControlConfigDto)
  items!: QuantityControlConfigDto[];
}

export interface QuantityControlState {
  supplyId?: string;
  itemNumber: number;
  minimum: number;
  maximum: number;
  rawValue: string;
  numericValue: number;
  adjustedValue: number;
  valueAsString: string;
  showAllowedRange: boolean;
  quickOptions: number[];
  canDecrement: boolean;
  canIncrement: boolean;
  isValid: boolean;
}
