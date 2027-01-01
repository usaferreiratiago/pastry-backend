import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateCartDto {
  @IsString()
  @MinLength(1)
  @MaxLength(24)
  @Matches(/^[A-Za-z0-9-]+$/, {
    message: 'code must contain only letters, numbers, or hyphens',
  })
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  street!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(30)
  number!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  district!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  city!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  reference?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;
}

export class UpdateCartDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(24)
  @Matches(/^[A-Za-z0-9-]+$/, {
    message: 'code must contain only letters, numbers, or hyphens',
  })
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  street?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  number?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  district?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  reference?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;
}

export class QueryCartsDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  state?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;
}

export interface CartRecord {
  id: string;
  code: string;
  name: string;
  street: string;
  number: string;
  district: string;
  city: string;
  state: string;
  reference: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
