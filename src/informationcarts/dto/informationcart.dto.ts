import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const SUPPORTED_LOCALES = ['en', 'pt', 'es'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const REGULATION_SOURCES = ['database-cache', 'mcp-ai'] as const;
export type RegulationSource = (typeof REGULATION_SOURCES)[number];

export class LocalizedRegulationContentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  summary!: string;

  @IsArray()
  @IsString({ each: true })
  steps!: string[];

  @IsArray()
  @IsString({ each: true })
  requirements!: string[];

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  disclaimer!: string;
}

export class RegulationTranslationsDto {
  @ValidateNested()
  @Type(() => LocalizedRegulationContentDto)
  en!: LocalizedRegulationContentDto;

  @ValidateNested()
  @Type(() => LocalizedRegulationContentDto)
  pt!: LocalizedRegulationContentDto;

  @ValidateNested()
  @Type(() => LocalizedRegulationContentDto)
  es!: LocalizedRegulationContentDto;
}

export class CompetentAgencyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(220)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(220)
  role!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  address!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  phone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  website?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  hours?: string;
}

export class UpsertCartRegulationDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  regionKey!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  city!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(16)
  state!: string;

  @IsString()
  @MaxLength(300)
  sampleAddress!: string;

  @IsIn(REGULATION_SOURCES)
  source!: RegulationSource;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  mcpServer?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompetentAgencyDto)
  agencies!: CompetentAgencyDto[];

  @ValidateNested()
  @Type(() => RegulationTranslationsDto)
  translations!: RegulationTranslationsDto;
}

export class GenerateMcpRegulationDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  regionKey?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  city!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(16)
  state!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  cartId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  cartName?: string;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(SUPPORTED_LOCALES, { each: true })
  locales?: SupportedLocale[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  mcpServerUrl?: string;
}

export class QueryCartRegulationsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export interface CartRegulationRecord {
  id: string;
  regionKey: string;
  city: string;
  state: string;
  sampleAddress: string;
  source: RegulationSource;
  mcpServer?: string;
  generatedAt: string;
  updatedAt: string;
  hitCount: number;
  agencies: CompetentAgencyDto[];
  translations: Record<SupportedLocale, LocalizedRegulationContentDto>;
}
