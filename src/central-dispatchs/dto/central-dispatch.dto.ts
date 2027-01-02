import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const DISPATCH_ORDER_STATUSES = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
  'cancelada',
] as const;
export type DispatchOrderStatus = (typeof DISPATCH_ORDER_STATUSES)[number];

export const DISPATCH_PRIORITIES = ['normal', 'urgente'] as const;
export type DispatchPriority = (typeof DISPATCH_PRIORITIES)[number];

export class QueryDispatchQueueDto {
  @IsOptional()
  @IsIn(['', ...DISPATCH_ORDER_STATUSES])
  stage?: '' | DispatchOrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  location?: string;

  @IsOptional()
  @IsIn(['', ...DISPATCH_PRIORITIES])
  priority?: '' | DispatchPriority;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @IsOptional()
  @IsIn(['active', 'history'])
  view?: 'active' | 'history';
}

export class ClaimDispatchOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  por!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  idempotencyKey!: string;
}

export class DispatchOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  por!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  idempotencyKey!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  courierName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  estimatedArrivalAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacao?: string;
}

export interface DispatchHistoryEvent {
  status: DispatchOrderStatus;
  por: string;
  em: string;
  observacao?: string;
}

export interface DispatchOrderItem {
  insumoId: string;
  nome: string;
  quantidade: number;
  unidadeMedida: string;
}

export interface DispatchOrderRecord {
  id: string;
  codigo: string;
  version: number;
  local: string;
  locationAddress?: string;
  solicitante: string;
  responsavel?: string;
  courierName?: string;
  estimatedArrivalAt?: string;
  prioridade: DispatchPriority;
  observacao?: string;
  status: DispatchOrderStatus;
  itens: DispatchOrderItem[];
  historico: DispatchHistoryEvent[];
  criadaEm: string;
  atualizadaEm: string;
}

export interface DispatchMetrics {
  openRequests: number;
  awaitingReply: number;
  beingPrepared: number;
  onTheWay: number;
  deliveredHistory: number;
}

export interface DispatchReceiptDetails {
  orderId: string;
  codigo: string;
  confirmedBy: string;
  receivedAt: string;
  timingStatus: 'on_time' | 'early' | 'late' | 'unknown';
  timingDeltaMinutes: number | null;
  totalMinutes: number;
}
