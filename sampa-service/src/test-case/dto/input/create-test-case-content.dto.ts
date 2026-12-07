import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsEnum, IsOptional, IsString } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { ContentStatus } from 'src/common/enums/test-case-content-status.enum';
import { ContentCriticality } from 'src/common/enums/test-case-criticality.enum';

export class CreateTestcaseContentDto {
  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  observations?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  proves?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  references?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  suggestions?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  legacyId?: string;

  @ApiPropertyOptional()
  @IsEnum(ContentCriticality, {
    message: i18nValidationMessage('validation.IsEnum'),
  })
  @IsOptional()
  criticality?: ContentCriticality;

  @ApiPropertyOptional()
  @IsEnum(ContentStatus, {
    message: i18nValidationMessage('validation.IsEnum'),
  })
  @IsOptional()
  status?: ContentStatus;

  @ApiPropertyOptional({
    type: [String],
    description: 'List of attachment URLs or identifiers',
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
  assessmentRequestId?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  testcaseItemId?: string;

  @ApiPropertyOptional({
    required: false,
    example: '6/1/2015',
  })
  @IsOptional()
  @IsString({
    message: i18nValidationMessage('validation.IsString'),
  })
  createdAt?: string;
}
