import { Module } from '@nestjs/common';
import { OperatorPortalController } from './operator-portal.controller';
import { OperatorPortalService } from './operator-portal.service';

@Module({
  controllers: [OperatorPortalController],
  providers: [OperatorPortalService],
  exports: [OperatorPortalService],
})
export class OperatorPortalModule {}
