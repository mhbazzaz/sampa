import { ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { PaginationDto } from 'src/common/pagination-dto/pagination.dto';

export class FindAllRequestStatusQueryDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsUUID()
  @IsOptional()
  requestId?: string;

  @ApiPropertyOptional({ description: 'Exact request number' })
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @MaxLength(200)
  @IsOptional()
  requestNumber?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsUUID()
  @IsOptional()
  layerId?: string;

  @ApiPropertyOptional({ description: 'Case-insensitive partial asset title' })
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @MaxLength(200)
  @IsOptional()
  assetName?: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsInt()
  @Min(0)
  skip = 0;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  take = 20;
}

export class RequestLayerLookupDto extends OmitType(
  FindAllRequestStatusQueryDto,
  ['take'] as const,
) {}
