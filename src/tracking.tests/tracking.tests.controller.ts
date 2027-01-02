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
import {
  CancelTrackingOrderDto,
  ConfirmTrackingReceiptDto,
  SimulateTrackingUpdateDto,
} from './dto/tracking.test.dto';
import { TrackingTestsService } from './tracking.tests.service';

@Controller('tracking-tests')
export class TrackingTestsController {
  constructor(private readonly trackingTestsService: TrackingTestsService) {}

  @Get('fixtures')
  listFixtures() {
    const data = this.trackingTestsService.listFixtures();
    return { data, total: data.length };
  }

  @Get('fixtures/:id')
  getFixture(@Param('id') id: string) {
    return { data: this.trackingTestsService.getFixture(id) };
  }

  @Post('fixtures/reset')
  @HttpCode(HttpStatus.OK)
  resetFixtures() {
    const data = this.trackingTestsService.resetFixtures();
    return { data, total: data.length };
  }

  @Post('fixtures/simulate')
  @HttpCode(HttpStatus.OK)
  simulateUpdate(@Body() dto: SimulateTrackingUpdateDto) {
    return { data: this.trackingTestsService.simulateUpdate(dto) };
  }

  @Post('confirm-receipt')
  @HttpCode(HttpStatus.OK)
  confirmReceipt(@Body() dto: ConfirmTrackingReceiptDto) {
    return { data: this.trackingTestsService.confirmReceipt(dto) };
  }

  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  cancelOrder(@Body() dto: CancelTrackingOrderDto) {
    return { data: this.trackingTestsService.cancelOrder(dto) };
  }

  @Post('run')
  @HttpCode(HttpStatus.OK)
  runSuite(@Query('demoMode') demoMode?: string) {
    const isDemo = demoMode === undefined ? true : demoMode !== 'false';
    return { data: this.trackingTestsService.runSuite(isDemo) };
  }
}
