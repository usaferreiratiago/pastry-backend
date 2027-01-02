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
import { CentralDispatchService } from './central-dispatch.service';
import {
  ClaimDispatchOrderDto,
  DispatchOrderDto,
  QueryDispatchQueueDto,
} from './dto/central-dispatch.dto';

@Controller('central-dispatch')
export class CentralDispatchController {
  constructor(
    private readonly centralDispatchService: CentralDispatchService,
  ) {}

  @Get('queue')
  getQueue(@Query() query: QueryDispatchQueueDto) {
    const result = this.centralDispatchService.getQueue(query);
    return {
      data: result.orders,
      total: result.orders.length,
      metrics: result.metrics,
      locations: result.locations,
    };
  }

  @Get('orders/:id')
  findOne(@Param('id') id: string) {
    return { data: this.centralDispatchService.findOne(id) };
  }

  @Get('orders/:id/receipt')
  getReceipt(@Param('id') id: string) {
    return { data: this.centralDispatchService.getReceipt(id) };
  }

  @Post('orders/:id/claim')
  @HttpCode(HttpStatus.OK)
  claim(@Param('id') id: string, @Body() dto: ClaimDispatchOrderDto) {
    return { data: this.centralDispatchService.claim(id, dto) };
  }

  @Post('orders/:id/dispatch')
  @HttpCode(HttpStatus.OK)
  dispatch(@Param('id') id: string, @Body() dto: DispatchOrderDto) {
    return { data: this.centralDispatchService.dispatch(id, dto) };
  }
}
