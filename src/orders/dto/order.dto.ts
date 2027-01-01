import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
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

export const ORDER_STATUSES = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
  'cancelada',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_PRIORITIES = ['normal', 'urgente'] as const;
export type OrderPriority = (typeof ORDER_PRIORITIES)[number];

export class OrderItemDto {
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

export class CreateOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  locationId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  local!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  locationAddress?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  solicitante!: string;

  @IsOptional()
  @IsIn(ORDER_PRIORITIES)
  prioridade?: OrderPriority;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacao?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  itens!: OrderItemDto[];
}

export class ClaimOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  responsavel!: string;
}

export class DispatchOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  responsavel!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  courierName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  estimatedArrivalAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacao?: string;
}

export class UpdateOrderStatusDto {
  @IsIn(ORDER_STATUSES)
  status!: OrderStatus;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  actor!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacao?: string;
}

export class QueryOrdersDto {
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  locationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;
}

export interface OrderHistoryEvent {
  status: OrderStatus;
  por: string;
  em: string;
  observacao?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  locationId?: string;
  local: string;
  locationAddress?: string;
  solicitante: string;
  responsavel?: string;
  courierName?: string;
  prioridade: OrderPriority;
  observacao?: string;
  status: OrderStatus;
  estimatedArrivalAt?: string;
  itens: OrderItemDto[];
  historico: OrderHistoryEvent[];
  criadaEm: string;
  atualizadaEm: string;
}
