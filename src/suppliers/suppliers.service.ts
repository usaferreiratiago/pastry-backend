import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { CreatePurchaseOrderDto, CreateSupplierDto } from './dto/supplier.dto';

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  createSupplier(dto: CreateSupplierDto) {
    return this.prisma.supplier.create({ data: dto });
  }

  listSuppliers() {
    return this.prisma.supplier.findMany({
      include: { catalogItems: { where: { isAvailable: true } } },
    });
  }

  createPurchaseOrder(tenantId: string, dto: CreatePurchaseOrderDto) {
    const serializedItems: Prisma.InputJsonValue = dto.items.map((item) => ({
      ...item,
    }));

    return this.prisma.purchaseOrder.create({
      data: {
        tenantId,
        locationId: dto.locationId,
        supplierId: dto.supplierId,
        total: dto.total,
        items: serializedItems,
      },
    });
  }

  listPurchaseOrders(tenantId: string) {
    return this.prisma.purchaseOrder.findMany({
      where: { tenantId },
      include: { supplier: true },
      orderBy: { createdAt: 'desc' },
    });
  }
}
