import { Module } from '@nestjs/common';
import { CentralsController } from './centrals.controller';
import { CentralsService } from './centrals.service';

@Module({
  controllers: [CentralsController],
  providers: [CentralsService],
  exports: [CentralsService],
})
export class CentralsModule {}
