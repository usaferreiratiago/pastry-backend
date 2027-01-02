import { Module } from '@nestjs/common';
import { QuantitiesController } from './quantities.controller';
import { QuantitiesService } from './quantities.service';

@Module({
  controllers: [QuantitiesController],
  providers: [QuantitiesService],
  exports: [QuantitiesService],
})
export class QuantitiesModule {}
