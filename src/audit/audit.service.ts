import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  AuditEventRecord,
  CreateAuditEventDto,
  QueryAuditEventsDto,
} from './dto/audit.dto';

const MAX_IN_MEMORY_EVENTS = 2000;

@Injectable()
export class AuditService {
  private readonly events: AuditEventRecord[] = [];

  record(
    dto: CreateAuditEventDto,
    meta?: { requestId?: string; ipAddress?: string },
  ): AuditEventRecord {
    const entry: AuditEventRecord = {
      id: `aud-${randomUUID()}`,
      timestamp: new Date().toISOString(),
      action: dto.action,
      entity: dto.entity,
      entityId: dto.entityId.trim(),
      entityLabel: dto.entityLabel.trim(),
      actorId: dto.actorId.trim(),
      actorName: dto.actorName.trim(),
      actorRole: dto.actorRole,
      summary: dto.summary.trim(),
      ...(dto.changes?.length ? { changes: dto.changes } : {}),
      ...((dto.requestId ?? meta?.requestId)
        ? { requestId: (dto.requestId ?? meta?.requestId)!.trim() }
        : {}),
      ...((dto.ipAddress ?? meta?.ipAddress)
        ? { ipAddress: (dto.ipAddress ?? meta?.ipAddress)!.trim() }
        : {}),
    };

    this.events.unshift(entry);
    if (this.events.length > MAX_IN_MEMORY_EVENTS) {
      this.events.length = MAX_IN_MEMORY_EVENTS;
    }

    return entry;
  }

  findAll(query: QueryAuditEventsDto): AuditEventRecord[] {
    const q = query.search?.trim().toLowerCase() ?? '';
    const limit = query.limit ?? 200;

    const filtered = this.events.filter((ev) => {
      if (query.action && ev.action !== query.action) return false;
      if (query.entity && ev.entity !== query.entity) return false;
      if (query.actorId && ev.actorId !== query.actorId) return false;
      if (!q) return true;

      const haystack = [
        ev.id,
        ev.actorName,
        ev.actorId,
        ev.entityLabel,
        ev.entityId,
        ev.summary,
        ev.requestId ?? '',
        ev.ipAddress ?? '',
        ev.action,
        ev.entity,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });

    return filtered.slice(0, limit);
  }

  exportCsv(query: QueryAuditEventsDto): string {
    const rows = this.findAll({ ...query, limit: query.limit ?? 1000 });
    const headers = [
      'id',
      'timestamp',
      'action',
      'entity',
      'entityId',
      'entityLabel',
      'actorId',
      'actorName',
      'actorRole',
      'summary',
      'requestId',
      'ipAddress',
    ];
    const escape = (value: string) =>
      `"${value.replace(/\r?\n/g, ' ').replaceAll('"', '""')}"`;

    const lines = rows.map((ev) =>
      [
        ev.id,
        ev.timestamp,
        ev.action,
        ev.entity,
        ev.entityId,
        ev.entityLabel,
        ev.actorId,
        ev.actorName,
        ev.actorRole,
        ev.summary,
        ev.requestId ?? '',
        ev.ipAddress ?? '',
      ]
        .map(escape)
        .join(','),
    );

    return `\uFEFF${[headers.join(','), ...lines].join('\n')}`;
  }
}
