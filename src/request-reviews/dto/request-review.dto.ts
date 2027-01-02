import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const REQUEST_PRIORITIES = ['normal', 'urgente'] as const;
export type RequestPriority = (typeof REQUEST_PRIORITIES)[number];

export class CatalogSupplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  nome!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  unidadeMedida!: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;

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
}

export class RequestedSupplyItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  insumoId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  quantidade!: number;
}

export class PreviewRequestReviewDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  local!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  endereco?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  solicitante!: string;

  @IsOptional()
  @IsIn(REQUEST_PRIORITIES)
  prioridade?: RequestPriority;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacao?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => RequestedSupplyItemDto)
  itens!: RequestedSupplyItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CatalogSupplyDto)
  catalog?: CatalogSupplyDto[];
}

export class SubmitRequestReviewDto extends PreviewRequestReviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  idempotencyKey?: string;
}

export interface ReviewedSupplyItem {
  insumoId: string;
  quantidade: number;
  available: boolean;
  name?: string;
  unit?: string;
}

export interface RequestReviewPreview {
  local: string;
  endereco?: string;
  solicitante: string;
  prioridade: RequestPriority;
  stockLabel: 'out_of_stock' | 'running_low';
  observacao?: string;
  items: ReviewedSupplyItem[];
  canSend: boolean;
}

export interface SubmittedRequestReviewRecord extends RequestReviewPreview {
  id: string;
  code: string;
  status: 'solicitada';
  createdAt: string;
}
