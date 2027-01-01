import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ClaimOrderDto,
  CreateOrderDto,
  DispatchOrderDto,
  QueryOrdersDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  findAll(@Query() query: QueryOrdersDto) {
    const data = this.ordersService.findAll(query);
    return { data, total: data.length };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return { data: this.ordersService.findOne(id) };
  }

  @Post()
  create(@Body() dto: CreateOrderDto) {
    return { data: this.ordersService.create(dto) };
  }

  @Post(':id/claim')
  @HttpCode(HttpStatus.OK)
  claim(@Param('id') id: string, @Body() dto: ClaimOrderDto) {
    return { data: this.ordersService.claim(id, dto) };
  }

  @Post(':id/dispatch')
  @HttpCode(HttpStatus.OK)
  dispatch(@Param('id') id: string, @Body() dto: DispatchOrderDto) {
    return { data: this.ordersService.dispatch(id, dto) };
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    return { data: this.ordersService.updateStatus(id, dto) };
  }
}
