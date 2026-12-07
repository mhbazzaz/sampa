import { Injectable, Logger } from '@nestjs/common';
import * as Handlebars from 'handlebars';
import juice from 'juice';

@Injectable()
export class EmailTemplateService {
  private readonly logger = new Logger(EmailTemplateService.name);

  render(template: string, data: Record<string, unknown>): string {
    try {
      if (typeof template !== 'string' || !template.trim()) {
        throw new Error(
          `Invalid email template. Expected a non-empty string, received: ${typeof template}`,
        );
      }

      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid email template data.');
      }

      const compiled = Handlebars.compile(template);
      const html = compiled(data);

      if (typeof html !== 'string' || !html.trim()) {
        throw new Error(
          'Handlebars generated an empty or invalid HTML template.',
        );
      }

      const renderedHtml = juice(html);

      if (typeof renderedHtml !== 'string' || !renderedHtml.trim()) {
        throw new Error('Juice generated an empty or invalid HTML template.');
      }

      return renderedHtml;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);

      const stack = error instanceof Error ? error.stack : undefined;

      this.logger.error(`Failed to render email template: ${message}`, stack);

      throw new Error(`Could not render email template: ${message}`);
    }
  }

  extractTemplateFromSchema(dataSchema: string): string | null {
    try {
      if (!dataSchema || typeof dataSchema !== 'string') {
        throw new Error('Event dataSchema is empty or invalid.');
      }

      const schema = JSON.parse(dataSchema);

      const template =
        schema?.properties?.Email?.properties?.Template?.const ??
        schema?.properties?.Email?.properties?.Template?.default;

      if (typeof template !== 'string' || !template.trim()) {
        this.logger.error(
          'Email template not found or invalid in event dataSchema.',
        );

        return null;
      }

      return template;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.error(
        `Failed to extract email template from schema: ${message}`,
      );

      return null;
    }
  }
}
