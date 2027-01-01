import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Ip,
  Post,
  Query,
} from '@nestjs/common';
import { AuditService } from './audit.service';
import { CreateAuditEventDto, QueryAuditEventsDto } from './dto/audit.dto';

@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  findAll(@Query() query: QueryAuditEventsDto) {
    const data = this.auditService.findAll(query);
    return { data, total: data.length };
  }

  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="wick-audit.csv"')
  exportCsv(@Query() query: QueryAuditEventsDto): string {
    return this.auditService.exportCsv(query);
  }

  @Post()
  create(
    @Body() dto: CreateAuditEventDto,
    @Headers('x-request-id') requestId?: string,
    @Ip() ipAddress?: string,
  ) {
    const meta = {
      ...(requestId ? { requestId } : {}),
      ...(ipAddress ? { ipAddress } : {}),
    };
    const data = this.auditService.record(dto, meta);
    return { data };
  }
}
