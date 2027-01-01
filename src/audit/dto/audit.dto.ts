import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'ACCESS_GRANTED',
  'ACCESS_REVOKED',
  'STATUS_CHANGE',
  'LOGIN',
  'LOGOUT',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITIES = [
  'overview',
  'carts',
  'cart-regulations',
  'supplies',
  'team',
  'supplier-members',
  'criminal-records',
  'chat',
  'audit',
  'orders',
  'auth',
  'system',
] as const;

export type AuditEntity = (typeof AUDIT_ENTITIES)[number];

export const AUDIT_ROLES = [
  'operator',
  'dispatch',
  'manager',
  'administrator',
] as const;

export type AuditActorRole = (typeof AUDIT_ROLES)[number];

export class AuditFieldChangeDto {
  @IsString()
  @MaxLength(120)
  field!: string;

  @IsString()
  @MaxLength(1000)
  before!: string;

  @IsString()
  @MaxLength(1000)
  after!: string;
}

export class CreateAuditEventDto {
  @IsIn(AUDIT_ACTIONS)
  action!: AuditAction;

  @IsIn(AUDIT_ENTITIES)
  entity!: AuditEntity;

  @IsString()
  @MaxLength(160)
  entityId!: string;

  @IsString()
  @MaxLength(240)
  entityLabel!: string;

  @IsString()
  @MaxLength(160)
  actorId!: string;

  @IsString()
  @MaxLength(200)
  actorName!: string;

  @IsIn(AUDIT_ROLES)
  actorRole!: AuditActorRole;

  @IsString()
  @MaxLength(1000)
  summary!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AuditFieldChangeDto)
  changes?: AuditFieldChangeDto[];

  @IsOptional()
  @IsString()
  @MaxLength(160)
  requestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  ipAddress?: string;
}

export class QueryAuditEventsDto {
  @IsOptional()
  @IsString()
  @MaxLength(240)
  search?: string;

  @IsOptional()
  @IsIn(AUDIT_ACTIONS)
  action?: AuditAction;

  @IsOptional()
  @IsIn(AUDIT_ENTITIES)
  entity?: AuditEntity;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  actorId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit?: number;
}

export interface AuditEventRecord {
  id: string;
  timestamp: string;
  action: AuditAction;
  entity: AuditEntity;
  entityId: string;
  entityLabel: string;
  actorId: string;
  actorName: string;
  actorRole: AuditActorRole;
  summary: string;
  changes?: AuditFieldChangeDto[];
  requestId?: string;
  ipAddress?: string;
}
