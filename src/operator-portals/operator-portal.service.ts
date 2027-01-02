import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ComputeDurationDto,
  PortalHomeResponse,
  PortalOrderCardSummary,
  PortalOrderRecord,
  PortalSupplyDto,
  PortalUpdateEntry,
  QueryPortalHomeDto,
  QueryPortalOrdersDto,
  UpsertPortalOrderDto,
} from './dto/operator-portal.dto';

function isClosedOrder(status: PortalOrderRecord['status']): boolean {
  return status === 'recebida' || status === 'cancelada';
}

function stripCartPrefix(local: string): string {
  return local.replace(/^(Carrinho|Cart|Carrito)\s+/i, '').trim();
}

function buildInitials(name?: string): string {
  if (!name?.trim()) return '';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}

export function formatElapsedDuration(
  startIso: string,
  endIso: string,
): string {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return '< 1 min';
  }

  const diffSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const totalMinutes = Math.floor(diffSeconds / 60);
  if (totalMinutes < 1) {
    return '< 1 min';
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  }
  return `${totalMinutes} min`;
}

export function formatShortDate(
  iso: string,
  locale = 'en-US',
  timeZone = 'UTC',
  nowMs = Date.now(),
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const dayFormatter = new Intl.DateTimeFormat(locale, {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const isToday =
    dayFormatter.format(date) === dayFormatter.format(new Date(nowMs));

  const dayPart = isToday
    ? 'Today'
    : new Intl.DateTimeFormat(locale, {
        timeZone,
        month: 'short',
        day: 'numeric',
      }).format(date);

  const timePart = new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);

  return `${dayPart}, ${timePart}`;
}

@Injectable()
export class OperatorPortalService {
  private readonly orders = new Map<string, PortalOrderRecord>();
  private readonly supplies: PortalSupplyDto[] = [
    {
      id: 'sup-dough',
      nome: 'Pastel dough',
      unidadeMedida: 'bag',
      active: true,
    },
    { id: 'sup-ice', nome: 'Ice', unidadeMedida: 'bag', active: true },
    { id: 'sup-oil', nome: 'Frying oil', unidadeMedida: 'jug', active: true },
    {
      id: 'sup-coconut',
      nome: 'Coconut water',
      unidadeMedida: 'box',
      active: true,
    },
  ];

  constructor() {
    this.seedOrders();
  }

  private toPortalOrder(dto: UpsertPortalOrderDto): PortalOrderRecord {
    return {
      ...dto,
      id: dto.id.trim(),
      codigo: dto.codigo.trim(),
      local: dto.local.trim(),
      ...(dto.endereco?.trim() ? { endereco: dto.endereco.trim() } : {}),
      solicitante: dto.solicitante.trim(),
      shortLocation: stripCartPrefix(dto.local),
      elapsedSinceCreated: formatElapsedDuration(
        dto.criadaEm,
        dto.atualizadaEm,
      ),
    };
  }

  private seedOrders(): void {
    const samples: UpsertPortalOrderDto[] = [
      {
        id: 'rep-exemplo-1839',
        codigo: 'REP-1839',
        local: 'Cart 09 · Vila Madalena',
        endereco: 'Rua Harmonia, 500',
        solicitante: 'Carla Dias',
        status: 'despachada',
        criadaEm: '2027-01-01T10:00:00.000Z',
        atualizadaEm: '2027-01-01T10:20:00.000Z',
        itens: [
          {
            insumoId: 'sup-dough',
            nome: 'Pastel dough',
            quantidade: 4,
            unidadeMedida: 'bag',
          },
        ],
        historico: [
          {
            status: 'solicitada',
            por: 'Carla Dias',
            em: '2027-01-01T10:00:00.000Z',
          },
          {
            status: 'despachada',
            por: 'Central',
            em: '2027-01-01T10:20:00.000Z',
          },
        ],
      },
      {
        id: 'rep-exemplo-1842',
        codigo: 'REP-1842',
        local: 'Cart 01 · Consolacao',
        endereco: 'Rua da Consolacao, 1200',
        solicitante: 'Lucas Alves',
        status: 'assumida',
        criadaEm: '2027-01-01T11:00:00.000Z',
        atualizadaEm: '2027-01-01T11:15:00.000Z',
        itens: [
          {
            insumoId: 'sup-ice',
            nome: 'Ice',
            quantidade: 3,
            unidadeMedida: 'bag',
          },
          {
            insumoId: 'sup-dough',
            nome: 'Pastel dough',
            quantidade: 2,
            unidadeMedida: 'bag',
          },
        ],
        historico: [
          {
            status: 'solicitada',
            por: 'Lucas Alves',
            em: '2027-01-01T11:00:00.000Z',
          },
          {
            status: 'assumida',
            por: 'Ana Silva',
            em: '2027-01-01T11:15:00.000Z',
          },
        ],
      },
      {
        id: 'rep-exemplo-1837',
        codigo: 'REP-1837',
        local: 'Cart 01 · Consolacao',
        endereco: 'Rua da Consolacao, 1200',
        solicitante: 'Lucas Alves',
        status: 'recebida',
        criadaEm: '2027-01-01T08:00:00.000Z',
        atualizadaEm: '2027-01-01T08:14:00.000Z',
        itens: [
          {
            insumoId: 'sup-oil',
            nome: 'Frying oil',
            quantidade: 2,
            unidadeMedida: 'jug',
          },
        ],
        historico: [
          {
            status: 'solicitada',
            por: 'Lucas Alves',
            em: '2027-01-01T08:00:00.000Z',
          },
          {
            status: 'recebida',
            por: 'Lucas Alves',
            em: '2027-01-01T08:14:00.000Z',
          },
        ],
      },
    ];

    for (const sample of samples) {
      const record = this.toPortalOrder(sample);
      this.orders.set(record.id, record);
    }
  }

  private toCardSummary(order: PortalOrderRecord): PortalOrderCardSummary {
    const first = order.itens[0];
    return {
      id: order.id,
      codigo: order.codigo,
      shortCode: order.codigo.replace(/^REP-/, ''),
      status: order.status,
      itemCount: order.itens.length,
      primaryItemLabel: first ? `${first.quantidade} × ${first.nome}` : '',
      extraItemsCount: Math.max(0, order.itens.length - 1),
      updatedAt: order.atualizadaEm,
    };
  }

  listSupplies(activeOnly = true): PortalSupplyDto[] {
    return this.supplies.filter((item) =>
      activeOnly ? item.active !== false : true,
    );
  }

  listOrders(query: QueryPortalOrdersDto): PortalOrderRecord[] {
    const localFilter = query.local?.trim().toLowerCase() ?? '';
    return Array.from(this.orders.values())
      .filter((order) => {
        if (localFilter && order.local.toLowerCase() !== localFilter) {
          return false;
        }
        if (query.status && order.status !== query.status) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.atualizadaEm) - Date.parse(a.atualizadaEm));
  }

  findOrderForOperator(orderId: string, local?: string): PortalOrderRecord {
    const record = this.orders.get(orderId.trim());
    if (!record) {
      throw new NotFoundException(`Order '${orderId}' was not found`);
    }
    if (
      local?.trim() &&
      record.local.trim().toLowerCase() !== local.trim().toLowerCase()
    ) {
      throw new ForbiddenException(
        `Order '${orderId}' is unavailable for location '${local}'`,
      );
    }
    return record;
  }

  upsertOrder(dto: UpsertPortalOrderDto): PortalOrderRecord {
    const record = this.toPortalOrder(dto);
    this.orders.set(record.id, record);
    return record;
  }

  listUpdates(
    local?: string,
    locale = 'en-US',
    timeZone = 'UTC',
  ): PortalUpdateEntry[] {
    const orders = this.listOrders(local ? { local } : {});
    return orders
      .flatMap((order) =>
        order.historico.map((event) => ({
          id: `${order.id}:${event.status}:${event.em}`,
          orderId: order.id,
          codigo: order.codigo,
          status: event.status,
          actor: event.por,
          at: event.em,
          shortDateLabel: formatShortDate(event.em, locale, timeZone),
        })),
      )
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  getHome(query: QueryPortalHomeDto): PortalHomeResponse {
    const local = query.local.trim();
    const locale = query.locale?.trim() || 'en-US';
    const timeZone = query.timeZone?.trim() || 'UTC';
    const orders = this.listOrders({ local });
    const openOrders = orders.filter((order) => !isClosedOrder(order.status));
    const lastDelivery = orders.find((order) => order.status === 'recebida');
    const updates = this.listUpdates(local, locale, timeZone);

    return {
      network: query.network?.trim() || 'Pastel da Vila',
      local,
      shortLocation: stripCartPrefix(local),
      ...(query.address?.trim() ? { address: query.address.trim() } : {}),
      ...(query.operatorName?.trim()
        ? { operatorName: query.operatorName.trim() }
        : {}),
      initials: buildInitials(query.operatorName),
      ...(openOrders[0]
        ? { activeOrder: this.toCardSummary(openOrders[0]) }
        : {}),
      openOrders,
      ...(lastDelivery ? { lastDelivery } : {}),
      quickSupplies: this.listSupplies(true).slice(0, 2),
      updates,
    };
  }

  computeDuration(dto: ComputeDurationDto): {
    startIso: string;
    endIso: string;
    label: string;
    seconds: number;
  } {
    const startMs = Date.parse(dto.startIso);
    const endMs = Date.parse(dto.endIso);
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      throw new BadRequestException(
        'startIso and endIso must be valid ISO timestamps',
      );
    }

    return {
      startIso: new Date(startMs).toISOString(),
      endIso: new Date(endMs).toISOString(),
      label: formatElapsedDuration(dto.startIso, dto.endIso),
      seconds: Math.max(0, Math.floor((endMs - startMs) / 1000)),
    };
  }
}
