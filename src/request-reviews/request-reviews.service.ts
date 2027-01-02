import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  CatalogSupplyDto,
  PreviewRequestReviewDto,
  RequestReviewPreview,
  ReviewedSupplyItem,
  SubmitRequestReviewDto,
  SubmittedRequestReviewRecord,
} from './dto/request-review.dto';

@Injectable()
export class RequestReviewsService {
  private readonly submitted = new Map<string, SubmittedRequestReviewRecord>();
  private readonly idempotencyStore = new Map<
    string,
    SubmittedRequestReviewRecord
  >();
  private sequence = 2000;

  private buildPreview(dto: PreviewRequestReviewDto): RequestReviewPreview {
    const catalogMap = new Map<string, CatalogSupplyDto>();
    for (const supply of dto.catalog ?? []) {
      catalogMap.set(supply.id.trim(), supply);
    }

    const items: ReviewedSupplyItem[] = dto.itens.map((item) => {
      const id = item.insumoId.trim();
      const supply = catalogMap.get(id);
      const available = Boolean(supply && supply.active !== false);

      return {
        insumoId: id,
        quantidade: item.quantidade,
        available,
        ...(supply ? { name: supply.nome, unit: supply.unidadeMedida } : {}),
      };
    });

    const prioridade = dto.prioridade ?? 'normal';
    const address = dto.endereco?.trim();
    const note = dto.observacao?.trim();

    return {
      local: dto.local.trim(),
      ...(address ? { endereco: address } : {}),
      solicitante: dto.solicitante.trim(),
      prioridade,
      stockLabel: prioridade === 'urgente' ? 'out_of_stock' : 'running_low',
      ...(note ? { observacao: note } : {}),
      items,
      canSend: items.length > 0 && items.every((item) => item.available),
    };
  }

  preview(dto: PreviewRequestReviewDto): RequestReviewPreview {
    return this.buildPreview(dto);
  }

  submit(dto: SubmitRequestReviewDto): {
    record: SubmittedRequestReviewRecord;
    replayed: boolean;
  } {
    const idempotencyKey = dto.idempotencyKey?.trim();
    if (idempotencyKey) {
      const cached = this.idempotencyStore.get(idempotencyKey);
      if (cached) {
        return { record: cached, replayed: true };
      }
    }

    const preview = this.buildPreview(dto);
    if (dto.catalog?.length && !preview.canSend) {
      throw new BadRequestException(
        'One or more requested supplies are unavailable in the catalog',
      );
    }

    this.sequence += 1;
    const record: SubmittedRequestReviewRecord = {
      ...preview,
      id: `req-${randomUUID()}`,
      code: `REP-${this.sequence}`,
      status: 'solicitada',
      createdAt: new Date().toISOString(),
    };

    this.submitted.set(record.id, record);
    if (idempotencyKey) {
      this.idempotencyStore.set(idempotencyKey, record);
    }

    return { record, replayed: false };
  }

  listSubmitted(): SubmittedRequestReviewRecord[] {
    return Array.from(this.submitted.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }
}
