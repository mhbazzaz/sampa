import { Injectable } from '@nestjs/common';
import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { I18nService } from 'nestjs-i18n';
import { EventCategoryService } from 'src/event-category/event-category.service';
import { Not } from 'typeorm';

@ValidatorConstraint({ async: true })
@Injectable()
export class CheckEventCategoryExistValidator
  implements ValidatorConstraintInterface
{
  constructor(
    private readonly eventCategoryService: EventCategoryService,
    private readonly i18nService: I18nService,
  ) {}

  async validate(value: string, args: ValidationArguments): Promise<boolean> {
    if (!value) return true;

    const property = args.property;
    const id = (args.object as any)?.id;

    const exists = await this.eventCategoryService.findOne({
      where: {
        [property]: value,
        id: id ? Not(id) : undefined,
      },
    });

    return !exists;
  }

  defaultMessage(args: ValidationArguments): string {
    return this.i18nService.t('validation.IsUnique', {
      args: { property: args.property },
    });
  }
}

export const CheckEventCategoryExist = (
  validationOptions?: ValidationOptions,
) => {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'CheckEventCategoryExist',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: CheckEventCategoryExistValidator,
    });
  };
};
