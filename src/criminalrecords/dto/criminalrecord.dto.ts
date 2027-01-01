import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CheckCpfCriminalRecordDto {
  @IsString()
  @Matches(/^\d{11}$/, {
    message: 'cpf must contain exactly 11 digits',
  })
  cpf!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  personName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class QueryCriminalRecordsDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export interface BnmpWarrantRecord {
  id: string;
  numero: string;
  nome: string;
  situacao: string;
  data: string;
  orgaoExpedidor: string;
  peca: string;
  documentoUrl?: string;
}

export interface CriminalRecordCheckRecord {
  id: string;
  cpf: string;
  cpfMasked: string;
  personName: string;
  hasRecords: boolean;
  checkedAt: string;
  checkedById: string;
  checkedByName: string;
  source: string;
  protocol?: string;
  notes?: string;
  warrants: BnmpWarrantRecord[];
}
