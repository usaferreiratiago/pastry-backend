import { Module } from '@nestjs/common';
import { RequestReviewsController } from './request-reviews.controller';
import { RequestReviewsService } from './request-reviews.service';

@Module({
  controllers: [RequestReviewsController],
  providers: [RequestReviewsService],
  exports: [RequestReviewsService],
})
export class RequestReviewsModule {}
