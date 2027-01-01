import {
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export const SUPPLIER_MEMBER_ROLES = [
  'operator',
  'dispatch',
  'manager',
] as const;
export type SupplierContactRole = (typeof SUPPLIER_MEMBER_ROLES)[number];

export const SUPPLIER_MEMBER_STATUSES = [
  'INVITED',
  'ACTIVE',
  'SUSPENDED',
] as const;
export type SupplierContactStatus = (typeof SUPPLIER_MEMBER_STATUSES)[number];

export class CreateSupplierMemberDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  supplierId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  fullName!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn(SUPPLIER_MEMBER_ROLES)
  role!: SupplierContactRole;

  @IsOptional()
  @IsIn(SUPPLIER_MEMBER_STATUSES)
  status?: SupplierContactStatus;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  locationIds?: string[];

  @IsString()
  @MinLength(11)
  @MaxLength(18)
  cpf!: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  cnpj?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  pixKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_800_000)
  avatarUrl?: string;
}

export class UpdateSupplierMemberDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  supplierId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsIn(SUPPLIER_MEMBER_ROLES)
  role?: SupplierContactRole;

  @IsOptional()
  @IsIn(SUPPLIER_MEMBER_STATUSES)
  status?: SupplierContactStatus;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  locationIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(18)
  cpf?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  cnpj?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  pixKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_800_000)
  avatarUrl?: string;
}

export class QuerySupplierMembersDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  supplierId?: string;

  @IsOptional()
  @IsIn(SUPPLIER_MEMBER_ROLES)
  role?: SupplierContactRole;

  @IsOptional()
  @IsIn(SUPPLIER_MEMBER_STATUSES)
  status?: SupplierContactStatus;
}

export interface SupplierMemberRecord {
  id: string;
  supplierId: string;
  fullName: string;
  email: string;
  role: SupplierContactRole;
  status: SupplierContactStatus;
  locationIds: string[];
  cpf: string;
  cnpj: string;
  phone: string;
  pixKey: string;
  notes: string;
  avatarUrl: string;
  inviteCode?: string;
  createdAt: string;
  updatedAt: string;
}
