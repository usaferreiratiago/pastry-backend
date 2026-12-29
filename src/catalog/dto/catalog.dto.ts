import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'PASTEL-CARNE-01' })
  @IsString()
  sku!: string;

  @ApiProperty({ example: 'Beef Pastry' })
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: 'UN' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiProperty({ example: 12.5 })
  @IsNumber()
  @Min(0)
  basePrice!: number;
}

export class CreatePriceChangeDto {
  @ApiProperty({ example: 'Q1 2027 Menu Adjustment' })
  @IsString()
  title!: string;

  @ApiProperty({ example: '2027-01-15T00:00:00Z' })
  @IsDateString()
  effectiveDate!: string;

  @ApiProperty({
    description: 'Map of productId -> new price',
    example: { 'product-uuid-1': 14.5 },
  })
  @IsObject()
  payload!: Record<string, number>;
}
