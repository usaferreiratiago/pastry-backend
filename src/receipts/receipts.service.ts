import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  CreateReceiptDto,
  QueryReceiptsDto,
  ReceiptRecord,
} from './dto/receipt.dto';

@Injectable()
export class ReceiptsService {
  private readonly receipts = new Map<string, ReceiptRecord>();
  private readonly receiptsByOrderId = new Map<string, string>();

  findAll(query: QueryReceiptsDto): ReceiptRecord[] {
    const q = query.search?.trim().toLowerCase() ?? '';
    const orderFilter = query.orderId?.trim() ?? '';
    const locationFilter = query.locationId?.trim() ?? '';

    return Array.from(this.receipts.values())
      .filter((receipt) => {
        if (orderFilter && receipt.orderId !== orderFilter) return false;
        if (locationFilter && receipt.locationId !== locationFilter)
          return false;
        if (!q) return true;

        const itemsText = receipt.items.map((i) => i.nome).join(' ');
        const haystack = [
          receipt.id,
          receipt.orderId,
          receipt.orderCode,
          receipt.location,
          receipt.receivedBy,
          itemsText,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  }

  findOne(id: string): ReceiptRecord {
    const receipt = this.receipts.get(id);
    if (!receipt) {
      throw new NotFoundException(`Receipt '${id}' was not found`);
    }
    return receipt;
  }

  findByOrderId(orderId: string): ReceiptRecord {
    const receiptId = this.receiptsByOrderId.get(orderId.trim());
    if (!receiptId) {
      throw new NotFoundException(
        `Receipt for order '${orderId}' was not found`,
      );
    }
    return this.findOne(receiptId);
  }

  create(dto: CreateReceiptDto): ReceiptRecord {
    const orderId = dto.orderId.trim();
    if (this.receiptsByOrderId.has(orderId)) {
      throw new ConflictException(
        `A receipt for order '${orderId}' already exists`,
      );
    }

    const createdMs = Date.parse(dto.createdAt);
    if (Number.isNaN(createdMs)) {
      throw new BadRequestException('createdAt must be a valid ISO timestamp');
    }

    const receivedDate = dto.receivedAt ? new Date(dto.receivedAt) : new Date();
    if (Number.isNaN(receivedDate.getTime())) {
      throw new BadRequestException('receivedAt must be a valid ISO timestamp');
    }

    const receivedIso = receivedDate.toISOString();
    const durationSeconds = Math.max(
      0,
      Math.round((receivedDate.getTime() - createdMs) / 1000),
    );
    const durationMinutes = Math.round(durationSeconds / 60);

    const now = new Date().toISOString();
    const record: ReceiptRecord = {
      id: `rcp-${randomUUID()}`,
      orderId,
      orderCode: dto.orderCode.trim().replace(/^REP-/, '#'),
      ...(dto.locationId?.trim() ? { locationId: dto.locationId.trim() } : {}),
      location: dto.location.trim(),
      receivedBy: dto.receivedBy.trim(),
      createdAt: new Date(createdMs).toISOString(),
      receivedAt: receivedIso,
      durationSeconds,
      durationMinutes,
      ...(dto.notes?.trim() ? { notes: dto.notes.trim() } : {}),
      items: dto.items.map((item) => ({
        insumoId: item.insumoId.trim(),
        nome: item.nome.trim(),
        quantidade: item.quantidade,
        unidadeMedida: item.unidadeMedida.trim(),
      })),
      createdRecordAt: now,
    };

    this.receipts.set(record.id, record);
    this.receiptsByOrderId.set(orderId, record.id);
    return record;
  }
}
