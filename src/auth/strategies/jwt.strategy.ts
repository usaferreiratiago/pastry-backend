import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthenticatedUser } from '../../common/interfaces/request-context.interface';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET', 'change-me-in-production'),
    });
  }

  async validate(payload: {
    sub: string;
    tenantId?: string;
  }): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or not found');
    }

    let membershipData: Partial<AuthenticatedUser> = { permissions: [] };

    if (payload.tenantId) {
      const membership = await this.prisma.membership.findUnique({
        where: {
          tenantId_userId: {
            tenantId: payload.tenantId,
            userId: user.id,
          },
        },
        include: {
          role: {
            include: {
              permissions: {
                include: { permission: true },
              },
            },
          },
        },
      });

      if (!membership || membership.status !== 'ACTIVE') {
        throw new UnauthorizedException(
          'Invalid or inactive tenant membership',
        );
      }

      membershipData = {
        tenantId: membership.tenantId,
        membershipId: membership.id,
        roleName: membership.role.name,
        regionId: membership.regionId,
        locationId: membership.locationId,
        permissions: membership.role.permissions.map(
          (rp) => rp.permission.code,
        ),
      };
    }

    return {
      userId: user.id,
      email: user.email,
      isPlatformAdmin: user.isPlatformAdmin,
      ...membershipData,
    } as AuthenticatedUser;
  }
}
