import { Logger } from '@nestjs/common';
import { Dotenv } from './dotenv';

export class ConfigValidator {
  private static readonly logger = new Logger(ConfigValidator.name);

  static validate(): void {
    const env = Dotenv.instance.env;

    if (env.JOB_POLLING_INTERVAL_MS >= env.JOB_STALE_THRESHOLD_MS) {
      this.logger.warn(
        `JOB_POLLING_INTERVAL_MS (${env.JOB_POLLING_INTERVAL_MS}) should be less than JOB_STALE_THRESHOLD_MS (${env.JOB_STALE_THRESHOLD_MS}) to prevent premature stale event recovery`,
      );
    }

    if (env.JOB_MAX_RETRY < 0) {
      throw new Error('JOB_MAX_RETRY must be >= 0');
    }

    if (env.JOB_BASE_DELAY_MS < 0) {
      throw new Error('JOB_BASE_DELAY_MS must be >= 0');
    }

    if (env.JOB_BATCH_SIZE < 1) {
      throw new Error('JOB_BATCH_SIZE must be >= 1');
    }

    if (env.JOB_BATCH_SIZE > 1000) {
      this.logger.warn(
        `JOB_BATCH_SIZE (${env.JOB_BATCH_SIZE}) is very large and may cause performance issues. Consider reducing it.`,
      );
    }

    if (!env.DATABASE_HOST || !env.DATABASE_NAME) {
      throw new Error('Database configuration is incomplete');
    }

    this.logger.log('Configuration validation passed');
  }
}
