import { Module } from '@nestjs/common';
import { CentralDispatchController } from './central-dispatch.controller';
import { CentralDispatchService } from './central-dispatch.service';

@Module({
  controllers: [CentralDispatchController],
  providers: [CentralDispatchService],
  exports: [CentralDispatchService],
})
export class CentralDispatchModule {}
