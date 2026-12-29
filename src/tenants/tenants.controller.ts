/* eslint-disable prettier/prettier */
import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenantId,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import { CreateTenantDto, InviteMemberDto } from './dto/tenant.dto';
import { TenantsService } from './tenants.service';

@ApiTags('Tenants')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Post()
  @RequirePermissions('platform.tenants.manage')
  create(@Body() dto: CreateTenantDto) {
    return this.tenantsService.create(dto);
  }

  @Get('current')
  getCurrent(@CurrentTenantId() tenantId: string) {
    return this.tenantsService.findCurrent(tenantId);
  }

  @Post('current/members')
  @RequirePermissions('users.manage')
  inviteMember(
    @CurrentTenantId() tenantId: string,
    @Body() dto: InviteMemberDto,
  ) {
    return this.tenantsService.inviteMember(tenantId, dto);
  }
}