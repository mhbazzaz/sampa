import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { ProviderTypeEnum } from 'src/common/enums/provider-type.enum';
import { ScheduleCronType } from 'src/common/enums/schedule-cron-type.enum';
import { CheckEventTypeExist } from 'src/common/validations/check-event-type-exists.validator';

export class CreateEventTypeDto {
  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  @CheckEventTypeExist()
  code: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  name: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  nameFa: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  description?: string | null;

  @ApiProperty()
  @IsEnum(ProviderTypeEnum)
  @IsNotEmpty()
  providerKey?: ProviderTypeEnum;

  @ApiProperty()
  @IsEnum(ScheduleCronType)
  @IsNotEmpty()
  defaultScheduleCronType: ScheduleCronType;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  dataSchema: string;

  @ApiProperty()
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  @IsBoolean({ message: i18nValidationMessage('validation.IsBoolean') })
  isMultiValue: boolean;

  @ApiProperty()
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  @IsBoolean({ message: i18nValidationMessage('validation.IsBoolean') })
  isFinite: boolean;

  @ApiProperty()
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  @IsBoolean({ message: i18nValidationMessage('validation.IsBoolean') })
  isActive: boolean;

  @ApiProperty()
  @IsNumber(
    { allowNaN: false, maxDecimalPlaces: 0 },
    { message: i18nValidationMessage('validation.IsInt') },
  )
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  defaultDelaySeconds: number;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  eventCategoryId: string;
}
