import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { CheckEventCategoryExist } from 'src/common/validations/check-event-category-exists.validator';
import { EventType } from 'src/event-type/entities/event-type.entity';

export class CreateEventCategoryDto {
  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @CheckEventCategoryExist()
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  name: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @CheckEventCategoryExist()
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  nameFa: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  description: string;

  @ApiProperty()
  @IsOptional()
  eventTypes?: EventType[];
}
