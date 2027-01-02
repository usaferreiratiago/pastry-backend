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
  CancelTrackingOrderDto,
  ConfirmTrackingReceiptDto,
  UpsertTrackingOrderDto,
} from './dto/tracking.dto';
import { TrackingService } from './tracking.service';

@Controller('tracking')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get('orders/:orderId')
  getOrder(
    @Param('orderId') orderId: string,
    @Query('tenantId') tenantId?: string,
    @Query('local') local?: string,
  ) {
    return {
      data: this.trackingService.getOrder(orderId, { tenantId, local }),
    };
  }

  @Put('orders')
  upsertOrder(@Body() dto: UpsertTrackingOrderDto) {
    return { data: this.trackingService.upsertOrder(dto) };
  }

  @Post('orders/:orderId/confirm-receipt')
  @HttpCode(HttpStatus.OK)
  confirmReceipt(
    @Param('orderId') orderId: string,
    @Body() dto: ConfirmTrackingReceiptDto,
  ) {
    return { data: this.trackingService.confirmReceipt(orderId, dto) };
  }

  @Post('orders/:orderId/cancel')
  @HttpCode(HttpStatus.OK)
  cancelOrder(
    @Param('orderId') orderId: string,
    @Body() dto: CancelTrackingOrderDto,
  ) {
    return { data: this.trackingService.cancelOrder(orderId, dto) };
  }
}
