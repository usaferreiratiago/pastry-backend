/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable prettier/prettier */
import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenantId,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../common/interfaces/request-context.interface';
import { CatalogService } from './catalog.service';
import { CreatePriceChangeDto, CreateProductDto } from './dto/catalog.dto';

@ApiTags('Catalog & Pricing')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Post('products')
  @RequirePermissions('products.approve')
  createProduct(
    @CurrentTenantId() tenantId: string,
    @Body() dto: CreateProductDto,
  ) {
    return this.catalogService.createProduct(tenantId, dto);
  }

  @Get('products')
  listProducts(@CurrentTenantId() tenantId: string) {
    return this.catalogService.listProducts(tenantId);
  }

  @Patch('products/:id/approve')
  @RequirePermissions('products.approve')
  approveProduct(@CurrentTenantId() tenantId: string, @Param('id') id: string) {
    return this.catalogService.approveProduct(tenantId, id);
  }

  @Post('price-changes')
  @RequirePermissions('pricing.publish')
  createPriceChange(
    @CurrentTenantId() tenantId: string,
    @Body() dto: CreatePriceChangeDto,
  ) {
    return this.catalogService.createPriceChange(tenantId, dto);
  }

  @Post('price-changes/:id/publish')
  @RequirePermissions('pricing.publish')
  publishPriceChange(
    @CurrentTenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.catalogService.publishPriceChange(tenantId, id, user.userId);
  }
}
