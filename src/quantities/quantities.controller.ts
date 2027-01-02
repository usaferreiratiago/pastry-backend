import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  EvaluateQuantityDto,
  ValidateQuantityBatchDto,
} from './dto/quantity.dto';
import { QuantitiesService } from './quantities.service';

@Controller('quantities')
export class QuantitiesController {
  constructor(private readonly quantitiesService: QuantitiesService) {}

  @Post('evaluate')
  @HttpCode(HttpStatus.OK)
  evaluate(@Body() dto: EvaluateQuantityDto) {
    return { data: this.quantitiesService.evaluate(dto) };
  }

  @Post('validate-batch')
  @HttpCode(HttpStatus.OK)
  validateBatch(@Body() dto: ValidateQuantityBatchDto) {
    return { data: this.quantitiesService.validateBatch(dto) };
  }
}
