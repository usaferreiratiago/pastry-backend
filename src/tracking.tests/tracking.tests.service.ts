import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CancelTrackingOrderDto,
  ConfirmTrackingReceiptDto,
  SimulateTrackingUpdateDto,
  TrackingOrderFixture,
  TrackingScenarioResult,
  TrackingSuiteReport,
} from './dto/tracking.test.dto';

@Injectable()
export class TrackingTestsService {
  private readonly fixtures = new Map<string, TrackingOrderFixture>();
  private readonly idempotencyStore = new Map<string, TrackingOrderFixture>();

  constructor() {
    this.resetFixtures();
  }

  resetFixtures(): TrackingOrderFixture[] {
    this.fixtures.clear();
    this.idempotencyStore.clear();

    const base = new Date('2027-01-01T12:00:00.000Z').getTime();
    const samples: TrackingOrderFixture[] = [
      {
        id: 'trk-demo-solicitada',
        code: 'REP-1901',
        version: 1,
        status: 'solicitada',
        location: 'Cart 01 · Consolacao',
        requester: 'Lucas Alves',
        createdAt: new Date(base - 10 * 60_000).toISOString(),
        updatedAt: new Date(base - 10 * 60_000).toISOString(),
      },
      {
        id: 'trk-demo-assumida',
        code: 'REP-1902',
        version: 2,
        status: 'assumida',
        location: 'Cart 02 · Paulista',
        requester: 'Lucas Alves',
        assignee: 'Central Dispatcher',
        createdAt: new Date(base - 20 * 60_000).toISOString(),
        updatedAt: new Date(base - 15 * 60_000).toISOString(),
      },
      {
        id: 'trk-demo-despachada',
        code: 'REP-1903',
        version: 3,
        status: 'despachada',
        location: 'Cart 01 · Consolacao',
        requester: 'Lucas Alves',
        assignee: 'Central Dispatcher',
        courierName: 'Bruno',
        createdAt: new Date(base - 30 * 60_000).toISOString(),
        updatedAt: new Date(base - 14 * 60_000).toISOString(),
        estimatedArrivalAt: new Date(base + 15 * 60_000).toISOString(),
      },
      {
        id: 'trk-demo-recebida',
        code: 'REP-1904',
        version: 4,
        status: 'recebida',
        location: 'Cart 01 · Consolacao',
        requester: 'Lucas Alves',
        assignee: 'Central Dispatcher',
        courierName: 'Bruno',
        createdAt: new Date(base - 44 * 60_000).toISOString(),
        updatedAt: new Date(base - 30 * 60_000).toISOString(),
        durationLabel: '14 min',
        receipt: {
          confirmedBy: 'Lucas Alves',
          receivedAt: new Date(base - 30 * 60_000).toISOString(),
          durationLabel: '14 min',
        },
      },
    ];

    for (const item of samples) {
      this.fixtures.set(item.id, item);
    }

    return this.listFixtures();
  }

  listFixtures(): TrackingOrderFixture[] {
    return Array.from(this.fixtures.values());
  }

  getFixture(id: string): TrackingOrderFixture {
    const found = this.fixtures.get(id.trim());
    if (!found) {
      throw new NotFoundException(`Tracking fixture '${id}' was not found`);
    }
    return found;
  }

  simulateUpdate(dto: SimulateTrackingUpdateDto): TrackingOrderFixture {
    const existing = this.getFixture(dto.orderId);
    const now = new Date().toISOString();

    const updated: TrackingOrderFixture = {
      ...existing,
      version: existing.version + 1,
      status: dto.nextStatus,
      ...(dto.actor?.trim() ? { assignee: dto.actor.trim() } : {}),
      ...(dto.courierName?.trim()
        ? { courierName: dto.courierName.trim() }
        : {}),
      ...(dto.estimatedArrivalAt?.trim()
        ? { estimatedArrivalAt: dto.estimatedArrivalAt.trim() }
        : {}),
      updatedAt: now,
      ...(dto.nextStatus === 'recebida'
        ? {
            durationLabel: existing.durationLabel ?? '14 min',
            receipt: {
              confirmedBy: dto.actor?.trim() || existing.requester,
              receivedAt: now,
              durationLabel: existing.durationLabel ?? '14 min',
            },
          }
        : {}),
    };

    this.fixtures.set(existing.id, updated);
    return updated;
  }

  confirmReceipt(dto: ConfirmTrackingReceiptDto): {
    order: TrackingOrderFixture;
    replayed: boolean;
  } {
    const key = `confirm:${dto.orderId.trim()}:${dto.idempotencyKey.trim()}`;
    const cached = this.idempotencyStore.get(key);
    if (cached) {
      return { order: cached, replayed: true };
    }

    const existing = this.getFixture(dto.orderId);
    if (existing.version !== dto.version) {
      throw new ConflictException(
        `Version conflict on '${existing.id}': expected ${existing.version}, received ${dto.version}`,
      );
    }
    if (existing.status !== 'despachada') {
      throw new BadRequestException(
        `Order '${existing.id}' must be 'despachada' before confirming receipt`,
      );
    }

    const now = new Date().toISOString();
    const actor = dto.actor.trim();
    const durationLabel = existing.durationLabel ?? '14 min';

    const updated: TrackingOrderFixture = {
      ...existing,
      version: existing.version + 1,
      status: 'recebida',
      updatedAt: now,
      durationLabel,
      receipt: {
        confirmedBy: actor,
        receivedAt: now,
        durationLabel,
      },
    };

    this.fixtures.set(existing.id, updated);
    this.idempotencyStore.set(key, updated);
    return { order: updated, replayed: false };
  }

  cancelOrder(dto: CancelTrackingOrderDto): {
    order: TrackingOrderFixture;
    replayed: boolean;
  } {
    const key = `cancel:${dto.orderId.trim()}:${dto.idempotencyKey.trim()}`;
    const cached = this.idempotencyStore.get(key);
    if (cached) {
      return { order: cached, replayed: true };
    }

    const existing = this.getFixture(dto.orderId);
    if (existing.version !== dto.version) {
      throw new ConflictException(
        `Version conflict on '${existing.id}': expected ${existing.version}, received ${dto.version}`,
      );
    }
    if (existing.status === 'recebida' || existing.status === 'cancelada') {
      throw new ConflictException(
        `Order '${existing.id}' cannot be cancelled in status '${existing.status}'`,
      );
    }

    const now = new Date().toISOString();
    const updated: TrackingOrderFixture = {
      ...existing,
      version: existing.version + 1,
      status: 'cancelada',
      updatedAt: now,
    };

    this.fixtures.set(existing.id, updated);
    this.idempotencyStore.set(key, updated);
    return { order: updated, replayed: false };
  }

  runSuite(demoMode = true): TrackingSuiteReport {
    this.resetFixtures();
    const results: TrackingScenarioResult[] = [];

    // 1. Idempotent receipt confirmation & version increment
    const firstConfirm = this.confirmReceipt({
      orderId: 'trk-demo-despachada',
      version: 3,
      actor: 'Lucas Alves',
      idempotencyKey: 'idem-confirm-1',
    });
    const replayConfirm = this.confirmReceipt({
      orderId: 'trk-demo-despachada',
      version: 3,
      actor: 'Lucas Alves',
      idempotencyKey: 'idem-confirm-1',
    });
    results.push({
      name: 'idempotent-receipt-confirmation',
      passed:
        firstConfirm.order.status === 'recebida' &&
        firstConfirm.order.version === 4 &&
        replayConfirm.replayed &&
        replayConfirm.order.version === 4,
      details: 'Confirmed once and replayed exact receipt on duplicate key',
    });

    // 2. Live update transitions to receipt
    const liveReceipt = this.simulateUpdate({
      orderId: 'trk-demo-assumida',
      nextStatus: 'recebida',
      actor: 'Lucas Alves',
    });
    results.push({
      name: 'live-update-replaces-confirmation-with-receipt',
      passed:
        liveReceipt.status === 'recebida' &&
        Boolean(liveReceipt.receipt?.confirmedBy),
      details: 'Transitioned assumed order directly to receipt state',
    });

    // 3. Confirmed cancellation
    const cancelled = this.cancelOrder({
      orderId: 'trk-demo-solicitada',
      version: 1,
      actor: 'Lucas Alves',
      idempotencyKey: 'idem-cancel-1',
      reason: 'Operator cancelled test order',
    });
    results.push({
      name: 'confirmed-order-cancellation',
      passed:
        cancelled.order.status === 'cancelada' && cancelled.order.version === 2,
      details: 'Cancelled requested order with version guard',
    });

    // Restore clean fixtures after suite execution
    this.resetFixtures();

    const passed = results.filter((r) => r.passed).length;
    return {
      suite: 'cart-tracking',
      demoMode,
      total: results.length,
      passed,
      failed: results.length - passed,
      results,
      executedAt: new Date().toISOString(),
    };
  }
}
