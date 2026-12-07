import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsDateString,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { EventScopeEnum } from 'src/common/enums/event-scope.enum';
import { EventStatusEnum } from 'src/common/enums/event-status.enum';
import { IsCronField } from 'src/common/validations/cron-field.validator';

export class ScheduleDto {
  @ApiPropertyOptional({ example: '0', description: 'Minute (0-59 or *)' })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsCronField(0, 59)
  minute?: string = '*';

  @ApiPropertyOptional({ example: '8', description: 'Hour (0-23 or *)' })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsCronField(0, 23)
  hour?: string = '*';

  @ApiPropertyOptional({
    example: '*',
    description: 'Day of month (1-31 or *)',
  })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsCronField(1, 31)
  dayOfMonth?: string = '*';

  @ApiPropertyOptional({ example: '*', description: 'Month (1-12 or *)' })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsCronField(1, 12)
  month?: string = '*';

  @ApiPropertyOptional({ example: '*', description: 'Day of week (0-6 or *)' })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsCronField(0, 6)
  dayOfWeek?: string = '*';
}

export class UpdateEventDto {
  @ApiPropertyOptional({
    description: 'Event payload data (validated against EventType schema)',
    example: { userId: '123', action: 'update' },
  })
  @IsOptional()
  @IsObject({ message: i18nValidationMessage('validation.IsObject') })
  data?: Record<string, any>;

  @ApiPropertyOptional({
    type: [ScheduleDto],
    description: 'Optional recurring schedule definitions',
  })
  @IsOptional()
  @IsArray({ message: i18nValidationMessage('validation.IsArray') })
  @ValidateNested({ each: true })
  @Type(() => ScheduleDto)
  crons?: ScheduleDto[];

  @ApiPropertyOptional({
    enum: EventStatusEnum,
    description: 'Event status',
  })
  @IsOptional()
  @IsEnum(EventStatusEnum, {
    message: i18nValidationMessage('validation.IsEnum'),
  })
  status?: EventStatusEnum;

  @ApiPropertyOptional({
    enum: EventScopeEnum,
    description: 'Event scope',
  })
  @IsOptional()
  @IsEnum(EventScopeEnum, {
    message: i18nValidationMessage('validation.IsEnum'),
  })
  scope?: EventScopeEnum;

  @ApiPropertyOptional({
    description: 'Source identifier',
  })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  sourceId?: string;

  @ApiPropertyOptional({
    description: 'EventType property identifier',
  })
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  identifier?: string;

  @ApiPropertyOptional({
    description: 'Maximum number of retry attempts for failed events',
  })
  @IsOptional()
  @IsNumber()
  maxRetryCount?: number;

  @ApiPropertyOptional({
    description: 'Scheduled execution time (ISO string)',
  })
  @IsOptional()
  @IsDateString(
    {},
    { message: i18nValidationMessage('validation.IsDateString') },
  )
  scheduledAt?: string;

  @ApiPropertyOptional({
    description: 'Next retry timestamp',
  })
  @IsOptional()
  @IsDate({ message: i18nValidationMessage('validation.IsDate') })
  nextRetryAt?: Date;

  @ApiPropertyOptional({
    description: 'Event type ID (triggers schema re-validation)',
  })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  eventTypeId?: string;
}
