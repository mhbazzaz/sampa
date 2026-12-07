// ── Domain Types ─────────────────────────────────────────────────────────────

export type EventStatus = 'SCHEDULED' | 'PROCESSING' | 'PROCESSED' | 'DEAD';
export type EventScope = 'sampa' | 'darfa';
export type ProviderKey = 'smsProvider' | 'sampaEmailProvider' | 'darfaEmailProvider';
export type ScheduleCronType = 'SpecificDate' | 'Yearly' | 'Monthly' | 'Weekly' | 'Daily';

export interface Event {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  _v: number;
  data: string;
  status: EventStatus;
  sourceId: string;
  processedAt: string | null;
  nextRetryAt: string | null;
  eventTypeId: string;
  crons: string[];
  scheduledAt: string | null;
  maxRetryCount: number;
  retryAttempt: number;
  scope: EventScope;
  identifier: string | null;
  eventType?: EventType;
  executionHistory?: EventExecutionHistory[];
}

export interface EventExecutionHistory {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  _v: number;
  eventId: string;
  isSuccess: boolean;
  retryAttempt: number;
  executedAt: string;
  errorMessage: string | null;
  step: string | null;
  event?: Event;
}

export interface EventType {
  id: string;
  _v: number;
  code: string;
  name: string;
  nameFa: string;
  description: string;
  dataSchema: string;
  isActive: boolean;
  defaultDelaySeconds: number;
  eventCategoryId: string;
  isMultiValue: boolean;
  isFinite: boolean;
  defaultScheduleCronType: ScheduleCronType;
  providerKey: ProviderKey;
  eventCategory?: EventCategory;
  events?: Event[];
}

export interface EventCategory {
  id: string;
  name: string;
  nameFa: string;
  description: string | null;
  eventTypes?: EventType[];
}

export interface WorkerMetrics {
  totalProcessed: number;
  totalSucceeded: number;
  totalFailed: number;
  totalRecovered: number;
  lastRunAt: string | null;
}

export interface HealthStatus {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  checks: { database: 'up' | 'down' };
}

export interface PaginatedResponse<T> {
  data: T[];
  count: number;
}

export interface ApiResponse<T> {
  message: string;
  data: T;
  statusCode: number;
}

// ── Parsed Event Payload ─────────────────────────────────────────────────────

export interface EventPayload {
  Email?: {
    To?: string | string[];
    Cc?: string | string[];
    Bcc?: string | string[];
    Subject?: string;
    From?: string;
    Priority?: 'low' | 'normal' | 'high';
    Template?: string;
  };
  Template_Data?: Record<string, string>;
}

// ── Query DTOs ───────────────────────────────────────────────────────────────

export interface EventQuery {
  search?: string;
  status?: EventStatus;
  skip?: number;
  take?: number;
  sourceId?: string;
  eventTypeId?: string;
  eventTypeCode?: string;
  identifier?: string;
  scope?: EventScope;
}

export interface EventTypeQuery {
  skip?: number;
  take?: number;
  code?: string;
  name?: string;
  nameFa?: string;
}
