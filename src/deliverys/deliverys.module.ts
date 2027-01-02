import { Module } from '@nestjs/common';
import { DeliverysController } from './deliverys.controller';
import { DeliverysService } from './deliverys.service';

@Module({
  controllers: [DeliverysController],
  providers: [DeliverysService],
  exports: [DeliverysService],
})
export class DeliverysModule {}
