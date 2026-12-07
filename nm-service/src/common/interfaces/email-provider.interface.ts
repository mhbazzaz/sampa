
export type EmailPriority = 'low' | 'normal' | 'high';

export interface EmailProviderPayload {
  to: string | string[];
  subject?: string;
  from: string;
  text?: string;
  html?: string;
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string | string[];
  priority?: EmailPriority;
  attachments?: Array<{
    filename?: string;
    content?: string | Buffer;
    path?: string;
    contentType?: string;
  }>;
  meta?: {
    eventId: string;
    eventCode: string;
    sourceId: string;
  };
}

export interface IEmailProvider {
  send(payload: EmailProviderPayload): Promise<void>;
}
