import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class OpenCashSessionDto {
  @ApiProperty()
  @IsUUID()
  locationId!: string;

  @ApiProperty({ example: 200.0 })
  @IsNumber()
  @Min(0)
  openingAmount!: number;
}

export class SaleItemDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 2 })
  @IsNumber()
  @Min(0.001)
  quantity!: number;

  @ApiProperty({ example: 12.5 })
  @IsNumber()
  @Min(0)
  unitPrice!: number;
}

export class CreateSaleDto {
  @ApiProperty()
  @IsUUID()
  locationId!: string;

  @ApiProperty()
  @IsUUID()
  cashSessionId!: string;

  @ApiProperty({ description: 'Client-generated idempotency key' })
  @IsString()
  idempotencyKey!: string;

  @ApiProperty({ example: 'PIX' })
  @IsString()
  paymentMethod!: string;

  @ApiPropertyOptional({ description: 'External PSP reference ID' })
  @IsOptional()
  @IsString()
  paymentRef?: string;

  @ApiProperty({ type: [SaleItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items!: SaleItemDto[];
}
