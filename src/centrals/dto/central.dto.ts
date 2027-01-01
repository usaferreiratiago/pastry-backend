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

export const CENTRAL_ORDER_STATUSES = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
  'cancelada',
] as const;
export type CentralOrderStatus = (typeof CENTRAL_ORDER_STATUSES)[number];

export class ClaimCentralOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  actor!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  idempotencyKey!: string;
}

export class DispatchCentralOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  actor!: string;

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
  note?: string;
}

export class QueryCentralQueueDto {
  @IsOptional()
  @IsIn(['active', 'history', 'all'])
  scope?: 'active' | 'history' | 'all';

  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;
}

export interface CentralHistoryEvent {
  status: CentralOrderStatus;
  actor: string;
  at: string;
  note?: string;
}

export interface CentralOrderRecord {
  id: string;
  orderNumber: string;
  version: number;
  locationId: string;
  locationName: string;
  locationAddress?: string;
  requester: string;
  assignee?: string;
  courierName?: string;
  estimatedArrivalAt?: string;
  priority: 'normal' | 'urgente';
  note?: string;
  status: CentralOrderStatus;
  history: CentralHistoryEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface CentralQueueSummary {
  openOrdersCount: number;
  historyOrdersCount: number;
  activeDispatchesCount: number;
}
