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

export const TRACKING_STAGES = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
  'cancelada',
] as const;
export type TrackingStage = (typeof TRACKING_STAGES)[number];

export class TrackingItemDto {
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

export class TrackingHistoryEventDto {
  @IsIn(TRACKING_STAGES)
  status!: TrackingStage;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  por!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  em!: string;
}

export class UpsertTrackingOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  codigo!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenantId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  local!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  solicitante!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  responsavel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  courierName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  estimatedArrivalAt?: string;

  @IsIn(TRACKING_STAGES)
  status!: TrackingStage;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  criadaEm!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  atualizadaEm?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => TrackingItemDto)
  itens!: TrackingItemDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TrackingHistoryEventDto)
  historico!: TrackingHistoryEventDto[];
}

export class ConfirmTrackingReceiptDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  por!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  idempotencyKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenantId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  userId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CancelTrackingOrderDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  por!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  idempotencyKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenantId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  userId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export interface TrackingReceiptSummary {
  receivedBy: string;
  receivedAt: string;
  elapsedSeconds: number;
  elapsedMinutes: number;
  durationLabel: string;
  note?: string;
}

export interface TrackingTimelineStep {
  stage: Exclude<TrackingStage, 'cancelada'>;
  completed: boolean;
  current: boolean;
  at?: string;
  actor?: string;
  note: string;
}

export interface TrackingOrderRecord {
  id: string;
  codigo: string;
  tenantId?: string;
  local: string;
  shortLocation: string;
  solicitante: string;
  responsavel?: string;
  courierName?: string;
  estimatedArrivalAt?: string;
  status: TrackingStage;
  version: number;
  criadaEm: string;
  atualizadaEm: string;
  itens: TrackingItemDto[];
  historico: TrackingHistoryEventDto[];
  receipt?: TrackingReceiptSummary;
  timeline: TrackingTimelineStep[];
}
