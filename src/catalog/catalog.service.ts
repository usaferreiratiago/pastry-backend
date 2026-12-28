import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreatePriceChangeDto, CreateProductDto } from './dto/catalog.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  createProduct(tenantId: string, dto: CreateProductDto) {
    return this.prisma.product.create({
      data: { ...dto, tenantId },
    });
  }

  listProducts(tenantId: string) {
    return this.prisma.product.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async approveProduct(tenantId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, tenantId },
    });
    if (!product) throw new NotFoundException('Product not found');
    return this.prisma.product.update({
      where: { id: product.id },
      data: { isApproved: true },
    });
  }

  createPriceChange(tenantId: string, dto: CreatePriceChangeDto) {
    return this.prisma.priceChange.create({
      data: {
        tenantId,
        title: dto.title,
        effectiveDate: new Date(dto.effectiveDate),
        payload: dto.payload,
        status: 'DRAFT',
      },
    });
  }

  async publishPriceChange(tenantId: string, id: string, approverId: string) {
    const change = await this.prisma.priceChange.findFirst({
      where: { id, tenantId },
    });
    if (!change) throw new NotFoundException('Price change not found');
    return this.prisma.priceChange.update({
      where: { id: change.id },
      data: {
        status: 'PUBLISHED',
        approvedById: approverId,
        publishedAt: new Date(),
      },
    });
  }
}
