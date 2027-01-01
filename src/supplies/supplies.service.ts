import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  CreateSupplyDto,
  QuerySuppliesDto,
  SupplyRecord,
  UpdateSupplyDto,
} from './dto/supplie.dto';

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function defaultIconForName(name: string): string {
  const normalized = normalizeSearch(name);
  if (normalized.includes('coco')) return '/wick/coconut.svg';
  if (normalized.includes('dough') || normalized.includes('massa')) {
    return '/wick/dough.svg';
  }
  if (normalized.includes('pastel')) return '/wick/pastel.svg';
  if (normalized.includes('oil') || normalized.includes('oleo')) {
    return '/wick/oil.svg';
  }
  if (normalized.includes('ice') || normalized.includes('gelo')) {
    return '/wick/ice.svg';
  }
  if (normalized.includes('water') || normalized.includes('agua')) {
    return '/wick/water.svg';
  }
  return '/wick/box.svg';
}

function assertQuantityBounds(minQuantity: number, maxQuantity: number): void {
  if (
    !Number.isInteger(minQuantity) ||
    !Number.isInteger(maxQuantity) ||
    minQuantity < 1 ||
    maxQuantity > 999 ||
    maxQuantity < minQuantity
  ) {
    throw new BadRequestException(
      'Invalid order limits: use integers from 1 to 999 with maxQuantity >= minQuantity',
    );
  }
}

@Injectable()
export class SuppliesService {
  private readonly supplies = new Map<string, SupplyRecord>();

  findAll(query: QuerySuppliesDto): SupplyRecord[] {
    const q = query.search ? normalizeSearch(query.search) : '';
    const tokens = q ? q.split(' ').filter(Boolean) : [];

    return Array.from(this.supplies.values())
      .filter((supply) => {
        if (
          typeof query.active === 'boolean' &&
          supply.active !== query.active
        ) {
          return false;
        }
        if (!tokens.length) return true;

        const haystack = normalizeSearch(
          [supply.name, supply.packaging, supply.content].join(' '),
        );
        const compact = haystack.replace(/\s+/g, '');
        return tokens.every(
          (token) => haystack.includes(token) || compact.includes(token),
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  findOne(id: string): SupplyRecord {
    const supply = this.supplies.get(id);
    if (!supply) {
      throw new NotFoundException(`Supply '${id}' was not found`);
    }
    return supply;
  }

  create(dto: CreateSupplyDto): SupplyRecord {
    assertQuantityBounds(dto.minQuantity, dto.maxQuantity);

    const now = new Date().toISOString();
    const name = dto.name.trim();
    const record: SupplyRecord = {
      id: `sup-${randomUUID()}`,
      name,
      packaging: dto.packaging.trim(),
      content: dto.content.trim(),
      minQuantity: dto.minQuantity,
      maxQuantity: dto.maxQuantity,
      active: dto.active ?? true,
      icon: dto.icon?.trim() || defaultIconForName(name),
      createdAt: now,
      updatedAt: now,
    };

    this.supplies.set(record.id, record);
    return record;
  }

  update(id: string, dto: UpdateSupplyDto): SupplyRecord {
    const existing = this.findOne(id);

    const minQuantity = dto.minQuantity ?? existing.minQuantity;
    const maxQuantity = dto.maxQuantity ?? existing.maxQuantity;
    assertQuantityBounds(minQuantity, maxQuantity);

    const name = dto.name !== undefined ? dto.name.trim() : existing.name;
    const updated: SupplyRecord = {
      ...existing,
      name,
      packaging:
        dto.packaging !== undefined ? dto.packaging.trim() : existing.packaging,
      content:
        dto.content !== undefined ? dto.content.trim() : existing.content,
      minQuantity,
      maxQuantity,
      active: dto.active !== undefined ? dto.active : existing.active,
      icon:
        dto.icon !== undefined
          ? dto.icon.trim() || defaultIconForName(name)
          : existing.icon,
      updatedAt: new Date().toISOString(),
    };

    this.supplies.set(id, updated);
    return updated;
  }

  remove(id: string): { deleted: boolean; id: string } {
    this.findOne(id);
    this.supplies.delete(id);
    return { deleted: true, id };
  }
}
