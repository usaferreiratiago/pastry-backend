import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { AttendanceEventType } from '@prisma/client';

export class RecordAttendanceDto {
  @ApiProperty()
  @IsUUID()
  locationId!: string;

  @ApiProperty({ enum: AttendanceEventType })
  @IsEnum(AttendanceEventType)
  eventType!: AttendanceEventType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}
