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
import { CentralsService } from './centrals.service';
import {
  ClaimCentralOrderDto,
  DispatchCentralOrderDto,
  QueryCentralQueueDto,
} from './dto/central.dto';

@Controller('centrals')
export class CentralsController {
  constructor(private readonly centralsService: CentralsService) {}

  @Get('queue')
  listQueue(@Query() query: QueryCentralQueueDto) {
    const result = this.centralsService.listQueue(query);
    return {
      data: result.orders,
      total: result.orders.length,
      summary: result.summary,
    };
  }

  @Get('orders/:id')
  findOne(@Param('id') id: string) {
    return { data: this.centralsService.findOne(id) };
  }

  @Post('orders/:id/claim')
  @HttpCode(HttpStatus.OK)
  claimOrder(@Param('id') id: string, @Body() dto: ClaimCentralOrderDto) {
    return { data: this.centralsService.claimOrder(id, dto) };
  }

  @Post('orders/:id/dispatch')
  @HttpCode(HttpStatus.OK)
  dispatchOrder(@Param('id') id: string, @Body() dto: DispatchCentralOrderDto) {
    return { data: this.centralsService.dispatchOrder(id, dto) };
  }
}
