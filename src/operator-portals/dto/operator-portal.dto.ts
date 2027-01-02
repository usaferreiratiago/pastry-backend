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

export const OPERATOR_PORTAL_STATUSES = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
  'cancelada',
] as const;
export type OperatorPortalOrderStatus =
  (typeof OPERATOR_PORTAL_STATUSES)[number];

export class PortalSupplyDto {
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

export class PortalOrderItemDto {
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

export class PortalHistoryEventDto {
  @IsIn(OPERATOR_PORTAL_STATUSES)
  status!: OperatorPortalOrderStatus;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  por!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  em!: string;
}

export class UpsertPortalOrderDto {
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

  @IsIn(OPERATOR_PORTAL_STATUSES)
  status!: OperatorPortalOrderStatus;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  criadaEm!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  atualizadaEm!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => PortalOrderItemDto)
  itens!: PortalOrderItemDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PortalHistoryEventDto)
  historico!: PortalHistoryEventDto[];
}

export class QueryPortalHomeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  local!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  network?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  operatorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  locale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timeZone?: string;
}

export class QueryPortalOrdersDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  local?: string;

  @IsOptional()
  @IsIn(OPERATOR_PORTAL_STATUSES)
  status?: OperatorPortalOrderStatus;
}

export class ComputeDurationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  startIso!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  endIso!: string;
}

export interface PortalOrderCardSummary {
  id: string;
  codigo: string;
  shortCode: string;
  status: OperatorPortalOrderStatus;
  itemCount: number;
  primaryItemLabel: string;
  extraItemsCount: number;
  updatedAt: string;
}

export interface PortalUpdateEntry {
  id: string;
  orderId: string;
  codigo: string;
  status: OperatorPortalOrderStatus;
  actor: string;
  at: string;
  shortDateLabel: string;
}

export interface PortalOrderRecord extends UpsertPortalOrderDto {
  shortLocation: string;
  elapsedSinceCreated: string;
}

export interface PortalHomeResponse {
  network: string;
  local: string;
  shortLocation: string;
  address?: string;
  operatorName?: string;
  initials: string;
  activeOrder?: PortalOrderCardSummary;
  openOrders: PortalOrderRecord[];
  lastDelivery?: PortalOrderRecord;
  quickSupplies: PortalSupplyDto[];
  updates: PortalUpdateEntry[];
}
