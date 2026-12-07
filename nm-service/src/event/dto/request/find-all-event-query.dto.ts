import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { EventScopeEnum } from 'src/common/enums/event-scope.enum';
import { EventStatusEnum } from 'src/common/enums/event-status.enum';
import { PaginationDto } from 'src/common/pagination-dto/pagination.dto';

export class FindAllEventQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: EventStatusEnum })
  @IsOptional()
  @IsEnum(EventStatusEnum)
  status?: EventStatusEnum;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsUUID()
  @Transform(({ value }) => value || undefined)
  @IsOptional()
  sourceId?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsUUID()
  @Transform(({ value }) => value || undefined)
  @IsOptional()
  eventTypeId?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  eventTypeCode?: string;

  @ApiPropertyOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  identifier?: string;

  @ApiPropertyOptional({
    enum: EventScopeEnum,
  })
  @IsEnum(EventScopeEnum, {
    message: i18nValidationMessage('validation.IsEnum'),
  })
  @IsOptional()
  scope?: EventScopeEnum;
}
