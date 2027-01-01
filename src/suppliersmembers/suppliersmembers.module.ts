import { Module } from '@nestjs/common';
import { SuppliersMembersController } from './suppliersmembers.controller';
import { SuppliersMembersService } from './suppliersmembers.service';

@Module({
  controllers: [SuppliersMembersController],
  providers: [SuppliersMembersService],
  exports: [SuppliersMembersService],
})
export class SuppliersMembersModule {}
