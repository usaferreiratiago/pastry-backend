import { Module } from '@nestjs/common';
import { TrackingTestsController } from './tracking.tests.controller';
import { TrackingTestsService } from './tracking.tests.service';

@Module({
  controllers: [TrackingTestsController],
  providers: [TrackingTestsService],
  exports: [TrackingTestsService],
})
export class TrackingTestsModule {}
