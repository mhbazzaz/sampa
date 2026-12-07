import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNumber, IsOptional, IsString } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

export class FindFilteredEventCategoryDto {
  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  name: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  nameFa: string;

  @ApiPropertyOptional()
  @IsNumber()
  @Transform(({ value }) => (value !== undefined ? +value : undefined))
  @IsOptional()
  skip?: number;

  @ApiPropertyOptional()
  @IsNumber()
  @Transform(({ value }) => (value !== undefined ? +value : undefined))
  @IsOptional()
  take?: number;
}
