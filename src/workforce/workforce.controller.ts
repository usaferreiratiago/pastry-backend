import { Body, Controller, Get, Ip, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenantId,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../common/interfaces/request-context.interface';
import { RecordAttendanceDto } from './dto/attendance.dto';
import { WorkforceService } from './workforce.service';

@ApiTags('Workforce & Time Attendance')
@ApiBearerAuth()
@Controller('workforce')
export class WorkforceController {
  constructor(private readonly workforceService: WorkforceService) {}

  @Post('attendance')
  recordPunch(
    @CurrentTenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RecordAttendanceDto,
    @Ip() ip: string,
  ) {
    return this.workforceService.recordPunch(tenantId, user.userId, dto, ip);
  }

  @Get('attendance')
  @RequirePermissions('timeclock.review')
  listAttendance(
    @CurrentTenantId() tenantId: string,
    @Query('userId') userId?: string,
  ) {
    return this.workforceService.listAttendance(tenantId, userId);
  }
}
