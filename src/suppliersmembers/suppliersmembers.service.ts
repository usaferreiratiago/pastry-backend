import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import type {
  CreateSupplierMemberDto,
  QuerySupplierMembersDto,
  SupplierMemberRecord,
  UpdateSupplierMemberDto,
} from './dto/suppliermember.dto';

function onlyDigits(value: string): string {
  return value.replace(/\D+/g, '');
}

function isValidCpf(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += Number(digits[i]) * (10 - i);
  let rem = (sum * 10) % 11;
  if (rem === 10) rem = 0;
  if (rem !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i += 1) sum += Number(digits[i]) * (11 - i);
  rem = (sum * 10) % 11;
  if (rem === 10) rem = 0;
  return rem === Number(digits[10]);
}

function formatCpf(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function normalizeCnpjAlnum(value: string): string {
  return value
    .replace(/[^A-Za-z0-9]+/g, '')
    .toUpperCase()
    .slice(0, 14);
}

function formatCnpjAlnum(value: string): string {
  const chars = normalizeCnpjAlnum(value);
  return chars
    .replace(/^([A-Z0-9]{2})([A-Z0-9])/, '$1.$2')
    .replace(/^([A-Z0-9]{2})\.([A-Z0-9]{3})([A-Z0-9])/, '$1.$2.$3')
    .replace(/\.([A-Z0-9]{3})([A-Z0-9])/, '.$1/$2')
    .replace(/([A-Z0-9]{4})([A-Z0-9]{1,2})$/, '$1-$2');
}

function charToCnpjValue(ch: string): number {
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) return code - 48;
  return code - 55;
}

function isValidCnpjAlnum(value: string): boolean {
  const chars = normalizeCnpjAlnum(value);
  if (chars.length !== 14 || /^([A-Z0-9])\1{13}$/.test(chars)) return false;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  if (/^\d{14}$/.test(chars)) {
    const calcNum = (base: string, weights: number[]) => {
      let sum = 0;
      for (let i = 0; i < weights.length; i += 1) {
        sum += Number(base[i]) * weights[i];
      }
      const mod = sum % 11;
      return mod < 2 ? 0 : 11 - mod;
    };
    const d1 = calcNum(chars.slice(0, 12), weights1);
    if (d1 !== Number(chars[12])) return false;
    const d2 = calcNum(chars.slice(0, 13), weights2);
    return d2 === Number(chars[13]);
  }

  const calcAlnum = (base: string, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i += 1) {
      sum += charToCnpjValue(base[i]) * weights[i];
    }
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  const d1 = calcAlnum(chars.slice(0, 12), weights1);
  if (d1 !== charToCnpjValue(chars[12])) return false;
  const d2 = calcAlnum(chars.slice(0, 13), weights2);
  return d2 === charToCnpjValue(chars[13]);
}

function formatPhone(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function generateInviteCode(): string {
  return randomBytes(4).toString('hex').toUpperCase();
}

@Injectable()
export class SuppliersMembersService {
  private readonly members = new Map<string, SupplierMemberRecord>();

  findAll(query: QuerySupplierMembersDto): SupplierMemberRecord[] {
    const q = query.search?.trim().toLowerCase() ?? '';
    const supplierFilter = query.supplierId?.trim() ?? '';

    return Array.from(this.members.values())
      .filter((member) => {
        if (supplierFilter && member.supplierId !== supplierFilter)
          return false;
        if (query.role && member.role !== query.role) return false;
        if (query.status && member.status !== query.status) return false;
        if (!q) return true;

        const haystack = [
          member.fullName,
          member.email,
          member.supplierId,
          member.role,
          member.status,
          member.cpf,
          member.cnpj,
          member.phone,
          member.pixKey,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  findOne(id: string): SupplierMemberRecord {
    const member = this.members.get(id);
    if (!member) {
      throw new NotFoundException(`Supplier member '${id}' was not found`);
    }
    return member;
  }

  create(dto: CreateSupplierMemberDto): SupplierMemberRecord {
    const email = dto.email.trim().toLowerCase();
    const duplicate = Array.from(this.members.values()).some(
      (m) => m.email.toLowerCase() === email,
    );
    if (duplicate) {
      throw new ConflictException(
        `A supplier member with email '${email}' already exists`,
      );
    }

    if (!isValidCpf(dto.cpf)) {
      throw new BadRequestException('A valid Brazilian CPF is required');
    }

    const cnpjCode = normalizeCnpjAlnum(dto.cnpj ?? '');
    if (cnpjCode && !isValidCnpjAlnum(cnpjCode)) {
      throw new BadRequestException('Invalid CNPJ (letters and numbers)');
    }

    const locationIds =
      dto.role === 'operator'
        ? Array.from(
            new Set(
              (dto.locationIds ?? []).map((id) => id.trim()).filter(Boolean),
            ),
          )
        : [];

    if (locationIds.length > 100) {
      throw new BadRequestException('Select up to 100 carts');
    }

    const now = new Date().toISOString();
    const record: SupplierMemberRecord = {
      id: `sup-mem-${randomUUID()}`,
      supplierId: (dto.supplierId ?? '').trim(),
      fullName: dto.fullName.trim(),
      email,
      role: dto.role,
      status: dto.status ?? 'INVITED',
      locationIds,
      cpf: formatCpf(dto.cpf),
      cnpj: cnpjCode ? formatCnpjAlnum(cnpjCode) : '',
      phone: formatPhone(dto.phone ?? ''),
      pixKey: (dto.pixKey ?? '').trim(),
      notes: (dto.notes ?? '').trim(),
      avatarUrl: (dto.avatarUrl ?? '').trim(),
      inviteCode: generateInviteCode(),
      createdAt: now,
      updatedAt: now,
    };

    this.members.set(record.id, record);
    return record;
  }

  update(id: string, dto: UpdateSupplierMemberDto): SupplierMemberRecord {
    const existing = this.findOne(id);

    const cpfSource = dto.cpf !== undefined ? dto.cpf : existing.cpf;
    if (!isValidCpf(cpfSource)) {
      throw new BadRequestException('A valid Brazilian CPF is required');
    }

    const cnpjSource = dto.cnpj !== undefined ? dto.cnpj : existing.cnpj;
    const cnpjCode = normalizeCnpjAlnum(cnpjSource);
    if (cnpjCode && !isValidCnpjAlnum(cnpjCode)) {
      throw new BadRequestException('Invalid CNPJ (letters and numbers)');
    }

    const role = dto.role ?? existing.role;
    const locationIds =
      role === 'operator'
        ? dto.locationIds !== undefined
          ? Array.from(
              new Set(
                dto.locationIds.map((item) => item.trim()).filter(Boolean),
              ),
            )
          : existing.locationIds
        : [];

    if (locationIds.length > 100) {
      throw new BadRequestException('Select up to 100 carts');
    }

    const updated: SupplierMemberRecord = {
      ...existing,
      supplierId:
        dto.supplierId !== undefined
          ? dto.supplierId.trim()
          : existing.supplierId,
      fullName:
        dto.fullName !== undefined ? dto.fullName.trim() : existing.fullName,
      role,
      status: dto.status ?? existing.status,
      locationIds,
      cpf: formatCpf(cpfSource),
      cnpj: cnpjCode ? formatCnpjAlnum(cnpjCode) : '',
      phone: dto.phone !== undefined ? formatPhone(dto.phone) : existing.phone,
      pixKey: dto.pixKey !== undefined ? dto.pixKey.trim() : existing.pixKey,
      notes: dto.notes !== undefined ? dto.notes.trim() : existing.notes,
      avatarUrl:
        dto.avatarUrl !== undefined ? dto.avatarUrl.trim() : existing.avatarUrl,
      updatedAt: new Date().toISOString(),
    };

    this.members.set(id, updated);
    return updated;
  }

  remove(id: string): { deleted: boolean; id: string } {
    this.findOne(id);
    this.members.delete(id);
    return { deleted: true, id };
  }
}
