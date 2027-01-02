import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ClaimDispatchOrderDto,
  DispatchMetrics,
  DispatchOrderRecord,
  DispatchOrderDto,
  DispatchReceiptDetails,
  QueryDispatchQueueDto,
} from './dto/central-dispatch.dto';

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function compactAlnum(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

@Injectable()
export class CentralDispatchService {
  private readonly orders = new Map<string, DispatchOrderRecord>();
  private readonly idempotencyStore = new Map<string, DispatchOrderRecord>();

  constructor() {
    this.seedOrders();
  }

  private seedOrders(): void {
    const base = '2027-01-01T12:00:00.000Z';
    const items: DispatchOrderRecord[] = [
      {
        id: 'rep-exemplo-1838',
        codigo: 'REP-1838',
        version: 4,
        local: 'Cart 01 · Consolacao',
        locationAddress: 'Rua da Consolacao, 1200',
        solicitante: 'Lucas Alves',
        responsavel: 'Ana Silva',
        courierName: 'Bruno',
        prioridade: 'normal',
        status: 'recebida',
        itens: [
          {
            insumoId: 'sup-dough',
            nome: 'Pastel dough',
            quantidade: 5,
            unidadeMedida: 'bag',
          },
        ],
        historico: [
          { status: 'solicitada', por: 'Lucas Alves', em: base },
          { status: 'assumida', por: 'Ana Silva', em: base },
          { status: 'despachada', por: 'Ana Silva', em: base },
          { status: 'recebida', por: 'Lucas Alves', em: base },
        ],
        criadaEm: base,
        atualizadaEm: base,
      },
      {
        id: 'rep-exemplo-1840',
        codigo: 'REP-1840',
        version: 1,
        local: 'Cart 01 · Consolacao',
        locationAddress: 'Rua da Consolacao, 1200',
        solicitante: 'Lucas Alves',
        prioridade: 'urgente',
        observacao: 'Low stock before peak shift',
        status: 'solicitada',
        itens: [
          {
            insumoId: 'sup-ice',
            nome: 'Ice',
            quantidade: 4,
            unidadeMedida: 'bag',
          },
        ],
        historico: [{ status: 'solicitada', por: 'Lucas Alves', em: base }],
        criadaEm: base,
        atualizadaEm: base,
      },
      {
        id: 'rep-exemplo-1841',
        codigo: 'REP-1841',
        version: 2,
        local: 'Cart 02 · Paulista',
        locationAddress: 'Av. Paulista, 1578',
        solicitante: 'Mariana Souza',
        responsavel: 'Central Dispatcher',
        prioridade: 'normal',
        status: 'assumida',
        itens: [
          {
            insumoId: 'sup-oil',
            nome: 'Frying oil',
            quantidade: 3,
            unidadeMedida: 'jug',
          },
        ],
        historico: [
          { status: 'solicitada', por: 'Mariana Souza', em: base },
          { status: 'assumida', por: 'Central Dispatcher', em: base },
        ],
        criadaEm: base,
        atualizadaEm: base,
      },
      {
        id: 'rep-exemplo-1842',
        codigo: 'REP-1842',
        version: 2,
        local: 'Cart 03 · Faria Lima',
        locationAddress: 'Av. Brigadeiro Faria Lima, 3000',
        solicitante: 'Renata Lima',
        responsavel: 'Central Dispatcher',
        prioridade: 'normal',
        status: 'assumida',
        itens: [
          {
            insumoId: 'sup-coconut',
            nome: 'Coconut water',
            quantidade: 6,
            unidadeMedida: 'box',
          },
        ],
        historico: [
          { status: 'solicitada', por: 'Renata Lima', em: base },
          { status: 'assumida', por: 'Central Dispatcher', em: base },
        ],
        criadaEm: base,
        atualizadaEm: base,
      },
    ];

    for (const order of items) {
      this.orders.set(order.id, order);
    }
  }

  private matchesSearch(order: DispatchOrderRecord, search?: string): boolean {
    const raw = search?.trim() ?? '';
    if (!raw) return true;

    const receivedBy =
      order.historico.find((e) => e.status === 'recebida')?.por ?? '';
    const itemsSummary = order.itens.map((i) => i.nome).join(' ');
    const fields = [
      order.id,
      order.codigo,
      order.solicitante,
      order.responsavel ?? '',
      order.courierName ?? '',
      receivedBy,
      order.local,
      order.locationAddress ?? '',
      itemsSummary,
    ];

    const compactQuery = compactAlnum(raw);
    if (
      compactQuery &&
      fields.some((f) => compactAlnum(f).includes(compactQuery))
    ) {
      return true;
    }

    const tokens = normalizeText(raw).split(' ').filter(Boolean);
    const haystack = fields.map(normalizeText).join(' ');
    return tokens.every((token) => haystack.includes(token));
  }

  private sortQueue(list: DispatchOrderRecord[]): DispatchOrderRecord[] {
    const priorityRank = (p: DispatchOrderRecord['prioridade']) =>
      p === 'urgente' ? 0 : 1;
    const statusRank = (s: DispatchOrderRecord['status']) => {
      if (s === 'solicitada') return 0;
      if (s === 'assumida') return 1;
      if (s === 'despachada') return 2;
      return 3;
    };

    return [...list].sort((a, b) => {
      const pDiff = priorityRank(a.prioridade) - priorityRank(b.prioridade);
      if (pDiff !== 0) return pDiff;
      const sDiff = statusRank(a.status) - statusRank(b.status);
      if (sDiff !== 0) return sDiff;
      return Date.parse(b.criadaEm) - Date.parse(a.criadaEm);
    });
  }

  getQueue(query: QueryDispatchQueueDto): {
    orders: DispatchOrderRecord[];
    metrics: DispatchMetrics;
    locations: string[];
  } {
    const all = Array.from(this.orders.values());
    const activeOrders = all.filter(
      (o) => o.status !== 'recebida' && o.status !== 'cancelada',
    );
    const deliveredOrders = all.filter((o) => o.status === 'recebida');

    const metrics: DispatchMetrics = {
      openRequests: activeOrders.length,
      awaitingReply: activeOrders.filter((o) => o.status === 'solicitada')
        .length,
      beingPrepared: activeOrders.filter((o) => o.status === 'assumida').length,
      onTheWay: activeOrders.filter((o) => o.status === 'despachada').length,
      deliveredHistory: deliveredOrders.length,
    };

    const baseList = query.view === 'history' ? deliveredOrders : activeOrders;
    const filtered = baseList.filter((order) => {
      if (query.location?.trim() && order.local !== query.location.trim()) {
        return false;
      }
      if (query.stage && order.status !== query.stage) {
        return false;
      }
      if (query.priority && order.prioridade !== query.priority) {
        return false;
      }
      return this.matchesSearch(order, query.search);
    });

    const locations = Array.from(
      new Set(all.map((o) => o.local).filter(Boolean)),
    ).sort();

    return {
      orders:
        query.view === 'history'
          ? filtered.sort(
              (a, b) => Date.parse(b.atualizadaEm) - Date.parse(a.atualizadaEm),
            )
          : this.sortQueue(filtered),
      metrics,
      locations,
    };
  }

  findOne(id: string): DispatchOrderRecord {
    const order = this.orders.get(id.trim());
    if (!order) {
      throw new NotFoundException(`Order '${id}' was not found`);
    }
    return order;
  }

  getReceipt(id: string): DispatchReceiptDetails {
    const order = this.findOne(id);
    if (order.status !== 'recebida') {
      throw new BadRequestException(
        `Order '${id}' does not have a delivery receipt yet`,
      );
    }

    const event = order.historico.find((e) => e.status === 'recebida');
    const receivedAt = event?.em ?? order.atualizadaEm;
    const receivedMs = Date.parse(receivedAt);
    const createdMs = Date.parse(order.criadaEm);
    const etaMs = order.estimatedArrivalAt
      ? Date.parse(order.estimatedArrivalAt)
      : Number.NaN;

    const deltaMinutes = Number.isNaN(etaMs)
      ? null
      : Math.round((receivedMs - etaMs) / 60_000);
    const timingStatus: DispatchReceiptDetails['timingStatus'] =
      deltaMinutes === null
        ? 'unknown'
        : deltaMinutes === 0
          ? 'on_time'
          : deltaMinutes < 0
            ? 'early'
            : 'late';

    const totalMinutes =
      Number.isNaN(createdMs) || Number.isNaN(receivedMs)
        ? 0
        : Math.max(0, Math.round((receivedMs - createdMs) / 60_000));

    return {
      orderId: order.id,
      codigo: order.codigo,
      confirmedBy: event?.por ?? order.solicitante,
      receivedAt,
      timingStatus,
      timingDeltaMinutes: deltaMinutes,
      totalMinutes,
    };
  }

  claim(
    id: string,
    dto: ClaimDispatchOrderDto,
  ): { order: DispatchOrderRecord; replayed: boolean } {
    const orderId = id.trim();
    const idempKey = `claim:${orderId}:${dto.version}:${dto.idempotencyKey.trim()}`;
    const cached = this.idempotencyStore.get(idempKey);
    if (cached) {
      return { order: cached, replayed: true };
    }

    const existing = this.findOne(orderId);
    if (existing.version !== dto.version) {
      throw new ConflictException(
        `Version conflict on order '${orderId}': expected ${existing.version}, received ${dto.version}`,
      );
    }
    if (existing.status !== 'solicitada') {
      throw new ConflictException(
        `Order '${orderId}' cannot be claimed in status '${existing.status}'`,
      );
    }

    const now = new Date().toISOString();
    const actor = dto.por.trim();
    const updated: DispatchOrderRecord = {
      ...existing,
      version: existing.version + 1,
      responsavel: actor,
      status: 'assumida',
      historico: [
        ...existing.historico,
        { status: 'assumida', por: actor, em: now },
      ],
      atualizadaEm: now,
    };

    this.orders.set(orderId, updated);
    this.idempotencyStore.set(idempKey, updated);
    return { order: updated, replayed: false };
  }

  dispatch(
    id: string,
    dto: DispatchOrderDto,
  ): { order: DispatchOrderRecord; replayed: boolean } {
    const orderId = id.trim();
    const intent = `${dto.courierName.trim()}|${dto.estimatedArrivalAt.trim()}`;
    const idempKey = `dispatch:${orderId}:${dto.version}:${dto.idempotencyKey.trim()}:${intent}`;
    const cached = this.idempotencyStore.get(idempKey);
    if (cached) {
      return { order: cached, replayed: true };
    }

    const existing = this.findOne(orderId);
    if (existing.version !== dto.version) {
      throw new ConflictException(
        `Version conflict on order '${orderId}': expected ${existing.version}, received ${dto.version}`,
      );
    }
    if (existing.status !== 'assumida') {
      throw new BadRequestException(
        `Order '${orderId}' must be in 'assumida' status before dispatch`,
      );
    }

    const actor = dto.por.trim();
    if (existing.responsavel && existing.responsavel !== actor) {
      throw new ConflictException(
        `Only '${existing.responsavel}' can dispatch order '${orderId}'`,
      );
    }

    const etaDate = new Date(dto.estimatedArrivalAt);
    if (Number.isNaN(etaDate.getTime()) || etaDate.getTime() <= Date.now()) {
      throw new BadRequestException(
        'estimatedArrivalAt must be a valid future timestamp',
      );
    }

    const now = new Date().toISOString();
    const note = dto.observacao?.trim() || existing.observacao;
    const updated: DispatchOrderRecord = {
      ...existing,
      version: existing.version + 1,
      responsavel: actor,
      courierName: dto.courierName.trim(),
      estimatedArrivalAt: etaDate.toISOString(),
      ...(note ? { observacao: note } : {}),
      status: 'despachada',
      historico: [
        ...existing.historico,
        {
          status: 'despachada',
          por: actor,
          em: now,
          ...(dto.observacao?.trim()
            ? { observacao: dto.observacao.trim() }
            : {}),
        },
      ],
      atualizadaEm: now,
    };

    this.orders.set(orderId, updated);
    this.idempotencyStore.set(idempKey, updated);
    return { order: updated, replayed: false };
  }
}
