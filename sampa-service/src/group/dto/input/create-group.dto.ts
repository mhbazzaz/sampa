import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { BindingType } from 'src/common/enums/binding-type.enum';

export class CreateGroupDto {
  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  assetReferenceId: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  assetTitle: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  assetTypeId: string;

  @ApiProperty({
    name: 'applicants',
    description: 'array of usernames',
    required: true,
  })
  @IsArray()
  @ArrayNotEmpty({ message: i18nValidationMessage('validation.NotEmptyArray') })
  @IsString({ each: true })
  applicants: string[];

  @ApiProperty({
    name: 'baseline',
    description: 'A positive number',
    required: true,
  })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  @IsNumberString()
  baseline: string;

  @ApiProperty({ enum: BindingType, default: BindingType.RequestBased })
  @IsEnum(BindingType)
  bindingType: BindingType;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  superiorId?: string;
}
