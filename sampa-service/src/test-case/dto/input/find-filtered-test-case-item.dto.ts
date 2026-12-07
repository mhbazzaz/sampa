import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { PaginationDto } from 'src/common/pagination-dto/pagination.dto';

export class FindFilteredTestcaseItemQueryDto extends PaginationDto {
  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  name?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  nameFa?: string;

  @ApiPropertyOptional()
  @IsString({
    message: i18nValidationMessage('validation.IsString'),
  })
  @IsUUID('all', {
    message: i18nValidationMessage('validation.IsUUID'),
  })
  @Transform(({ value }) => value || undefined)
  @IsOptional()
  environmentId?: string;

  @ApiPropertyOptional()
  @IsString({
    message: i18nValidationMessage('validation.IsString'),
  })
  @IsUUID('all', {
    message: i18nValidationMessage('validation.IsUUID'),
  })
  @Transform(({ value }) => value || undefined)
  @IsOptional()
  testcaseGroupId?: string;

  @ApiPropertyOptional()
  @IsString({
    message: i18nValidationMessage('validation.IsString'),
  })
  @IsUUID('all', {
    message: i18nValidationMessage('validation.IsUUID'),
  })
  @Transform(({ value }) => value || undefined)
  @IsOptional()
  assetTypeId?: string;

  @ApiPropertyOptional()
  @IsString({
    message: i18nValidationMessage('validation.IsString'),
  })
  @IsUUID('all', {
    message: i18nValidationMessage('validation.IsUUID'),
  })
  @Transform(({ value }) => value || undefined)
  @IsOptional()
  requestId?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean({
    message: i18nValidationMessage('validation.IsBoolean'),
  })
  isEnabled?: boolean;

  @ApiPropertyOptional({ type: () => [String] })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (Array.isArray(value)) return value;
    return [value];
  })
  @IsArray({ message: i18nValidationMessage('validation.IsArray') })
  @IsString({
    each: true,
    message: i18nValidationMessage('validation.IsStringEach'),
  })
  @IsUUID('all', {
    each: true,
    message: i18nValidationMessage('validation.IsUUIDEach'),
  })
  assessmentTypeIds?: string[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  orderBy?: 'isEnabled' | 'createdAt';

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  orderDirection?: 'ASC' | 'DESC';
}
