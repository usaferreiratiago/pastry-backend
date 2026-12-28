import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RecordAttendanceDto } from './dto/attendance.dto';

@Injectable()
export class WorkforceService {
  constructor(private readonly prisma: PrismaService) {}

  recordPunch(
    tenantId: string,
    userId: string,
    dto: RecordAttendanceDto,
    sourceIp?: string,
  ) {
    return this.prisma.attendanceRecord.create({
      data: {
        tenantId,
        userId,
        locationId: dto.locationId,
        eventType: dto.eventType,
        reason: dto.reason,
        sourceIp,
      },
    });
  }

  listAttendance(tenantId: string, userId?: string) {
    return this.prisma.attendanceRecord.findMany({
      where: { tenantId, ...(userId ? { userId } : {}) },
      orderBy: { recordedAt: 'desc' },
    });
  }
}
