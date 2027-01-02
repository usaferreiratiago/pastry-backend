import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import {
  RecordTimelineEventDto,
  SyncTimelineContextDto,
} from './dto/timeline.dto';
import { TimelinesService } from './timelines.service';

@Controller('timelines')
export class TimelinesController {
  constructor(private readonly timelinesService: TimelinesService) {}

  @Get('orders/:orderId')
  getByOrderId(@Param('orderId') orderId: string) {
    return { data: this.timelinesService.getByOrderId(orderId) };
  }

  @Put('orders/:orderId/context')
  syncContext(
    @Param('orderId') orderId: string,
    @Body() dto: SyncTimelineContextDto,
  ) {
    return { data: this.timelinesService.syncContext(orderId, dto) };
  }

  @Post('orders/:orderId/events')
  @HttpCode(HttpStatus.CREATED)
  recordEvent(
    @Param('orderId') orderId: string,
    @Body() dto: RecordTimelineEventDto,
  ) {
    return { data: this.timelinesService.recordEvent(orderId, dto) };
  }
}
