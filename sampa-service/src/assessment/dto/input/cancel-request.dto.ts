import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

export class CancelRequestDto {
  @ApiPropertyOptional({
    description: 'Optional reason / comment for the cancellation',
  })
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  comment?: string;
}
