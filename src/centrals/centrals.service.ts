import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CentralOrderRecord,
  CentralQueueSummary,
  ClaimCentralOrderDto,
  DispatchCentralOrderDto,
  QueryCentralQueueDto,
} from './dto/central.dto';

@Injectable()
export class CentralsService {
  private readonly orders = new Map<string, CentralOrderRecord>();
  private readonly idempotencyStore = new Map<string, CentralOrderRecord>();

  constructor() {
    this.seedDemoOrders();
  }

  private seedDemoOrders(): void {
    const baseTime = '2026-12-01T10:00:00.000Z';
    const samples: CentralOrderRecord[] = [
      {
        id: 'rep-exemplo-1838',
        orderNumber: '#1838',
        version: 4,
        locationId: 'cart-1',
        locationName: 'Cart 01 · Consolacao',
        locationAddress: 'Rua da Consolacao, 1200',
        requester: 'Lucas Alves',
        assignee: 'Central Dispatcher',
        courierName: 'Bruno',
        priority: 'normal',
        status: 'recebida',
        history: [
          { status: 'solicitada', actor: 'Lucas Alves', at: baseTime },
          { status: 'assumida', actor: 'Central Dispatcher', at: baseTime },
          { status: 'despachada', actor: 'Central Dispatcher', at: baseTime },
          { status: 'recebida', actor: 'Lucas Alves', at: baseTime },
        ],
        createdAt: baseTime,
        updatedAt: baseTime,
      },
      {
        id: 'rep-exemplo-1840',
        orderNumber: '#1840',
        version: 1,
        locationId: 'cart-1',
        locationName: 'Cart 01 · Consolacao',
        locationAddress: 'Rua da Consolacao, 1200',
        requester: 'Lucas Alves',
        priority: 'normal',
        status: 'solicitada',
        history: [{ status: 'solicitada', actor: 'Lucas Alves', at: baseTime }],
        createdAt: baseTime,
        updatedAt: baseTime,
      },
      {
        id: 'rep-exemplo-1841',
        orderNumber: '#1841',
        version: 2,
        locationId: 'cart-2',
        locationName: 'Cart 02 · Paulista',
        locationAddress: 'Av. Paulista, 1578',
        requester: 'Mariana Souza',
        assignee: 'Central Dispatcher',
        priority: 'urgente',
        status: 'assumida',
        history: [
          { status: 'solicitada', actor: 'Mariana Souza', at: baseTime },
          { status: 'assumida', actor: 'Central Dispatcher', at: baseTime },
        ],
        createdAt: baseTime,
        updatedAt: baseTime,
      },
      {
        id: 'rep-exemplo-1842',
        orderNumber: '#1842',
        version: 2,
        locationId: 'cart-3',
        locationName: 'Cart 03 · Faria Lima',
        locationAddress: 'Av. Brigadeiro Faria Lima, 3000',
        requester: 'Renata Lima',
        assignee: 'Central Dispatcher',
        priority: 'normal',
        status: 'assumida',
        history: [
          { status: 'solicitada', actor: 'Renata Lima', at: baseTime },
          { status: 'assumida', actor: 'Central Dispatcher', at: baseTime },
        ],
        createdAt: baseTime,
        updatedAt: baseTime,
      },
    ];

    for (const order of samples) {
      this.orders.set(order.id, order);
    }
  }

  listQueue(query: QueryCentralQueueDto): {
    orders: CentralOrderRecord[];
    summary: CentralQueueSummary;
  } {
    const scope = query.scope ?? 'active';
    const q = query.search?.trim().toLowerCase() ?? '';
    const all = Array.from(this.orders.values());

    const openOrders = all.filter(
      (o) => o.status !== 'recebida' && o.status !== 'cancelada',
    );
    const historyOrders = all.filter(
      (o) => o.status === 'recebida' || o.status === 'cancelada',
    );

    const scoped =
      scope === 'history' ? historyOrders : scope === 'all' ? all : openOrders;

    const filtered = scoped
      .filter((order) => {
        if (!q) return true;
        return [
          order.id,
          order.orderNumber,
          order.locationName,
          order.requester,
          order.assignee ?? '',
          order.courierName ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.orderNumber.localeCompare(a.orderNumber));

    return {
      orders: filtered,
      summary: {
        openOrdersCount: openOrders.length,
        historyOrdersCount: historyOrders.length,
        activeDispatchesCount: all.filter((o) => o.status === 'despachada')
          .length,
      },
    };
  }

  findOne(id: string): CentralOrderRecord {
    const order = this.orders.get(id);
    if (!order) {
      throw new NotFoundException(`Order '${id}' was not found`);
    }
    return order;
  }

  claimOrder(id: string, dto: ClaimCentralOrderDto): CentralOrderRecord {
    const idempKey = `claim:${id}:${dto.idempotencyKey.trim()}`;
    const replay = this.idempotencyStore.get(idempKey);
    if (replay) {
      return replay;
    }

    const existing = this.findOne(id);
    if (existing.version !== dto.version) {
      throw new ConflictException(
        `Version conflict on order '${id}': expected ${existing.version}, received ${dto.version}`,
      );
    }
    if (existing.status !== 'solicitada') {
      throw new ConflictException(
        `Order '${id}' has already been claimed by '${existing.assignee ?? 'another operator'}'`,
      );
    }

    const now = new Date().toISOString();
    const actor = dto.actor.trim();
    const updated: CentralOrderRecord = {
      ...existing,
      version: existing.version + 1,
      assignee: actor,
      status: 'assumida',
      history: [...existing.history, { status: 'assumida', actor, at: now }],
      updatedAt: now,
    };

    this.orders.set(id, updated);
    this.idempotencyStore.set(idempKey, updated);
    return updated;
  }

  dispatchOrder(id: string, dto: DispatchCentralOrderDto): CentralOrderRecord {
    const idempKey = `dispatch:${id}:${dto.idempotencyKey.trim()}`;
    const replay = this.idempotencyStore.get(idempKey);
    if (replay) {
      return replay;
    }

    const existing = this.findOne(id);
    if (existing.version !== dto.version) {
      throw new ConflictException(
        `Version conflict on order '${id}': expected ${existing.version}, received ${dto.version}`,
      );
    }
    if (existing.status !== 'assumida') {
      throw new BadRequestException(
        `Order '${id}' must be in 'assumida' status before dispatch`,
      );
    }

    const actor = dto.actor.trim();
    if (existing.assignee && existing.assignee !== actor) {
      throw new ConflictException(
        `Only '${existing.assignee}' can dispatch order '${id}'`,
      );
    }

    const etaDate = new Date(dto.estimatedArrivalAt);
    if (Number.isNaN(etaDate.getTime()) || etaDate.getTime() <= Date.now()) {
      throw new BadRequestException(
        'estimatedArrivalAt must be a valid future ISO timestamp',
      );
    }

    const now = new Date().toISOString();
    const noteText = dto.note?.trim() || existing.note;
    const updated: CentralOrderRecord = {
      ...existing,
      version: existing.version + 1,
      assignee: actor,
      courierName: dto.courierName.trim(),
      estimatedArrivalAt: etaDate.toISOString(),
      ...(noteText ? { note: noteText } : {}),
      status: 'despachada',
      history: [
        ...existing.history,
        {
          status: 'despachada',
          actor,
          at: now,
          ...(dto.note?.trim() ? { note: dto.note.trim() } : {}),
        },
      ],
      updatedAt: now,
    };

    this.orders.set(id, updated);
    this.idempotencyStore.set(idempKey, updated);
    return updated;
  }
}
