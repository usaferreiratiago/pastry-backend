import { Module } from '@nestjs/common';
import { InformationCartsController } from './informationcarts.controller';
import { InformationCartsService } from './informationcarts.service';

@Module({
  controllers: [InformationCartsController],
  providers: [InformationCartsService],
  exports: [InformationCartsService],
})
export class InformationCartsModule {}
