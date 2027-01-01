import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  ClaimOrderDto,
  CreateOrderDto,
  DispatchOrderDto,
  OrderHistoryEvent,
  OrderRecord,
  QueryOrdersDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';

@Injectable()
export class OrdersService {
  private readonly orders = new Map<string, OrderRecord>();
  private sequence = 1000;

  findAll(query: QueryOrdersDto): OrderRecord[] {
    const q = query.search?.trim().toLowerCase() ?? '';
    const locationFilter = query.locationId?.trim() ?? '';

    return Array.from(this.orders.values())
      .filter((order) => {
        if (query.status && order.status !== query.status) return false;
        if (locationFilter && order.locationId !== locationFilter) return false;
        if (!q) return true;

        const itemsText = order.itens.map((item) => item.nome).join(' ');
        const haystack = [
          order.id,
          order.orderNumber,
          order.local,
          order.locationAddress ?? '',
          order.solicitante,
          order.responsavel ?? '',
          order.courierName ?? '',
          itemsText,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
  }

  findOne(id: string): OrderRecord {
    const order = this.orders.get(id);
    if (!order) {
      throw new NotFoundException(`Order '${id}' was not found`);
    }
    return order;
  }

  create(dto: CreateOrderDto): OrderRecord {
    const now = new Date().toISOString();
    this.sequence += 1;

    const initialEvent: OrderHistoryEvent = {
      status: 'solicitada',
      por: dto.solicitante.trim(),
      em: now,
      ...(dto.observacao?.trim() ? { observacao: dto.observacao.trim() } : {}),
    };

    const record: OrderRecord = {
      id: `ord-${randomUUID()}`,
      orderNumber: `#${this.sequence}`,
      ...(dto.locationId?.trim() ? { locationId: dto.locationId.trim() } : {}),
      local: dto.local.trim(),
      ...(dto.locationAddress?.trim()
        ? { locationAddress: dto.locationAddress.trim() }
        : {}),
      solicitante: dto.solicitante.trim(),
      prioridade: dto.prioridade ?? 'normal',
      ...(dto.observacao?.trim() ? { observacao: dto.observacao.trim() } : {}),
      status: 'solicitada',
      itens: dto.itens.map((item) => ({
        insumoId: item.insumoId.trim(),
        nome: item.nome.trim(),
        quantidade: item.quantidade,
        unidadeMedida: item.unidadeMedida.trim(),
      })),
      historico: [initialEvent],
      criadaEm: now,
      atualizadaEm: now,
    };

    this.orders.set(record.id, record);
    return record;
  }

  claim(id: string, dto: ClaimOrderDto): OrderRecord {
    const existing = this.findOne(id);
    if (existing.status !== 'solicitada') {
      throw new ConflictException(
        `Order '${id}' cannot be claimed from status '${existing.status}'`,
      );
    }

    const now = new Date().toISOString();
    const actor = dto.responsavel.trim();
    const updated: OrderRecord = {
      ...existing,
      responsavel: actor,
      status: 'assumida',
      historico: [
        ...existing.historico,
        { status: 'assumida', por: actor, em: now },
      ],
      atualizadaEm: now,
    };

    this.orders.set(id, updated);
    return updated;
  }

  dispatch(id: string, dto: DispatchOrderDto): OrderRecord {
    const existing = this.findOne(id);
    if (existing.status !== 'assumida') {
      throw new BadRequestException(
        `Order '${id}' must be claimed before dispatching`,
      );
    }

    const actor = dto.responsavel.trim();
    if (existing.responsavel && existing.responsavel !== actor) {
      throw new ConflictException(
        'Only the person who claimed the request can dispatch it',
      );
    }

    const now = new Date().toISOString();
    const noteText = dto.observacao?.trim() || existing.observacao;
    const updated: OrderRecord = {
      ...existing,
      responsavel: actor,
      ...(dto.courierName?.trim()
        ? { courierName: dto.courierName.trim() }
        : {}),
      ...(dto.estimatedArrivalAt?.trim()
        ? { estimatedArrivalAt: dto.estimatedArrivalAt.trim() }
        : {}),
      ...(noteText ? { observacao: noteText } : {}),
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

    this.orders.set(id, updated);
    return updated;
  }

  updateStatus(id: string, dto: UpdateOrderStatusDto): OrderRecord {
    const existing = this.findOne(id);
    if (existing.status === 'recebida' || existing.status === 'cancelada') {
      throw new ConflictException(
        `Order '${id}' is already finalized with status '${existing.status}'`,
      );
    }

    const now = new Date().toISOString();
    const actor = dto.actor.trim();
    const updated: OrderRecord = {
      ...existing,
      status: dto.status,
      historico: [
        ...existing.historico,
        {
          status: dto.status,
          por: actor,
          em: now,
          ...(dto.observacao?.trim()
            ? { observacao: dto.observacao.trim() }
            : {}),
        },
      ],
      atualizadaEm: now,
    };

    this.orders.set(id, updated);
    return updated;
  }
}
