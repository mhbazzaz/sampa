import { IsOptional, IsString } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { PaginationDto } from 'src/common/pagination-dto/pagination.dto';

export class GetEventTypeQueryDto extends PaginationDto {
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  code?: string;
}
