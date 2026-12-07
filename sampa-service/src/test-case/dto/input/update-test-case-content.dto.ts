import { ApiPropertyOptional } from '@nestjs/swagger';
import { Allow, IsArray, IsEnum, IsOptional, IsString } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { ContentStatus } from 'src/common/enums/test-case-content-status.enum';
import { ContentCriticality } from 'src/common/enums/test-case-criticality.enum';

export class UpdateTestcaseContentDto {
  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  observations?: string | null;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  proves?: string | null;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  references?: string | null;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  suggestions?: string | null;

  @ApiPropertyOptional()
  @IsEnum(ContentCriticality)
  @IsOptional()
  criticality?: ContentCriticality;

  @ApiPropertyOptional()
  @IsEnum(ContentStatus)
  @IsOptional()
  status?: ContentStatus;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  legacyId?: string | null;

  @ApiPropertyOptional({
    type: [String],
    description: 'Attachment URLs. Send [] to clear all attachments.',
  })
  @IsArray({ message: i18nValidationMessage('validation.IsArray') })
  @IsString({
    each: true,
    message: i18nValidationMessage('validation.IsString'),
  })
  @IsOptional()
  attachments?: string[];

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  assessmentRequestId?: string | null;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  testcaseItemId?: string | null;

  @Allow()
  id?: string;
}
