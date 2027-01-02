import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ComputeDurationDto,
  QueryPortalHomeDto,
  QueryPortalOrdersDto,
  UpsertPortalOrderDto,
} from './dto/operator-portal.dto';
import { OperatorPortalService } from './operator-portal.service';

@Controller('operator-portal')
export class OperatorPortalController {
  constructor(private readonly operatorPortalService: OperatorPortalService) {}

  @Get('home')
  getHome(@Query() query: QueryPortalHomeDto) {
    return { data: this.operatorPortalService.getHome(query) };
  }

  @Get('orders')
  listOrders(@Query() query: QueryPortalOrdersDto) {
    const data = this.operatorPortalService.listOrders(query);
    return { data, total: data.length };
  }

  @Get('orders/:id')
  findOrder(@Param('id') id: string, @Query('local') local?: string) {
    return { data: this.operatorPortalService.findOrderForOperator(id, local) };
  }

  @Put('orders')
  upsertOrder(@Body() dto: UpsertPortalOrderDto) {
    return { data: this.operatorPortalService.upsertOrder(dto) };
  }

  @Get('supplies')
  listSupplies(@Query('activeOnly') activeOnly?: string) {
    const onlyActive = activeOnly === undefined ? true : activeOnly !== 'false';
    const data = this.operatorPortalService.listSupplies(onlyActive);
    return { data, total: data.length };
  }

  @Get('updates')
  listUpdates(
    @Query('local') local?: string,
    @Query('locale') locale?: string,
    @Query('timeZone') timeZone?: string,
  ) {
    const data = this.operatorPortalService.listUpdates(
      local,
      locale,
      timeZone,
    );
    return { data, total: data.length };
  }

  @Post('duration')
  @HttpCode(HttpStatus.OK)
  computeDuration(@Body() dto: ComputeDurationDto) {
    return { data: this.operatorPortalService.computeDuration(dto) };
  }
}
