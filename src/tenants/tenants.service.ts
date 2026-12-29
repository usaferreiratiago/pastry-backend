import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateTenantDto, InviteMemberDto } from './dto/tenant.dto';

@Injectable()
export class TenantsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateTenantDto) {
    const existing = await this.prisma.tenant.findFirst({
      where: { OR: [{ taxId: dto.taxId }, { slug: dto.slug }] },
    });
    if (existing) {
      throw new ConflictException(
        'Tenant with this taxId or slug already exists',
      );
    }
    return this.prisma.tenant.create({ data: dto });
  }

  async findCurrent(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async inviteMember(tenantId: string, dto: InviteMemberDto) {
    return this.prisma.membership.upsert({
      where: { tenantId_userId: { tenantId, userId: dto.userId } },
      update: {
        roleId: dto.roleId,
        regionId: dto.regionId,
        locationId: dto.locationId,
        status: 'ACTIVE',
      },
      create: {
        tenantId,
        userId: dto.userId,
        roleId: dto.roleId,
        regionId: dto.regionId,
        locationId: dto.locationId,
        status: 'ACTIVE',
      },
    });
  }
}
