import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateSupplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  packaging!: string;

  @IsString()
  @MaxLength(80)
  content!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  minQuantity!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  maxQuantity!: number;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  icon?: string;
}

export class UpdateSupplyDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  packaging?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  content?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  minQuantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  maxQuantity?: number;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  icon?: string;
}

export class QuerySuppliesDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;
}

export interface SupplyRecord {
  id: string;
  name: string;
  packaging: string;
  content: string;
  minQuantity: number;
  maxQuantity: number;
  active: boolean;
  icon: string;
  createdAt: string;
  updatedAt: string;
}
