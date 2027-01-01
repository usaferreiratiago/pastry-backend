import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  CartRecord,
  CreateCartDto,
  QueryCartsDto,
  UpdateCartDto,
} from './dto/cart.dto';

const BRAZIL_UFS = new Set([
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
]);

function normalizeState(
  explicitState: string | undefined,
  city: string,
): string {
  const source = (explicitState ?? city).trim();
  if (!source) return '';

  const ufMatch = /(?:^|[\s,/\-–—(])([A-Za-z]{2})(?:$|[\s,/\-–—)])/.exec(
    source,
  );
  if (ufMatch?.[1]) {
    const candidate = ufMatch[1].toUpperCase();
    if (BRAZIL_UFS.has(candidate)) return candidate;
  }

  if (/^[A-Za-z]{2}$/.test(source)) {
    return source.toUpperCase();
  }

  return explicitState ? explicitState.trim().toUpperCase() : '';
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

@Injectable()
export class CartsService {
  private readonly carts = new Map<string, CartRecord>();

  findAll(query: QueryCartsDto): CartRecord[] {
    const stateFilter = query.state?.trim().toUpperCase() ?? '';
    const q = query.search ? normalizeText(query.search) : '';

    return Array.from(this.carts.values())
      .filter((cart) => {
        if (typeof query.active === 'boolean' && cart.active !== query.active) {
          return false;
        }
        if (stateFilter && cart.state.toUpperCase() !== stateFilter) {
          return false;
        }
        if (!q) return true;

        const haystack = normalizeText(
          [
            cart.code,
            cart.name,
            cart.street,
            cart.number,
            cart.district,
            cart.city,
            cart.state,
            cart.reference,
          ].join(' '),
        );
        return haystack.includes(q);
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  findOne(id: string): CartRecord {
    const cart = this.carts.get(id);
    if (!cart) {
      throw new NotFoundException(`Cart '${id}' was not found`);
    }
    return cart;
  }

  create(dto: CreateCartDto): CartRecord {
    const code = dto.code.trim();
    const duplicate = Array.from(this.carts.values()).some(
      (c) => c.code.toLowerCase() === code.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictException(`Cart code '${code}' is already in use`);
    }

    const now = new Date().toISOString();
    const city = dto.city.trim();
    const record: CartRecord = {
      id: `cart-${randomUUID()}`,
      code,
      name: dto.name.trim(),
      street: dto.street.trim(),
      number: dto.number.trim(),
      district: dto.district.trim(),
      city,
      state: normalizeState(dto.state, city),
      reference: (dto.reference ?? '').trim(),
      active: dto.active ?? true,
      createdAt: now,
      updatedAt: now,
    };

    this.carts.set(record.id, record);
    return record;
  }

  update(id: string, dto: UpdateCartDto): CartRecord {
    const existing = this.findOne(id);

    if (dto.code !== undefined) {
      const nextCode = dto.code.trim();
      const duplicate = Array.from(this.carts.values()).some(
        (c) => c.id !== id && c.code.toLowerCase() === nextCode.toLowerCase(),
      );
      if (duplicate) {
        throw new ConflictException(
          `Cart code '${nextCode}' is already in use`,
        );
      }
    }

    const nextCity = dto.city !== undefined ? dto.city.trim() : existing.city;
    const nextState =
      dto.state !== undefined
        ? normalizeState(dto.state, nextCity)
        : dto.city !== undefined
          ? normalizeState(existing.state, nextCity)
          : existing.state;

    const updated: CartRecord = {
      ...existing,
      code: dto.code !== undefined ? dto.code.trim() : existing.code,
      name: dto.name !== undefined ? dto.name.trim() : existing.name,
      street: dto.street !== undefined ? dto.street.trim() : existing.street,
      number: dto.number !== undefined ? dto.number.trim() : existing.number,
      district:
        dto.district !== undefined ? dto.district.trim() : existing.district,
      city: nextCity,
      state: nextState,
      reference:
        dto.reference !== undefined ? dto.reference.trim() : existing.reference,
      active: dto.active !== undefined ? dto.active : existing.active,
      updatedAt: new Date().toISOString(),
    };

    this.carts.set(id, updated);
    return updated;
  }

  remove(id: string, hasOpenOrders = false): { deleted: boolean; id: string } {
    this.findOne(id);
    if (hasOpenOrders) {
      throw new BadRequestException(
        'Finish open requests before removing this cart',
      );
    }
    this.carts.delete(id);
    return { deleted: true, id };
  }
}
