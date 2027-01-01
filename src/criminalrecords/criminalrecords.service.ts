import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  BnmpWarrantRecord,
  CheckCpfCriminalRecordDto,
  CriminalRecordCheckRecord,
  QueryCriminalRecordsDto,
} from './dto/criminalrecord.dto';

function onlyDigits(value: string): string {
  return value.replace(/\D+/g, '');
}

function isValidCpf(cpf: string): boolean {
  const digits = onlyDigits(cpf);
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

function maskCpf(digits: string): string {
  return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
}

@Injectable()
export class CriminalRecordsService {
  private readonly recordsByCpf = new Map<string, CriminalRecordCheckRecord>();

  findAll(query: QueryCriminalRecordsDto): CriminalRecordCheckRecord[] {
    const q = query.search?.trim().toLowerCase() ?? '';
    const qDigits = onlyDigits(q);

    return Array.from(this.recordsByCpf.values())
      .filter((rec) => {
        if (!q) return true;
        const matchesDigits = qDigits.length >= 3 && rec.cpf.includes(qDigits);
        const warrantsText = rec.warrants
          .map(
            (w) =>
              `${w.numero} ${w.nome} ${w.situacao} ${w.orgaoExpedidor} ${w.peca}`,
          )
          .join(' ');
        const haystack =
          `${rec.personName} ${rec.cpf} ${rec.cpfMasked} ${rec.protocol ?? ''} ${warrantsText}`.toLowerCase();
        return matchesDigits || haystack.includes(q);
      })
      .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
  }

  findOne(id: string): CriminalRecordCheckRecord {
    const found = Array.from(this.recordsByCpf.values()).find(
      (rec) => rec.id === id,
    );
    if (!found) {
      throw new NotFoundException(
        `Criminal record check '${id}' was not found`,
      );
    }
    return found;
  }

  checkCpf(
    dto: CheckCpfCriminalRecordDto,
    actor?: { id?: string; name?: string },
  ): CriminalRecordCheckRecord {
    const digits = onlyDigits(dto.cpf);
    if (!isValidCpf(digits)) {
      throw new BadRequestException('Invalid Brazilian CPF');
    }

    const existing = this.recordsByCpf.get(digits);
    const now = new Date().toISOString();
    const warrants: BnmpWarrantRecord[] = existing
      ? [...existing.warrants]
      : [];
    const personName =
      dto.personName?.trim() ||
      existing?.personName ||
      `CPF ${maskCpf(digits)}`;
    const notes = dto.notes?.trim() || existing?.notes;

    const record: CriminalRecordCheckRecord = {
      id: existing?.id ?? `crc-${randomUUID()}`,
      cpf: digits,
      cpfMasked: maskCpf(digits),
      personName,
      hasRecords: warrants.length > 0,
      checkedAt: now,
      checkedById: actor?.id?.trim() || 'system',
      checkedByName: actor?.name?.trim() || 'System',
      source: existing?.source ?? 'BNMP / CNJ',
      protocol: existing?.protocol ?? `BNMP-${Date.now()}`,
      ...(notes ? { notes } : {}),
      warrants,
    };

    this.recordsByCpf.set(digits, record);
    return record;
  }
}
