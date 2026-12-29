import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenantId,
  CurrentUser,
} from '../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../common/interfaces/request-context.interface';
import { CreateSaleDto, OpenCashSessionDto } from './dto/pos.dto';
import { PosService } from './pos.service';

@ApiTags('POS & Payments')
@ApiBearerAuth()
@Controller('pos')
export class PosController {
  constructor(private readonly posService: PosService) {}

  @Post('cash-sessions/open')
  openCashSession(
    @CurrentTenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: OpenCashSessionDto,
  ) {
    return this.posService.openCashSession(tenantId, user.userId, dto);
  }

  @Post('sales')
  createSale(@CurrentTenantId() tenantId: string, @Body() dto: CreateSaleDto) {
    return this.posService.createSale(tenantId, dto);
  }
}
