import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginationDto } from '../common/dto/pagination.dto';
import { PrismaService } from '../database/prisma.service';
import { CreateLocationDto } from './dto/location.dto';

@Injectable()
export class LocationsService {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, dto: CreateLocationDto) {
    return this.prisma.location.create({
      data: { ...dto, tenantId },
    });
  }

  async findAll(tenantId: string, pagination: PaginationDto) {
    const [items, total] = await Promise.all([
      this.prisma.location.findMany({
        where: { tenantId },
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.location.count({ where: { tenantId } }),
    ]);
    return { items, total, page: pagination.page, limit: pagination.limit };
  }

  async findOne(tenantId: string, id: string) {
    const loc = await this.prisma.location.findFirst({
      where: { id, tenantId },
    });
    if (!loc) throw new NotFoundException('Location not found');
    return loc;
  }
}
