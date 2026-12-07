import { BadRequestException, Injectable } from '@nestjs/common';
import Ajv, { JSONSchemaType } from 'ajv';
import addErrors from 'ajv-errors';
import ajvFormats from 'ajv-formats';

@Injectable()
export class ValidationService {
  private ajv: Ajv;

  constructor() {
    this.ajv = new Ajv({
      allErrors: true,
      strict: false,
    });
    ajvFormats(this.ajv);
    addErrors(this.ajv);
  }

  //------------------------------
  async validate<T>(
    schema: JSONSchemaType<T>,
    data: any,
  ): Promise<void | Error> {
    const validate = this.ajv.compile(schema);
    const valid = validate(data);

    if (!valid) {
      const errors = validate.errors?.map((err) => ({
        message: err.message,
        path: err.instancePath,
        schemaPath: err.schemaPath,
        params: err.params,
      }));
      const errMsg = errors?.map((err) => err.message).join(', ');
      throw new BadRequestException(errMsg);
    }
  }

  //------------------------------
  async validateSchema(schema: unknown): Promise<void> {
    if (
      typeof schema !== 'boolean' &&
      (schema === null || typeof schema !== 'object' || Array.isArray(schema))
    ) {
      throw new BadRequestException('Expected a valid JSON schema.');
    }

    try {
      this.ajv.compile(schema);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : String(error),
      );
    }
  }
}
