import { Module } from '@nestjs/common';
import { QuantityControlsController } from './quantity-controls.controller';
import { QuantityControlsService } from './quantity-controls.service';

@Module({
  controllers: [QuantityControlsController],
  providers: [QuantityControlsService],
  exports: [QuantityControlsService],
})
export class QuantityControlsModule {}
