import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import type {
  CreateMemberDto,
  MemberRecord,
  QueryMembersDto,
  TaxIdCountry,
  UpdateMemberDto,
} from './dto/member.dto';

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

function isValidSsn(value: string): boolean {
  const digits = onlyDigits(value);
  return digits.length === 9 && !/^(\d)\1{8}$/.test(digits);
}

function formatSsn(value: string): string {
  const d = onlyDigits(value).slice(0, 9);
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

function generateInviteCode(): string {
  return randomBytes(4).toString('hex').toUpperCase();
}

@Injectable()
export class MembersService {
  private readonly members = new Map<string, MemberRecord>();

  findAll(query: QueryMembersDto): MemberRecord[] {
    const q = query.search?.trim().toLowerCase() ?? '';
    return Array.from(this.members.values())
      .filter((member) => {
        if (query.role && member.role !== query.role) return false;
        if (query.status && member.status !== query.status) return false;
        if (!q) return true;

        const haystack = [
          member.fullName,
          member.email,
          member.role,
          member.status,
          member.cpf,
          member.ssn,
          member.pixKey,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  findOne(id: string): MemberRecord {
    const member = this.members.get(id);
    if (!member) {
      throw new NotFoundException(`Member '${id}' was not found`);
    }
    return member;
  }

  create(dto: CreateMemberDto): MemberRecord {
    const email = dto.email.trim().toLowerCase();
    const duplicate = Array.from(this.members.values()).some(
      (m) => m.email.toLowerCase() === email,
    );
    if (duplicate) {
      throw new ConflictException(
        `A member with email '${email}' already exists`,
      );
    }

    const taxIdCountry: TaxIdCountry =
      dto.taxIdCountry ?? (dto.ssn && !dto.cpf ? 'OTHER' : 'BR');
    const isBrazil = taxIdCountry === 'BR';

    const cpfRaw = dto.cpf ?? '';
    const ssnRaw = dto.ssn ?? '';

    if (isBrazil && !isValidCpf(cpfRaw)) {
      throw new BadRequestException('A valid Brazilian CPF is required');
    }
    if (!isBrazil && !isValidSsn(ssnRaw)) {
      throw new BadRequestException(
        'A valid Social Security Number is required',
      );
    }

    const role = dto.role;
    const locationIds =
      role === 'operator'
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
    const record: MemberRecord = {
      id: `mem-${randomUUID()}`,
      fullName: dto.fullName.trim(),
      email,
      role,
      status: dto.status ?? 'INVITED',
      locationIds,
      taxIdCountry,
      cpf: isBrazil ? formatCpf(cpfRaw) : '',
      ssn: !isBrazil ? formatSsn(ssnRaw) : '',
      pixKey: isBrazil ? (dto.pixKey ?? '').trim() : '',
      avatarUrl: (dto.avatarUrl ?? '').trim(),
      inviteCode: generateInviteCode(),
      createdAt: now,
      updatedAt: now,
    };

    this.members.set(record.id, record);
    return record;
  }

  update(id: string, dto: UpdateMemberDto): MemberRecord {
    const existing = this.findOne(id);

    const role = dto.role ?? existing.role;
    const taxIdCountry: TaxIdCountry =
      dto.taxIdCountry ?? existing.taxIdCountry;
    const isBrazil = taxIdCountry === 'BR';

    const cpfRaw = dto.cpf !== undefined ? dto.cpf : existing.cpf;
    const ssnRaw = dto.ssn !== undefined ? dto.ssn : existing.ssn;

    if (isBrazil && !isValidCpf(cpfRaw)) {
      throw new BadRequestException('A valid Brazilian CPF is required');
    }
    if (!isBrazil && !isValidSsn(ssnRaw)) {
      throw new BadRequestException(
        'A valid Social Security Number is required',
      );
    }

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

    const updated: MemberRecord = {
      ...existing,
      fullName:
        dto.fullName !== undefined ? dto.fullName.trim() : existing.fullName,
      role,
      status: dto.status ?? existing.status,
      locationIds,
      taxIdCountry,
      cpf: isBrazil ? formatCpf(cpfRaw) : '',
      ssn: !isBrazil ? formatSsn(ssnRaw) : '',
      pixKey: isBrazil
        ? dto.pixKey !== undefined
          ? dto.pixKey.trim()
          : existing.pixKey
        : '',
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
