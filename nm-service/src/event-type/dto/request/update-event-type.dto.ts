import { PartialType } from '@nestjs/mapped-types';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Allow, IsInt, IsOptional, Min, ValidateIf } from 'class-validator';
import { ProviderTypeEnum } from 'src/common/enums/provider-type.enum';
import { ScheduleCronType } from 'src/common/enums/schedule-cron-type.enum';
import { CreateEventTypeDto } from './create-event-type.dto';

export class UpdateEventTypeDto extends PartialType(CreateEventTypeDto) {
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  code?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  name?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  nameFa?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  description?: string | null;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  defaultScheduleCronType?: ScheduleCronType;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  providerKey?: ProviderTypeEnum;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  dataSchema?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  isMultiValue?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  isFinite?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  isActive?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  defaultDelaySeconds?: number;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined || value === null)
  eventCategoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @Allow()
  id?: string;
}
