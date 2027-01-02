import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  OperatorHomeSnapshot,
  OperatorOrderRecord,
  OperatorSupplyDto,
  OperatorUpdateFeedItem,
  QueryOperatorHomeDto,
  QueryOperatorOrdersDto,
  SeedOperatorOrderDto,
} from './dto/operator.dto';

function isClosedStatus(status: OperatorOrderRecord['status']): boolean {
  return status === 'recebida' || status === 'cancelada';
}

@Injectable()
export class OperatorsService {
  private readonly orders = new Map<string, OperatorOrderRecord>();
  private readonly supplies: OperatorSupplyDto[] = [
    {
      id: 'sup-dough',
      nome: 'Pastel dough',
      unidadeMedida: 'bag',
      active: true,
    },
    {
      id: 'sup-ice',
      nome: 'Ice',
      unidadeMedida: 'bag',
      active: true,
    },
    {
      id: 'sup-oil',
      nome: 'Frying oil',
      unidadeMedida: 'jug',
      active: true,
    },
    {
      id: 'sup-coconut',
      nome: 'Coconut water',
      unidadeMedida: 'box',
      active: true,
    },
  ];

  constructor() {
    this.seedFixtures();
  }

  private seedFixtures(): void {
    const fixtures: SeedOperatorOrderDto[] = [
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

    for (const fixture of fixtures) {
      this.orders.set(fixture.id, fixture);
    }
  }

  listSupplies(activeOnly = true): OperatorSupplyDto[] {
    return this.supplies.filter((item) =>
      activeOnly ? item.active !== false : true,
    );
  }

  listOrders(query: QueryOperatorOrdersDto): OperatorOrderRecord[] {
    const locationFilter = query.location?.trim().toLowerCase() ?? '';
    return Array.from(this.orders.values())
      .filter((order) => {
        if (locationFilter && order.local.toLowerCase() !== locationFilter) {
          return false;
        }
        if (query.status && order.status !== query.status) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.atualizadaEm) - Date.parse(a.atualizadaEm));
  }

  findOrderForLocation(
    orderId: string,
    location?: string,
  ): OperatorOrderRecord {
    const order = this.orders.get(orderId.trim());
    if (!order) {
      throw new NotFoundException(`Order '${orderId}' was not found`);
    }
    if (
      location?.trim() &&
      order.local.trim().toLowerCase() !== location.trim().toLowerCase()
    ) {
      throw new ForbiddenException(
        `Order '${orderId}' is not available for location '${location}'`,
      );
    }
    return order;
  }

  upsertOrderFixture(dto: SeedOperatorOrderDto): OperatorOrderRecord {
    const record: OperatorOrderRecord = {
      id: dto.id.trim(),
      codigo: dto.codigo.trim(),
      local: dto.local.trim(),
      ...(dto.endereco?.trim() ? { endereco: dto.endereco.trim() } : {}),
      solicitante: dto.solicitante.trim(),
      status: dto.status,
      criadaEm: dto.criadaEm,
      atualizadaEm: dto.atualizadaEm,
      itens: dto.itens,
      historico: dto.historico,
    };
    this.orders.set(record.id, record);
    return record;
  }

  listUpdates(location?: string): OperatorUpdateFeedItem[] {
    const orders = this.listOrders(location ? { location } : {});
    return orders
      .flatMap((order) =>
        order.historico.map((event) => ({
          id: `${order.id}:${event.status}:${event.em}`,
          orderId: order.id,
          codigo: order.codigo,
          status: event.status,
          actor: event.por,
          at: event.em,
        })),
      )
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  getHomeSnapshot(query: QueryOperatorHomeDto): OperatorHomeSnapshot {
    const location = query.location.trim();
    const orders = this.listOrders({ location });
    const openOrders = orders.filter((order) => !isClosedStatus(order.status));
    const lastDelivery = orders.find((order) => order.status === 'recebida');
    const updates = this.listUpdates(location);

    return {
      location,
      network: query.network?.trim() || 'Pastel da Vila',
      ...(query.address?.trim() ? { address: query.address.trim() } : {}),
      ...(query.operatorName?.trim()
        ? { operatorName: query.operatorName.trim() }
        : {}),
      ...(openOrders[0] ? { activeOrder: openOrders[0] } : {}),
      openOrders,
      ...(lastDelivery ? { lastDelivery } : {}),
      quickSupplies: this.listSupplies(true).slice(0, 2),
      updates,
    };
  }
}
