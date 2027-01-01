import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  CartRegulationRecord,
  GenerateMcpRegulationDto,
  QueryCartRegulationsDto,
  SupportedLocale,
  UpsertCartRegulationDto,
} from './dto/informationcart.dto';

const DEFAULT_MCP_URL = 'mcp://wick-cart-compliance/regulations';
const ALL_LOCALES: SupportedLocale[] = ['pt', 'en', 'es'];

function normalizeKeyPart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildRegionKey(city: string, state: string): string {
  const c = normalizeKeyPart(city);
  const s = normalizeKeyPart(state);
  return `${c}|${s}`;
}

@Injectable()
export class InformationCartsService {
  private readonly recordsByRegion = new Map<string, CartRegulationRecord>();

  assertCanManage(actorRole?: string): void {
    const normalized = (actorRole ?? '').trim().toLowerCase();
    if (normalized !== 'manager' && normalized !== 'administrator') {
      throw new ForbiddenException(
        'Only Manager and Administrator roles can manage cart compliance regulations',
      );
    }
  }

  findAll(query: QueryCartRegulationsDto): CartRegulationRecord[] {
    const cityFilter = query.city ? normalizeKeyPart(query.city) : '';
    const stateFilter = query.state?.trim().toUpperCase() ?? '';
    const searchFilter = query.search?.trim().toLowerCase() ?? '';

    return Array.from(this.recordsByRegion.values())
      .filter((rec) => {
        if (cityFilter && normalizeKeyPart(rec.city) !== cityFilter)
          return false;
        if (stateFilter && rec.state.toUpperCase() !== stateFilter)
          return false;
        if (!searchFilter) return true;

        const agencyText = rec.agencies
          .map((a) => `${a.name} ${a.address} ${a.phone}`)
          .join(' ');
        const haystack = [
          rec.city,
          rec.state,
          rec.regionKey,
          rec.sampleAddress,
          rec.translations.en.summary,
          rec.translations.pt.summary,
          rec.translations.es.summary,
          agencyText,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(searchFilter);
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  findByRegionKey(regionKey: string): CartRegulationRecord {
    const found = this.recordsByRegion.get(regionKey);
    if (!found) {
      throw new NotFoundException(
        `Cart regulation for region '${regionKey}' was not found`,
      );
    }
    return found;
  }

  upsert(dto: UpsertCartRegulationDto): CartRegulationRecord {
    const city = dto.city.trim();
    const state = dto.state.trim().toUpperCase();
    const regionKey = dto.regionKey.trim() || buildRegionKey(city, state);
    const existing = this.recordsByRegion.get(regionKey);
    const now = new Date().toISOString();

    const record: CartRegulationRecord = {
      id: existing?.id ?? dto.id?.trim() ?? `reg-${randomUUID()}`,
      regionKey,
      city,
      state,
      sampleAddress: dto.sampleAddress.trim() || `${city} - ${state}`,
      source: existing ? 'database-cache' : dto.source,
      ...(dto.mcpServer?.trim()
        ? { mcpServer: dto.mcpServer.trim() }
        : existing?.mcpServer
          ? { mcpServer: existing.mcpServer }
          : {}),
      generatedAt: existing?.generatedAt ?? now,
      updatedAt: now,
      hitCount: existing ? existing.hitCount + 1 : 1,
      agencies: dto.agencies,
      translations: dto.translations,
    };

    this.recordsByRegion.set(regionKey, record);
    return record;
  }

  generateViaMcp(dto: GenerateMcpRegulationDto): {
    record: CartRegulationRecord;
    fromCache: boolean;
  } {
    const city = dto.city.trim();
    const state = dto.state.trim().toUpperCase();
    const regionKey = dto.regionKey?.trim() || buildRegionKey(city, state);
    const existing = this.recordsByRegion.get(regionKey);
    const now = new Date().toISOString();

    if (existing) {
      const reused: CartRegulationRecord = {
        ...existing,
        updatedAt: now,
        hitCount: existing.hitCount + 1,
      };
      this.recordsByRegion.set(regionKey, reused);
      return { record: reused, fromCache: true };
    }

    const mcpServer = dto.mcpServerUrl?.trim() || DEFAULT_MCP_URL;
    const sampleAddress = dto.address?.trim() || `${city} - ${state}`;
    const locales = dto.locales?.length ? dto.locales : ALL_LOCALES;

    const generated: CartRegulationRecord = {
      id: `reg-${randomUUID()}`,
      regionKey,
      city,
      state,
      sampleAddress,
      source: 'mcp-ai',
      mcpServer,
      generatedAt: now,
      updatedAt: now,
      hitCount: 1,
      agencies: [
        {
          id: `ag-city-${normalizeKeyPart(regionKey)}`,
          name: `Municipal Licensing & Inspection — ${city} (${state})`,
          role: 'Street cart permit and public space occupancy',
          address: `Civic Center / Municipal Hall — ${city} - ${state}`,
          phone: '156',
        },
        {
          id: `ag-health-${normalizeKeyPart(regionKey)}`,
          name: `Municipal Health Surveillance (${state})`,
          role: 'Sanitary license and food handling compliance',
          address: `Health Surveillance Unit — ${city} - ${state}`,
          phone: '156',
        },
      ],
      translations: {
        en: {
          summary: `Street cart compliance guide for ${city}/${state} (reference: ${sampleAddress}; locales: ${locales.join(', ')}). Cached by city and state for future carts without AI calls.`,
          steps: [
            'Verify zoning and sidewalk/street occupancy rules for the target address.',
            'Request the municipal street vendor permit at City Hall.',
            'Obtain municipal Health Surveillance food-handling clearance.',
            'Keep permits, safety gear, and cart ID visible during operation.',
          ],
          requirements: [
            'Operator ID and tax registration (CPF/CNPJ)',
            'Proof of address and cart location details',
            'Food safety and thermal storage compliance',
          ],
          disclaimer:
            'Generated via MCP/AI and stored in the regional cache; verify current local rules before launch.',
        },
        pt: {
          summary: `Guia de regularização para ${city}/${state} (referência: ${sampleAddress}). Salvo por cidade/UF para reuso sem nova chamada de IA.`,
          steps: [
            'Confirmar zoneamento e permissão de uso de solo/calçada para o endereço.',
            'Solicitar licença de funcionamento de ambulante na Prefeitura.',
            'Obter licença/cadastro da Vigilância Sanitária Municipal.',
            'Manter comprovantes, segurança e identificação visíveis no carrinho.',
          ],
          requirements: [
            'Documento de identidade e CPF/CNPJ do responsável',
            'Comprovante de residência e endereço do ponto',
            'Boas práticas sanitárias e acondicionamento térmico',
          ],
          disclaimer:
            'Gerado via MCP/IA e salvo no cache regional; valide as normas locais vigentes antes de operar.',
        },
        es: {
          summary: `Guía de regularización para ${city}/${state} (referencia: ${sampleAddress}). Guardada por ciudad y estado sin repetir IA.`,
          steps: [
            'Verificar zonificación y uso de vía pública para la dirección indicada.',
            'Solicitar el permiso municipal de venta ambulante en el ayuntamiento.',
            'Obtener la habilitación de Vigilancia Sanitaria.',
            'Mantener permisos, seguridad e identificación visibles en el carrito.',
          ],
          requirements: [
            'Identificación y registro fiscal (CPF/CNPJ)',
            'Comprobante de domicilio y punto de operación',
            'Cumplimiento sanitario y conservación térmica',
          ],
          disclaimer:
            'Generado vía MCP/IA y guardado en caché regional; verifica normativas vigentes antes de operar.',
        },
      },
    };

    this.recordsByRegion.set(regionKey, generated);
    return { record: generated, fromCache: false };
  }
}
