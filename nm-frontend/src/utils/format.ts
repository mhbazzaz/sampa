import { formatDistanceToNow, format } from 'date-fns';
import type { EventPayload } from '@/types';

export function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  try {
    return format(new Date(dateStr), 'yyyy-MM-dd HH:mm:ss');
  } catch {
    return dateStr;
  }
}

export function formatRelative(dateStr: string | null): string {
  if (!dateStr) return '—';
  try {
    return formatDistanceToNow(new Date(dateStr), { addSuffix: true });
  } catch {
    return dateStr;
  }
}

export function truncate(str: string, max: number): string {
  return str.length > max ? str.substring(0, max) + '…' : str;
}

export function parseEventPayload(data: string): EventPayload | null {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

export function formatRecipients(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value.join(', ') : value) || '—';
}

export function extractTemplateField(schema: string): string | null {
  try {
    const parsed = JSON.parse(schema);
    return (
      parsed?.properties?.Email?.properties?.Template?.const ??
      parsed?.properties?.Email?.properties?.Template?.default ??
      null
    );
  } catch {
    return null;
  }
}

export function extractSubjectDefault(schema: string): string | null {
  try {
    const parsed = JSON.parse(schema);
    return parsed?.properties?.Email?.properties?.Subject?.default ?? null;
  } catch {
    return null;
  }
}

export function extractTemplateDataFields(schema: string): string[] {
  try {
    const parsed = JSON.parse(schema);
    return Object.keys(parsed?.properties?.Template_Data?.properties ?? {});
  } catch {
    return [];
  }
}

/** Stored scope values stay on the API enum. The console never shows the old product name. */
export function scopeLabel(scope: string | null | undefined): string {
  if (!scope) return '—';
  if (scope === 'sampa') return 'notification-management';
  return scope;
}

export function providerLabel(providerKey: string | null | undefined): string {
  if (!providerKey) return '—';
  if (providerKey === 'sampaEmailProvider') return 'notification-management email';
  if (providerKey === 'darfaEmailProvider') return 'darfa email';
  if (providerKey === 'smsProvider') return 'SMS';
  return providerKey.replace(/Provider$/, '');
}
