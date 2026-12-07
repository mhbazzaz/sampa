import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { FileTypes } from 'src/common/enums';

export class CreateFileDto {
  @ApiProperty({
    name: 'type',
    enum: FileTypes,
    required: true,
  })
  @IsEnum(FileTypes)
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  type: FileTypes;
}
