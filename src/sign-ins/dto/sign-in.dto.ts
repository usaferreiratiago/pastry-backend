import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

export const SIGN_IN_PURPOSES = ['activation', 'recovery'] as const;
export type SignInPurpose = (typeof SIGN_IN_PURPOSES)[number];

export const SIGN_IN_PROFILES = ['operator', 'central'] as const;
export type SignInProfile = (typeof SIGN_IN_PROFILES)[number];

export class LoginDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenantId?: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password!: string;
}

export class IssueCodeDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenantId?: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn(SIGN_IN_PURPOSES)
  purpose!: SignInPurpose;

  @IsOptional()
  @IsIn(SIGN_IN_PROFILES)
  profile?: SignInProfile;
}

export class VerifyCodeDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenantId?: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn(SIGN_IN_PURPOSES)
  purpose!: SignInPurpose;

  @IsString()
  @Length(6, 6)
  code!: string;
}

export class ResetPasswordDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  tenantId?: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn(SIGN_IN_PURPOSES)
  purpose!: SignInPurpose;

  @IsString()
  @Length(6, 6)
  code!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(200)
  password!: string;
}

export interface SignInAccountRecord {
  tenantId: string;
  email: string;
  profile: SignInProfile;
  active: boolean;
  passwordHash: string;
  updatedAt: string;
}

export interface SignInChallengeRecord {
  challengeId: string;
  tenantId: string;
  email: string;
  purpose: SignInPurpose;
  code: string;
  expiresAt: string;
  verifiedAt?: string;
  consumedAt?: string;
}
