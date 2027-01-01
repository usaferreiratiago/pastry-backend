import {
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export const MEMBER_ROLES = [
  'operator',
  'dispatch',
  'manager',
  'administrator',
] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const MEMBER_STATUSES = ['INVITED', 'ACTIVE', 'SUSPENDED'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const TAX_ID_COUNTRIES = ['BR', 'OTHER'] as const;
export type TaxIdCountry = (typeof TAX_ID_COUNTRIES)[number];

export class CreateMemberDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  fullName!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn(MEMBER_ROLES)
  role!: MemberRole;

  @IsOptional()
  @IsIn(MEMBER_STATUSES)
  status?: MemberStatus;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  locationIds?: string[];

  @IsOptional()
  @IsIn(TAX_ID_COUNTRIES)
  taxIdCountry?: TaxIdCountry;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  cpf?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  ssn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  pixKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_800_000)
  avatarUrl?: string;
}

export class UpdateMemberDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsIn(MEMBER_ROLES)
  role?: MemberRole;

  @IsOptional()
  @IsIn(MEMBER_STATUSES)
  status?: MemberStatus;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  locationIds?: string[];

  @IsOptional()
  @IsIn(TAX_ID_COUNTRIES)
  taxIdCountry?: TaxIdCountry;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  cpf?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  ssn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  pixKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_800_000)
  avatarUrl?: string;
}

export class QueryMembersDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @IsOptional()
  @IsIn(MEMBER_ROLES)
  role?: MemberRole;

  @IsOptional()
  @IsIn(MEMBER_STATUSES)
  status?: MemberStatus;
}

export interface MemberRecord {
  id: string;
  fullName: string;
  email: string;
  role: MemberRole;
  status: MemberStatus;
  locationIds: string[];
  taxIdCountry: TaxIdCountry;
  cpf: string;
  ssn: string;
  pixKey: string;
  avatarUrl: string;
  inviteCode?: string;
  createdAt: string;
  updatedAt: string;
}
