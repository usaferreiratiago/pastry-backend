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

export const MAX_ORDER_QUANTITY = 999;

export class EvaluateQuantityDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  supplyId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ORDER_QUANTITY)
  minimum?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ORDER_QUANTITY)
  maximum?: number;

  @Type(() => Number)
  @IsInt()
  value!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-MAX_ORDER_QUANTITY)
  @Max(MAX_ORDER_QUANTITY)
  step?: number;
}

export class ValidateQuantityBatchItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  supplyId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ORDER_QUANTITY)
  minimum?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ORDER_QUANTITY)
  maximum?: number;

  @Type(() => Number)
  @IsInt()
  quantity!: number;
}

export class ValidateQuantityBatchDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ValidateQuantityBatchItemDto)
  items!: ValidateQuantityBatchItemDto[];
}

export interface QuantityEvaluationResult {
  supplyId?: string;
  minimum: number;
  maximum: number;
  requestedValue: number;
  adjustedValue: number;
  quickOptions: number[];
  canDecrement: boolean;
  canIncrement: boolean;
  valid: boolean;
  error?: string;
}

export interface QuantityBatchValidationResult {
  valid: boolean;
  items: Array<QuantityEvaluationResult & { supplyId: string }>;
}
