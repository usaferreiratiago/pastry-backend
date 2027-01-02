import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CancelTrackingOrderDto,
  ConfirmTrackingReceiptDto,
  TrackingHistoryEventDto,
  TrackingOrderRecord,
  TrackingReceiptSummary,
  TrackingStage,
  TrackingTimelineStep,
  UpsertTrackingOrderDto,
} from './dto/tracking.dto';

const FLOW_STAGES: Exclude<TrackingStage, 'cancelada'>[] = [
  'solicitada',
  'assumida',
  'despachada',
  'recebida',
];

function stripCartPrefix(local: string): string {
  return local.replace(/^(Carrinho|Cart|Carrito)\s+/i, '').trim();
}

function formatDuration(
  startIso: string,
  endIso: string,
): {
  seconds: number;
  minutes: number;
  label: string;
} {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { seconds: 0, minutes: 0, label: '< 1 min' };
  }

  const seconds = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const totalMinutes = Math.floor(seconds / 60);
  if (totalMinutes < 1) {
    return { seconds, minutes: 0, label: '< 1 min' };
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const label =
    hours > 0
      ? minutes > 0
        ? `${hours} h ${minutes} min`
        : `${hours} h`
      : `${totalMinutes} min`;

  return { seconds, minutes: totalMinutes, label };
}

@Injectable()
export class TrackingService {
  private readonly orders = new Map<string, TrackingOrderRecord>();
  private readonly idempotencyStore = new Map<string, TrackingOrderRecord>();

  constructor() {
    this.seedFixtures();
  }

  private buildTimeline(
    record: Omit<TrackingOrderRecord, 'timeline'>,
  ): TrackingTimelineStep[] {
    const claimEvent = record.historico.find((e) => e.status === 'assumida');
    const assignee = record.responsavel ?? claimEvent?.por;
    const courier = record.courierName;
    const eta = record.estimatedArrivalAt;

    const notes: Record<Exclude<TrackingStage, 'cancelada'>, string> = {
      solicitada: record.solicitante,
      assumida: assignee
        ? `${assignee} claimed the request.`
        : 'Waiting for the central team.',
      despachada: courier
        ? `${courier} is on the way.`
        : 'Waiting for dispatch.',
      recebida: eta ? `Estimated arrival at ${eta}.` : 'Confirm at the cart.',
    };

    return FLOW_STAGES.map((stage) => {
      const event = record.historico.find((e) => e.status === stage);
      const current = record.status === stage;
      const completed = Boolean(event) && !current;

      return {
        stage,
        completed,
        current,
        ...(event ? { at: event.em, actor: event.por } : {}),
        note: notes[stage],
      };
    });
  }

  private attachComputed(
    base: Omit<TrackingOrderRecord, 'timeline'>,
  ): TrackingOrderRecord {
    return {
      ...base,
      timeline: this.buildTimeline(base),
    };
  }

  private seedFixtures(): void {
    const base = Date.parse('2027-01-01T12:00:00.000Z');
    const samples: UpsertTrackingOrderDto[] = [
      {
        id: 'rep-exemplo-1840',
        codigo: 'REP-1840',
        tenantId: 'tenant-1',
        local: 'Cart 01 · Consolacao',
        solicitante: 'Lucas Alves',
        status: 'solicitada',
        version: 1,
        criadaEm: new Date(base - 20 * 60_000).toISOString(),
        atualizadaEm: new Date(base - 20 * 60_000).toISOString(),
        itens: [
          {
            insumoId: 'sup-dough',
            nome: 'Pastel dough',
            quantidade: 3,
            unidadeMedida: 'bag',
          },
        ],
        historico: [
          {
            status: 'solicitada',
            por: 'Lucas Alves',
            em: new Date(base - 20 * 60_000).toISOString(),
          },
        ],
      },
      {
        id: 'rep-exemplo-1841',
        codigo: 'REP-1841',
        tenantId: 'tenant-1',
        local: 'Cart 01 · Consolacao',
        solicitante: 'Lucas Alves',
        responsavel: 'Ana Silva',
        status: 'assumida',
        version: 2,
        criadaEm: new Date(base - 30 * 60_000).toISOString(),
        atualizadaEm: new Date(base - 15 * 60_000).toISOString(),
        itens: [
          {
            insumoId: 'sup-ice',
            nome: 'Ice',
            quantidade: 2,
            unidadeMedida: 'bag',
          },
        ],
        historico: [
          {
            status: 'solicitada',
            por: 'Lucas Alves',
            em: new Date(base - 30 * 60_000).toISOString(),
          },
          {
            status: 'assumida',
            por: 'Ana Silva',
            em: new Date(base - 15 * 60_000).toISOString(),
          },
        ],
      },
      {
        id: 'rep-exemplo-1842',
        codigo: 'REP-1842',
        tenantId: 'tenant-1',
        local: 'Cart 01 · Consolacao',
        solicitante: 'Lucas Alves',
        responsavel: 'Ana Silva',
        courierName: 'Bruno',
        estimatedArrivalAt: new Date(base + 10 * 60_000).toISOString(),
        status: 'despachada',
        version: 3,
        criadaEm: new Date(base - 40 * 60_000).toISOString(),
        atualizadaEm: new Date(base - 14 * 60_000).toISOString(),
        itens: [
          {
            insumoId: 'sup-oil',
            nome: 'Frying oil',
            quantidade: 4,
            unidadeMedida: 'jug',
          },
        ],
        historico: [
          {
            status: 'solicitada',
            por: 'Lucas Alves',
            em: new Date(base - 40 * 60_000).toISOString(),
          },
          {
            status: 'assumida',
            por: 'Ana Silva',
            em: new Date(base - 25 * 60_000).toISOString(),
          },
          {
            status: 'despachada',
            por: 'Ana Silva',
            em: new Date(base - 14 * 60_000).toISOString(),
          },
        ],
      },
    ];

    for (const sample of samples) {
      this.upsertOrder(sample);
    }
  }

  upsertOrder(dto: UpsertTrackingOrderDto): TrackingOrderRecord {
    const id = dto.id.trim();
    const updatedAt = dto.atualizadaEm ?? new Date().toISOString();
    const receivedEvent = dto.historico.find((e) => e.status === 'recebida');

    const receipt: TrackingReceiptSummary | undefined =
      dto.status === 'recebida'
        ? (() => {
            const receivedAt = receivedEvent?.em ?? updatedAt;
            const elapsed = formatDuration(dto.criadaEm, receivedAt);
            return {
              receivedBy: receivedEvent?.por ?? dto.solicitante.trim(),
              receivedAt,
              elapsedSeconds: elapsed.seconds,
              elapsedMinutes: elapsed.minutes,
              durationLabel: elapsed.label,
            };
          })()
        : undefined;

    const base: Omit<TrackingOrderRecord, 'timeline'> = {
      id,
      codigo: dto.codigo.trim(),
      ...(dto.tenantId?.trim() ? { tenantId: dto.tenantId.trim() } : {}),
      local: dto.local.trim(),
      shortLocation: stripCartPrefix(dto.local),
      solicitante: dto.solicitante.trim(),
      ...(dto.responsavel?.trim()
        ? { responsavel: dto.responsavel.trim() }
        : {}),
      ...(dto.courierName?.trim()
        ? { courierName: dto.courierName.trim() }
        : {}),
      ...(dto.estimatedArrivalAt?.trim()
        ? { estimatedArrivalAt: dto.estimatedArrivalAt.trim() }
        : {}),
      status: dto.status,
      version: dto.version ?? Math.max(1, dto.historico.length),
      criadaEm: dto.criadaEm,
      atualizadaEm: updatedAt,
      itens: dto.itens,
      historico: dto.historico,
      ...(receipt ? { receipt } : {}),
    };

    const record = this.attachComputed(base);
    this.orders.set(id, record);
    return record;
  }

  getOrder(
    orderId: string,
    scope?: { tenantId?: string; local?: string },
  ): TrackingOrderRecord {
    const record = this.orders.get(orderId.trim());
    if (!record) {
      throw new NotFoundException(`Tracking order '${orderId}' was not found`);
    }

    if (
      scope?.tenantId?.trim() &&
      record.tenantId &&
      record.tenantId !== scope.tenantId.trim()
    ) {
      throw new ForbiddenException(
        `Order '${orderId}' does not belong to tenant '${scope.tenantId}'`,
      );
    }

    if (
      scope?.local?.trim() &&
      record.local.toLowerCase() !== scope.local.trim().toLowerCase()
    ) {
      throw new ForbiddenException(
        `Order '${orderId}' is not available for location '${scope.local}'`,
      );
    }

    return record;
  }

  confirmReceipt(
    orderId: string,
    dto: ConfirmTrackingReceiptDto,
  ): { order: TrackingOrderRecord; replayed: boolean } {
    const id = orderId.trim();
    const idempKey = `receive:${id}:${dto.version}:${dto.idempotencyKey.trim()}`;
    const cached = this.idempotencyStore.get(idempKey);
    if (cached) {
      return { order: cached, replayed: true };
    }

    const existing = this.getOrder(id, { tenantId: dto.tenantId });
    if (existing.version !== dto.version) {
      throw new ConflictException(
        `Version conflict on order '${id}': expected ${existing.version}, received ${dto.version}`,
      );
    }

    if (existing.status === 'recebida') {
      this.idempotencyStore.set(idempKey, existing);
      return { order: existing, replayed: true };
    }

    if (existing.status !== 'despachada') {
      throw new BadRequestException(
        `Order '${id}' must be 'despachada' before confirming receipt`,
      );
    }

    const now = new Date().toISOString();
    const actor = dto.por.trim();
    const elapsed = formatDuration(existing.criadaEm, now);
    const nextHistory: TrackingHistoryEventDto[] = [
      ...existing.historico,
      { status: 'recebida', por: actor, em: now },
    ];

    const updated = this.attachComputed({
      ...existing,
      status: 'recebida',
      version: existing.version + 1,
      atualizadaEm: now,
      historico: nextHistory,
      receipt: {
        receivedBy: actor,
        receivedAt: now,
        elapsedSeconds: elapsed.seconds,
        elapsedMinutes: elapsed.minutes,
        durationLabel: elapsed.label,
        ...(dto.note?.trim() ? { note: dto.note.trim() } : {}),
      },
    });

    this.orders.set(id, updated);
    this.idempotencyStore.set(idempKey, updated);
    return { order: updated, replayed: false };
  }

  cancelOrder(
    orderId: string,
    dto: CancelTrackingOrderDto,
  ): { order: TrackingOrderRecord; replayed: boolean } {
    const id = orderId.trim();
    const idempKey = `cancel:${id}:${dto.version}:${dto.idempotencyKey.trim()}`;
    const cached = this.idempotencyStore.get(idempKey);
    if (cached) {
      return { order: cached, replayed: true };
    }

    const existing = this.getOrder(id, { tenantId: dto.tenantId });
    if (existing.version !== dto.version) {
      throw new ConflictException(
        `Version conflict on order '${id}': expected ${existing.version}, received ${dto.version}`,
      );
    }

    if (existing.status === 'cancelada') {
      this.idempotencyStore.set(idempKey, existing);
      return { order: existing, replayed: true };
    }

    if (existing.status !== 'solicitada') {
      throw new ConflictException(
        `Only orders in 'solicitada' status can be cancelled (current: '${existing.status}')`,
      );
    }

    const now = new Date().toISOString();
    const actor = dto.por.trim();
    const nextHistory: TrackingHistoryEventDto[] = [
      ...existing.historico,
      { status: 'cancelada', por: actor, em: now },
    ];

    const updated = this.attachComputed({
      ...existing,
      status: 'cancelada',
      version: existing.version + 1,
      atualizadaEm: now,
      historico: nextHistory,
    });

    this.orders.set(id, updated);
    this.idempotencyStore.set(idempKey, updated);
    return { order: updated, replayed: false };
  }
}
