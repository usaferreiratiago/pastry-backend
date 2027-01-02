import { BadRequestException, Injectable } from '@nestjs/common';
import {
  QUANTITY_MAX,
  type AdjustQuantityControlDto,
  type BulkQuantityControlDto,
  type QuantityControlConfigDto,
  type QuantityControlState,
} from './dto/quantity-control.dto';

function resolveBounds(
  minimum?: number,
  maximum?: number,
): { minimum: number; maximum: number } {
  const min = minimum ?? 1;
  const max = maximum ?? QUANTITY_MAX;

  if (min < 1 || max > QUANTITY_MAX || max < min) {
    throw new BadRequestException(
      `Invalid bounds: minimum (${min}) and maximum (${max}) must satisfy 1 <= minimum <= maximum <= ${QUANTITY_MAX}`,
    );
  }

  return { minimum: min, maximum: max };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

@Injectable()
export class QuantityControlsService {
  computeState(dto: QuantityControlConfigDto, step = 0): QuantityControlState {
    const { minimum, maximum } = resolveBounds(dto.minimum, dto.maximum);
    const rawValue = dto.value ?? String(minimum);
    const parsed = Number(rawValue);
    const base = Number.isFinite(parsed) ? Math.trunc(parsed) : minimum;
    const adjustedValue = clamp(base + Math.trunc(step), minimum, maximum);

    const quickOptions = [minimum, minimum + 1, minimum + 2].filter(
      (n) => n <= maximum,
    );

    const isValid =
      Number.isFinite(parsed) &&
      Number.isInteger(parsed) &&
      parsed >= minimum &&
      parsed <= maximum;

    return {
      ...(dto.supplyId?.trim() ? { supplyId: dto.supplyId.trim() } : {}),
      itemNumber: dto.itemNumber ?? 1,
      minimum,
      maximum,
      rawValue,
      numericValue: parsed,
      adjustedValue,
      valueAsString: String(adjustedValue),
      showAllowedRange: minimum > 1 || maximum < QUANTITY_MAX,
      quickOptions,
      canDecrement: adjustedValue > minimum,
      canIncrement: adjustedValue < maximum,
      isValid,
    };
  }

  adjust(dto: AdjustQuantityControlDto): QuantityControlState {
    return this.computeState(dto, dto.step);
  }

  evaluateBulk(dto: BulkQuantityControlDto): {
    allValid: boolean;
    items: QuantityControlState[];
  } {
    const items = dto.items.map((item, idx) =>
      this.computeState({ ...item, itemNumber: item.itemNumber ?? idx + 1 }, 0),
    );
    return {
      allValid: items.every((item) => item.isValid),
      items,
    };
  }
}
