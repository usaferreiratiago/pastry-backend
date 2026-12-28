import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenantId,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import { CreatePurchaseOrderDto, CreateSupplierDto } from './dto/supplier.dto';
import { SuppliersService } from './suppliers.service';

@ApiTags('Suppliers & Procurement')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Post()
  @RequirePermissions('suppliers.catalog.manage')
  createSupplier(@Body() dto: CreateSupplierDto) {
    return this.suppliersService.createSupplier(dto);
  }

  @Get()
  listSuppliers() {
    return this.suppliersService.listSuppliers();
  }

  @Post('purchase-orders')
  createPurchaseOrder(
    @CurrentTenantId() tenantId: string,
    @Body() dto: CreatePurchaseOrderDto,
  ) {
    return this.suppliersService.createPurchaseOrder(tenantId, dto);
  }

  @Get('purchase-orders')
  listPurchaseOrders(@CurrentTenantId() tenantId: string) {
    return this.suppliersService.listPurchaseOrders(tenantId);
  }
}
