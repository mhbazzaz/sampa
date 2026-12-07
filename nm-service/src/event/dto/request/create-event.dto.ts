import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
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

export class EventCreateItemDto {
  @ApiProperty({
    description: 'Event payload data (validated against EventType schema)',
    example: { userId: '123', action: 'purchase' },
  })
  @IsObject({ message: i18nValidationMessage('validation.IsObject') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  data: Record<string, any>;

  @ApiProperty({
    description: 'EventType ID to determine validation schema',
    example: 'email_notification',
  })
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  eventTypeId: string;

  @ApiProperty({
    description: 'EventType property identifier',
  })
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsOptional()
  identifier?: string;

  @ApiPropertyOptional({
    description: 'Maximum number of retry attempts for failed events',
    example: 3,
    default: 3,
  })
  @IsOptional()
  @IsNumber({}, { message: i18nValidationMessage('validation.IsNumber') })
  maxRetryCount?: number;

  @ApiPropertyOptional({
    description:
      'Scheduled execution time (ISO string). Defaults to now if omitted',
    example: '2026-02-17T10:00:00Z',
  })
  @IsOptional()
  @IsDateString(
    {},
    { message: i18nValidationMessage('validation.IsDateString') },
  )
  scheduledAt?: string;

  @ApiPropertyOptional({
    enum: EventStatusEnum,
    default: EventStatusEnum.SCHEDULED,
    description: 'Initial status (defaults to SCHEDULED)',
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
  scope?: EventScopeEnum = EventScopeEnum.DARFA;

  @ApiPropertyOptional({
    type: [ScheduleDto],
    description: 'Optional recurring schedule definitions',
  })
  @IsOptional()
  @IsArray({ message: i18nValidationMessage('validation.IsArray') })
  @ValidateNested({ each: true })
  @Type(() => ScheduleDto)
  crons?: ScheduleDto[];
}

export class BulkCreateEventsDto {
  @ApiProperty({
    description:
      'Source identifier for the ENTIRE batch (applies to all events)',
    example: 'webhook_batch_789',
    minLength: 1,
    maxLength: 255,
  })
  @IsString({ message: i18nValidationMessage('validation.IsString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.IsNotEmpty') })
  sourceId: string;

  @ApiProperty({
    type: [EventCreateItemDto],
    description: 'Array of events to create (min 1, max 100)',
  })
  @IsArray({ message: i18nValidationMessage('validation.IsArray') })
  @ValidateNested({ each: true })
  @Type(() => EventCreateItemDto)
  events: EventCreateItemDto[];
}
