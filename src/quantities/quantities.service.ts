import { BadRequestException, Injectable } from '@nestjs/common';
import {
  MAX_ORDER_QUANTITY,
  type EvaluateQuantityDto,
  type QuantityBatchValidationResult,
  type QuantityEvaluationResult,
  type ValidateQuantityBatchDto,
} from './dto/quantity.dto';

function resolveBounds(
  minimum?: number,
  maximum?: number,
): { minimum: number; maximum: number } {
  const min = minimum ?? 1;
  const max = maximum ?? MAX_ORDER_QUANTITY;

  if (min < 1 || max > MAX_ORDER_QUANTITY || max < min) {
    throw new BadRequestException(
      `Invalid quantity bounds: minimum (${min}) and maximum (${max}) must satisfy 1 <= min <= max <= ${MAX_ORDER_QUANTITY}`,
    );
  }

  return { minimum: min, maximum: max };
}

function buildQuickOptions(minimum: number, maximum: number): number[] {
  return [minimum, minimum + 1, minimum + 2].filter((n) => n <= maximum);
}

@Injectable()
export class QuantitiesService {
  evaluate(dto: EvaluateQuantityDto): QuantityEvaluationResult {
    const { minimum, maximum } = resolveBounds(dto.minimum, dto.maximum);
    const quickOptions = buildQuickOptions(minimum, maximum);

    const base = Number.isFinite(dto.value) ? Math.trunc(dto.value) : minimum;
    const step = dto.step ?? 0;
    const rawTarget = base + step;
    const adjustedValue = Math.min(maximum, Math.max(minimum, rawTarget));

    const outOfRange =
      !Number.isInteger(dto.value) ||
      dto.value < minimum ||
      dto.value > maximum;

    return {
      ...(dto.supplyId?.trim() ? { supplyId: dto.supplyId.trim() } : {}),
      minimum,
      maximum,
      requestedValue: dto.value,
      adjustedValue,
      quickOptions,
      canDecrement: adjustedValue > minimum,
      canIncrement: adjustedValue < maximum,
      valid: !outOfRange,
      ...(outOfRange
        ? {
            error: `Quantity must be a whole number between ${minimum} and ${maximum}`,
          }
        : {}),
    };
  }

  validateBatch(dto: ValidateQuantityBatchDto): QuantityBatchValidationResult {
    const items = dto.items.map((item) => {
      const evaluated = this.evaluate({
        supplyId: item.supplyId,
        minimum: item.minimum,
        maximum: item.maximum,
        value: item.quantity,
        step: 0,
      });

      return {
        ...evaluated,
        supplyId: item.supplyId.trim(),
      };
    });

    return {
      valid: items.every((item) => item.valid),
      items,
    };
  }
}
