import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const ASSIGNMENT_PROFILES = ['operator', 'central'] as const;
export type AssignmentProfile = (typeof ASSIGNMENT_PROFILES)[number];

export const ASSIGNMENT_SCREENS = [
  'confirm',
  'choose',
  'logout',
  'blocked',
] as const;
export type AssignmentScreen = (typeof ASSIGNMENT_SCREENS)[number];

export class AssignmentLocationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;
}

export class InitAssignmentSessionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  userId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  userName!: string;

  @IsIn(ASSIGNMENT_PROFILES)
  profile!: AssignmentProfile;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  network!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  locationId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssignmentLocationDto)
  locations!: AssignmentLocationDto[];
}

export class ChooseAssignmentLocationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  locationId!: string;
}

export class CloseAssignmentSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export interface AssignmentLocationRecord {
  id: string;
  name: string;
  shortName: string;
  address: string;
}

export interface AssignmentSessionRecord {
  userId: string;
  userName: string;
  profile: AssignmentProfile;
  network: string;
  locationId?: string;
  locations: AssignmentLocationRecord[];
  screen: AssignmentScreen;
  active: boolean;
  canReturn: boolean;
  updatedAt: string;
  closedAt?: string;
  closeReason?: string;
}
