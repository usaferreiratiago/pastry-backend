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

export const TRACKING_ORDER_STATUSES = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
  'cancelada',
] as const;
export type TrackingOrderStatus = (typeof TRACKING_ORDER_STATUSES)[number];

export class ConfirmTrackingReceiptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  orderId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  actor!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  idempotencyKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CancelTrackingOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  orderId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  actor!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  idempotencyKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class SimulateTrackingUpdateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  orderId!: string;

  @IsIn(TRACKING_ORDER_STATUSES)
  nextStatus!: TrackingOrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  actor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  courierName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  estimatedArrivalAt?: string;
}

export interface TrackingOrderFixture {
  id: string;
  code: string;
  version: number;
  status: TrackingOrderStatus;
  location: string;
  requester: string;
  assignee?: string;
  courierName?: string;
  createdAt: string;
  updatedAt: string;
  estimatedArrivalAt?: string;
  durationLabel?: string;
  receipt?: {
    confirmedBy: string;
    receivedAt: string;
    durationLabel: string;
  };
}

export interface TrackingScenarioResult {
  name: string;
  passed: boolean;
  details: string;
}

export interface TrackingSuiteReport {
  suite: string;
  demoMode: boolean;
  total: number;
  passed: number;
  failed: number;
  results: TrackingScenarioResult[];
  executedAt: string;
}
