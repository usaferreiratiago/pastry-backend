import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  ConfirmDeliveryReceiptDto,
  CreateDeliveryDto,
  DeliveryReceiptRecord,
  DeliveryRecord,
  QueryDeliveriesDto,
} from './dto/delivery.dto';

@Injectable()
export class DeliverysService {
  private readonly deliveries = new Map<string, DeliveryRecord>();

  findAll(query: QueryDeliveriesDto): DeliveryRecord[] {
    const q = query.search?.trim().toLowerCase() ?? '';
    const orderFilter = query.orderId?.trim() ?? '';

    return Array.from(this.deliveries.values())
      .filter((delivery) => {
        if (query.status && delivery.status !== query.status) return false;
        if (orderFilter && delivery.orderId !== orderFilter) return false;
        if (!q) return true;

        const haystack = [
          delivery.id,
          delivery.orderId,
          delivery.orderNumber,
          delivery.destination,
          delivery.locationAddress ?? '',
          delivery.preparedBy,
          delivery.courierName,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.dispatchedAt.localeCompare(a.dispatchedAt));
  }

  findOne(id: string): DeliveryRecord {
    const delivery = this.deliveries.get(id);
    if (!delivery) {
      throw new NotFoundException(`Delivery '${id}' was not found`);
    }
    return delivery;
  }

  create(dto: CreateDeliveryDto): DeliveryRecord {
    const etaDate = new Date(dto.estimatedArrivalAt);
    if (Number.isNaN(etaDate.getTime()) || etaDate.getTime() <= Date.now()) {
      throw new BadRequestException(
        'estimatedArrivalAt must be a valid future ISO timestamp',
      );
    }

    const now = new Date().toISOString();
    const orderId = dto.orderId.trim();
    const record: DeliveryRecord = {
      id: `dlv-${randomUUID()}`,
      orderId,
      orderNumber: dto.orderNumber?.trim() || orderId,
      ...(dto.locationId?.trim() ? { locationId: dto.locationId.trim() } : {}),
      destination: dto.destination.trim(),
      ...(dto.locationAddress?.trim()
        ? { locationAddress: dto.locationAddress.trim() }
        : {}),
      preparedBy: dto.preparedBy.trim(),
      courierName: dto.courierName.trim(),
      dispatchedAt: now,
      estimatedArrivalAt: etaDate.toISOString(),
      status: 'in_transit',
      ...(dto.notes?.trim() ? { notes: dto.notes.trim() } : {}),
      createdAt: now,
      updatedAt: now,
    };

    this.deliveries.set(record.id, record);
    return record;
  }

  confirmReceipt(id: string, dto: ConfirmDeliveryReceiptDto): DeliveryRecord {
    const existing = this.findOne(id);
    if (existing.status === 'delivered') {
      throw new ConflictException(
        `Delivery '${id}' has already been confirmed`,
      );
    }
    if (existing.status === 'cancelled') {
      throw new ConflictException(`Delivery '${id}' is cancelled`);
    }

    const receivedDate = dto.receivedAt ? new Date(dto.receivedAt) : new Date();
    if (Number.isNaN(receivedDate.getTime())) {
      throw new BadRequestException('receivedAt must be a valid ISO timestamp');
    }

    const receivedIso = receivedDate.toISOString();
    const etaMs = Date.parse(existing.estimatedArrivalAt);
    const diffMinutes = Number.isNaN(etaMs)
      ? null
      : Math.round((receivedDate.getTime() - etaMs) / 60_000);

    const timingLabel: DeliveryReceiptRecord['timingLabel'] =
      diffMinutes === null
        ? 'unknown'
        : diffMinutes === 0
          ? 'on_time'
          : diffMinutes < 0
            ? 'early'
            : 'late';

    const dispatchedMs = Date.parse(existing.dispatchedAt);
    const durationMinutes = Number.isNaN(dispatchedMs)
      ? 0
      : Math.max(
          0,
          Math.round((receivedDate.getTime() - dispatchedMs) / 60_000),
        );

    const receipt: DeliveryReceiptRecord = {
      confirmedBy: dto.confirmedBy.trim(),
      receivedAt: receivedIso,
      timingDeltaMinutes: diffMinutes,
      timingLabel,
      durationMinutes,
      ...(dto.notes?.trim() ? { notes: dto.notes.trim() } : {}),
    };

    const updated: DeliveryRecord = {
      ...existing,
      status: 'delivered',
      receipt,
      updatedAt: new Date().toISOString(),
    };

    this.deliveries.set(id, updated);
    return updated;
  }
}
