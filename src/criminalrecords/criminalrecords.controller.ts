import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CriminalRecordsService } from './criminalrecords.service';
import {
  CheckCpfCriminalRecordDto,
  QueryCriminalRecordsDto,
} from './dto/criminalrecord.dto';

@Controller('criminal-records')
export class CriminalRecordsController {
  constructor(
    private readonly criminalRecordsService: CriminalRecordsService,
  ) {}

  @Get()
  findAll(@Query() query: QueryCriminalRecordsDto) {
    const data = this.criminalRecordsService.findAll(query);
    return { data, total: data.length };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return { data: this.criminalRecordsService.findOne(id) };
  }

  @Post('check')
  checkCpf(
    @Body() dto: CheckCpfCriminalRecordDto,
    @Headers('x-actor-id') actorId?: string,
    @Headers('x-actor-name') actorName?: string,
  ) {
    const data = this.criminalRecordsService.checkCpf(dto, {
      ...(actorId ? { id: actorId } : {}),
      ...(actorName ? { name: actorName } : {}),
    });
    return { data };
  }
}
