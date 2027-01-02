import { Type } from 'class-transformer';
import {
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

export const OPERATOR_ORDER_STATUSES = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
  'cancelada',
] as const;
export type OperatorOrderStatus = (typeof OPERATOR_ORDER_STATUSES)[number];

export class OperatorSupplyDto {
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
}

export class OperatorOrderItemDto {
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

export class OperatorHistoryEventDto {
  @IsIn(OPERATOR_ORDER_STATUSES)
  status!: OperatorOrderStatus;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  por!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  em!: string;
}

export class SeedOperatorOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  codigo!: string;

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

  @IsIn(OPERATOR_ORDER_STATUSES)
  status!: OperatorOrderStatus;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  criadaEm!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  atualizadaEm!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OperatorOrderItemDto)
  itens!: OperatorOrderItemDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OperatorHistoryEventDto)
  historico!: OperatorHistoryEventDto[];
}

export class QueryOperatorOrdersDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  location?: string;

  @IsOptional()
  @IsIn(OPERATOR_ORDER_STATUSES)
  status?: OperatorOrderStatus;
}

export class QueryOperatorHomeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  location!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  operatorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  network?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;
}

export interface OperatorOrderRecord {
  id: string;
  codigo: string;
  local: string;
  endereco?: string;
  solicitante: string;
  status: OperatorOrderStatus;
  criadaEm: string;
  atualizadaEm: string;
  itens: OperatorOrderItemDto[];
  historico: OperatorHistoryEventDto[];
}

export interface OperatorUpdateFeedItem {
  id: string;
  orderId: string;
  codigo: string;
  status: OperatorOrderStatus;
  actor: string;
  at: string;
}

export interface OperatorHomeSnapshot {
  location: string;
  network: string;
  address?: string;
  operatorName?: string;
  activeOrder?: OperatorOrderRecord;
  openOrders: OperatorOrderRecord[];
  lastDelivery?: OperatorOrderRecord;
  quickSupplies: OperatorSupplyDto[];
  updates: OperatorUpdateFeedItem[];
}
