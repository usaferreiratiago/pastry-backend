import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  AdjustQuantityControlDto,
  BulkQuantityControlDto,
  QuantityControlConfigDto,
} from './dto/quantity-control.dto';
import { QuantityControlsService } from './quantity-controls.service';

@Controller('quantity-controls')
export class QuantityControlsController {
  constructor(
    private readonly quantityControlsService: QuantityControlsService,
  ) {}

  @Post('state')
  @HttpCode(HttpStatus.OK)
  getState(@Body() dto: QuantityControlConfigDto) {
    return { data: this.quantityControlsService.computeState(dto, 0) };
  }

  @Post('adjust')
  @HttpCode(HttpStatus.OK)
  adjust(@Body() dto: AdjustQuantityControlDto) {
    return { data: this.quantityControlsService.adjust(dto) };
  }

  @Post('bulk-state')
  @HttpCode(HttpStatus.OK)
  evaluateBulk(@Body() dto: BulkQuantityControlDto) {
    return { data: this.quantityControlsService.evaluateBulk(dto) };
  }
}
