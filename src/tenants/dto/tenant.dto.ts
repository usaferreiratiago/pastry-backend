import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateTenantDto {
  @ApiProperty({ example: 'Sweet Cart Franchising' })
  @IsString()
  name!: string;

  @ApiProperty({ example: 'Sweet Cart Foods Ltda' })
  @IsString()
  legalName!: string;

  @ApiProperty({ example: '12345678000199' })
  @IsString()
  taxId!: string;

  @ApiProperty({ example: 'sweet-cart' })
  @IsString()
  slug!: string;
}

export class InviteMemberDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty()
  @IsUUID()
  roleId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  locationId?: string;
}
