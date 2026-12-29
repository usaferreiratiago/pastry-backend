import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        isPlatformAdmin: true,
        mfaEnabled: true,
        isActive: true,
        createdAt: true,
        memberships: {
          select: {
            id: true,
            tenantId: true,
            status: true,
            roleId: true,
            regionId: true,
            locationId: true,
          },
        },
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }
}
