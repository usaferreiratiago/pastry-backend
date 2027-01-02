import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { DeliverysService } from './deliverys.service';
import {
  ConfirmDeliveryReceiptDto,
  CreateDeliveryDto,
  QueryDeliveriesDto,
} from './dto/delivery.dto';

@Controller('deliverys')
export class DeliverysController {
  constructor(private readonly deliverysService: DeliverysService) {}

  @Get()
  findAll(@Query() query: QueryDeliveriesDto) {
    const data = this.deliverysService.findAll(query);
    return { data, total: data.length };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return { data: this.deliverysService.findOne(id) };
  }

  @Post()
  create(@Body() dto: CreateDeliveryDto) {
    return { data: this.deliverysService.create(dto) };
  }

  @Post(':id/receipt')
  @HttpCode(HttpStatus.OK)
  confirmReceipt(
    @Param('id') id: string,
    @Body() dto: ConfirmDeliveryReceiptDto,
  ) {
    return { data: this.deliverysService.confirmReceipt(id, dto) };
  }
}
