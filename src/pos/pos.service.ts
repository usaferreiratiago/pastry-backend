import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateSaleDto, OpenCashSessionDto } from './dto/pos.dto';

@Injectable()
export class PosService {
  constructor(private readonly prisma: PrismaService) {}

  openCashSession(tenantId: string, userId: string, dto: OpenCashSessionDto) {
    return this.prisma.cashSession.create({
      data: {
        tenantId,
        locationId: dto.locationId,
        openedById: userId,
        openingAmount: dto.openingAmount,
      },
    });
  }

  async createSale(tenantId: string, dto: CreateSaleDto) {
    const existing = await this.prisma.sale.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: { items: true },
    });
    if (existing) return existing;

    const totalAmount = dto.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0,
    );

    return this.prisma.sale.create({
      data: {
        tenantId,
        locationId: dto.locationId,
        cashSessionId: dto.cashSessionId,
        idempotencyKey: dto.idempotencyKey,
        paymentMethod: dto.paymentMethod,
        paymentRef: dto.paymentRef,
        totalAmount,
        items: {
          create: dto.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            subtotal: item.quantity * item.unitPrice,
          })),
        },
      },
      include: { items: true },
    });
  }
}
