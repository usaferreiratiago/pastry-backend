import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CreateReceiptDto, QueryReceiptsDto } from './dto/receipt.dto';
import { ReceiptsService } from './receipts.service';

@Controller('receipts')
export class ReceiptsController {
  constructor(private readonly receiptsService: ReceiptsService) {}

  @Get()
  findAll(@Query() query: QueryReceiptsDto) {
    const data = this.receiptsService.findAll(query);
    return { data, total: data.length };
  }

  @Get('order/:orderId')
  findByOrderId(@Param('orderId') orderId: string) {
    return { data: this.receiptsService.findByOrderId(orderId) };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return { data: this.receiptsService.findOne(id) };
  }

  @Post()
  create(@Body() dto: CreateReceiptDto) {
    return { data: this.receiptsService.create(dto) };
  }
}
