import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsEmail,
  IsNumber,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateSupplierDto {
  @ApiProperty()
  @IsString()
  legalName: string;

  @ApiProperty()
  @IsString()
  taxId: string;

  @ApiProperty()
  @IsEmail()
  contactEmail: string;
}

export class CreatePurchaseOrderDto {
  @ApiProperty()
  @IsUUID()
  locationId: string;

  @ApiProperty()
  @IsUUID()
  supplierId: string;

  @ApiProperty({ example: 1500.0 })
  @IsNumber()
  @Min(0)
  total: number;

  @ApiProperty({ type: [Object] })
  @IsArray()
  items: Record<string, any>[];
}
