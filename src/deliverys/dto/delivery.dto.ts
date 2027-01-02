import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export const DELIVERY_STATUSES = [
  'pending',
  'in_transit',
  'delivered',
  'cancelled',
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export class CreateDeliveryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  orderId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  orderNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  locationId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  destination!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  locationAddress?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  preparedBy!: string;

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
  notes?: string;
}

export class ConfirmDeliveryReceiptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  confirmedBy!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  receivedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class QueryDeliveriesDto {
  @IsOptional()
  @IsIn(DELIVERY_STATUSES)
  status?: DeliveryStatus;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  orderId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;
}

export interface DeliveryReceiptRecord {
  confirmedBy: string;
  receivedAt: string;
  timingDeltaMinutes: number | null;
  timingLabel: 'on_time' | 'early' | 'late' | 'unknown';
  durationMinutes: number;
  notes?: string;
}

export interface DeliveryRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  locationId?: string;
  destination: string;
  locationAddress?: string;
  preparedBy: string;
  courierName: string;
  dispatchedAt: string;
  estimatedArrivalAt: string;
  status: DeliveryStatus;
  notes?: string;
  receipt?: DeliveryReceiptRecord;
  createdAt: string;
  updatedAt: string;
}
