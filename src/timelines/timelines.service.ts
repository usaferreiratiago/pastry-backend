import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  OrderTimelineRecord,
  RecordTimelineEventDto,
  SyncTimelineContextDto,
  TimelineEventRecord,
  TimelineStage,
  TimelineStepView,
} from './dto/timeline.dto';

const FLOW_STAGES: Exclude<TimelineStage, 'cancelada'>[] = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
];

const DEFAULT_STAGE_LABELS: Record<TimelineStage, string> = {
  solicitada: 'Requested',
  assumida: 'Claimed',
  despachada: 'Dispatched',
  recebida: 'Received',
  cancelada: 'Cancelled',
};

@Injectable()
export class TimelinesService {
  private readonly timelines = new Map<string, OrderTimelineRecord>();

  private buildSteps(
    record: Omit<OrderTimelineRecord, 'steps'>,
  ): TimelineStepView[] {
    const claimEvent = record.events.find((e) => e.stage === 'assumida');
    const assignee = record.assignee ?? claimEvent?.actor;
    const courier = record.courierName;
    const eta = record.estimatedArrivalAt;

    const stageNotes: Record<Exclude<TimelineStage, 'cancelada'>, string> = {
      solicitada: record.requester || 'Requested by cart operator.',
      assumida: assignee
        ? `${assignee} claimed the request.`
        : 'Waiting for the central team.',
      despachada: courier
        ? `${courier} is on the way.`
        : 'Waiting for dispatch.',
      recebida: eta ? `Estimated arrival at ${eta}.` : 'Confirm at the cart.',
    };

    return FLOW_STAGES.map((stage) => {
      const event = record.events.find((e) => e.stage === stage);
      const current = record.currentStatus === stage;
      const completed = Boolean(event) && !current;

      return {
        stage,
        label: DEFAULT_STAGE_LABELS[stage],
        note: event?.note || stageNotes[stage],
        completed,
        current,
        ...(event ? { at: event.at, actor: event.actor } : {}),
      };
    });
  }

  getByOrderId(orderId: string): OrderTimelineRecord {
    const key = orderId.trim();
    const existing = this.timelines.get(key);
    if (!existing) {
      throw new NotFoundException(`Timeline for order '${key}' was not found`);
    }
    return existing;
  }

  syncContext(
    orderId: string,
    dto: SyncTimelineContextDto,
  ): OrderTimelineRecord {
    const key = orderId.trim();
    const now = new Date().toISOString();
    const existing = this.timelines.get(key);

    const base: Omit<OrderTimelineRecord, 'steps'> = {
      orderId: key,
      currentStatus:
        dto.currentStatus ?? existing?.currentStatus ?? 'solicitada',
      requester: dto.requester?.trim() || existing?.requester || 'Operator',
      ...(dto.assignee?.trim() || existing?.assignee
        ? { assignee: dto.assignee?.trim() || existing?.assignee }
        : {}),
      ...(dto.courierName?.trim() || existing?.courierName
        ? { courierName: dto.courierName?.trim() || existing?.courierName }
        : {}),
      ...(dto.estimatedArrivalAt?.trim() || existing?.estimatedArrivalAt
        ? {
            estimatedArrivalAt:
              dto.estimatedArrivalAt?.trim() || existing?.estimatedArrivalAt,
          }
        : {}),
      events: existing?.events ?? [],
      updatedAt: now,
    };

    const full: OrderTimelineRecord = {
      ...base,
      steps: this.buildSteps(base),
    };
    this.timelines.set(key, full);
    return full;
  }

  recordEvent(
    orderId: string,
    dto: RecordTimelineEventDto,
  ): OrderTimelineRecord {
    const key = orderId.trim();
    const now = new Date().toISOString();
    const eventAt = dto.at?.trim() ? new Date(dto.at).toISOString() : now;
    const existing = this.timelines.get(key);

    const newEvent: TimelineEventRecord = {
      id: `tme-${randomUUID()}`,
      stage: dto.stage,
      actor: dto.actor.trim(),
      at: eventAt,
      ...(dto.note?.trim() ? { note: dto.note.trim() } : {}),
    };

    const events = [...(existing?.events ?? []), newEvent];
    const base: Omit<OrderTimelineRecord, 'steps'> = {
      orderId: key,
      currentStatus: dto.stage,
      requester: existing?.requester || dto.actor.trim(),
      ...(existing?.assignee ? { assignee: existing.assignee } : {}),
      ...(dto.stage === 'assumida' ? { assignee: dto.actor.trim() } : {}),
      ...(existing?.courierName ? { courierName: existing.courierName } : {}),
      ...(existing?.estimatedArrivalAt
        ? { estimatedArrivalAt: existing.estimatedArrivalAt }
        : {}),
      events,
      updatedAt: now,
    };

    const full: OrderTimelineRecord = {
      ...base,
      steps: this.buildSteps(base),
    };
    this.timelines.set(key, full);
    return full;
  }
}
