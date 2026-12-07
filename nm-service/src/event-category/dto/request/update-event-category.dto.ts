import { PartialType } from '@nestjs/swagger';
import { Allow, ValidateIf } from 'class-validator';
import { EventType } from 'src/event-type/entities/event-type.entity';
import { CreateEventCategoryDto } from './create-event-category.dto';

export class UpdateEventCategoryDto extends PartialType(
  CreateEventCategoryDto,
) {
  @ValidateIf((_, value) => value || value === null)
  name?: string;

  @ValidateIf((_, value) => value || value === null)
  nameFa?: string;

  @ValidateIf((_, value) => value || value === null)
  description?: string;

  @ValidateIf((_, value) => value || value === null)
  eventTypes?: EventType[];

  @Allow()
  id?: string;
}
