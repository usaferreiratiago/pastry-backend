import { Module } from '@nestjs/common';
import { CriminalRecordsController } from './criminalrecords.controller';
import { CriminalRecordsService } from './criminalrecords.service';

@Module({
  controllers: [CriminalRecordsController],
  providers: [CriminalRecordsService],
  exports: [CriminalRecordsService],
})
export class CriminalRecordsModule {}
