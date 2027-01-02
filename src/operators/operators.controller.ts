import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  QueryOperatorHomeDto,
  QueryOperatorOrdersDto,
  SeedOperatorOrderDto,
} from './dto/operator.dto';
import { OperatorsService } from './operators.service';

@Controller('operators')
export class OperatorsController {
  constructor(private readonly operatorsService: OperatorsService) {}

  @Get('home')
  getHome(@Query() query: QueryOperatorHomeDto) {
    return { data: this.operatorsService.getHomeSnapshot(query) };
  }

  @Get('orders')
  listOrders(@Query() query: QueryOperatorOrdersDto) {
    const data = this.operatorsService.listOrders(query);
    return { data, total: data.length };
  }

  @Get('orders/:id')
  findOrder(@Param('id') id: string, @Query('location') location?: string) {
    return { data: this.operatorsService.findOrderForLocation(id, location) };
  }

  @Post('orders/fixtures')
  upsertFixture(@Body() dto: SeedOperatorOrderDto) {
    return { data: this.operatorsService.upsertOrderFixture(dto) };
  }

  @Get('supplies')
  listSupplies(@Query('activeOnly') activeOnly?: string) {
    const onlyActive = activeOnly === undefined ? true : activeOnly !== 'false';
    const data = this.operatorsService.listSupplies(onlyActive);
    return { data, total: data.length };
  }

  @Get('updates')
  listUpdates(@Query('location') location?: string) {
    const data = this.operatorsService.listUpdates(location);
    return { data, total: data.length };
  }
}
