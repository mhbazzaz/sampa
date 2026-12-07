import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { TestCaseRemediateApproachEnum } from 'src/common/enums/test-case-remediate-approach.enum';

export class CreateTestcaseRemediateForDataMigrationDto {
  @ApiProperty()
  @IsEnum(TestCaseRemediateApproachEnum, {
    message: i18nValidationMessage('validation.IsEnum'),
  })
  @IsOptional({ message: i18nValidationMessage('validation.IsNotEmpty') })
  approach?: TestCaseRemediateApproachEnum;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  testcaseContentId: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  reason: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  solution: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  references?: string;

  @ApiProperty({
    required: false,
    example: '6/1/2015',
  })
  @IsOptional()
  @IsString({
    message: i18nValidationMessage('validation.IsString'),
  })
  dueDate?: string;

  @ApiProperty()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty()
  memberId: string;

  @ApiProperty({
    required: false,
    example: '6/1/2015',
  })
  @IsOptional()
  @IsString({
    message: i18nValidationMessage('validation.IsString'),
  })
  createdAt?: string;
}
