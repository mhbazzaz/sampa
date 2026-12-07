import { registerDecorator, ValidationOptions } from 'class-validator';

export function IsCronField(
  min: number,
  max: number,
  validationOptions?: ValidationOptions,
) {
  const isValidNumber = (value: string) => {
    if (!/^\d+$/.test(value)) return false;
    const num = Number(value);
    return num >= min && num <= max;
  };

  const isValidStep = (value: string) => {
    if (!/^\d+$/.test(value)) return false;
    return Number(value) > 0;
  };

  const isValidPart = (part: string) => {
    if (part === '*') return true;

    if (part.includes('/')) {
      const [rangePart, stepPart] = part.split('/');
      if (!rangePart || !stepPart || !isValidStep(stepPart)) return false;

      if (rangePart === '*') return true;
      if (rangePart.includes('-')) {
        const [from, to] = rangePart.split('-').map(Number);
        return (
          !Number.isNaN(from) &&
          !Number.isNaN(to) &&
          from >= min &&
          to <= max &&
          from <= to
        );
      }
      return isValidNumber(rangePart);
    }

    if (part.includes('-')) {
      const [from, to] = part.split('-').map(Number);
      return (
        !Number.isNaN(from) &&
        !Number.isNaN(to) &&
        from >= min &&
        to <= max &&
        from <= to
      );
    }

    return isValidNumber(part);
  };

  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'IsCronField',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: string) {
          if (!value) return false;
          const parts = value.split(',');
          return parts.every((part) => isValidPart(part.trim()));
        },
      },
    });
  };
}
