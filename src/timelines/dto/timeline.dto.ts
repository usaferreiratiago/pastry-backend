import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export const TIMELINE_STAGES = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
  'cancelada',
] as const;
export type TimelineStage = (typeof TIMELINE_STAGES)[number];

export class RecordTimelineEventDto {
  @IsIn(TIMELINE_STAGES)
  stage!: TimelineStage;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  actor!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class SyncTimelineContextDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  requester?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  assignee?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  courierName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  estimatedArrivalAt?: string;

  @IsOptional()
  @IsIn(TIMELINE_STAGES)
  currentStatus?: TimelineStage;
}

export interface TimelineEventRecord {
  id: string;
  stage: TimelineStage;
  actor: string;
  at: string;
  note?: string;
}

export interface TimelineStepView {
  stage: TimelineStage;
  label: string;
  note: string;
  completed: boolean;
  current: boolean;
  at?: string;
  actor?: string;
}

export interface OrderTimelineRecord {
  orderId: string;
  currentStatus: TimelineStage;
  requester: string;
  assignee?: string;
  courierName?: string;
  estimatedArrivalAt?: string;
  events: TimelineEventRecord[];
  steps: TimelineStepView[];
  updatedAt: string;
}
