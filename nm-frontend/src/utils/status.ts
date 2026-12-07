import { EventStatus } from '@/types';

interface StatusConfig {
  label: string;
  color: string;
  bg: string;
  border: string;
  dot: string;
}

export const STATUS_CONFIG: Record<EventStatus, StatusConfig> = {
  SCHEDULED: {
    label: 'Scheduled',
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    dot: 'bg-blue-500',
  },
  PROCESSING: {
    label: 'Processing',
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  PROCESSED: {
    label: 'Processed',
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
  },
  DEAD: {
    label: 'Dead',
    color: 'text-red-600',
    bg: 'bg-red-50',
    border: 'border-red-200',
    dot: 'bg-red-500',
  },
};

export function getStatusConfig(status: EventStatus): StatusConfig {
  return STATUS_CONFIG[status] ?? STATUS_CONFIG.SCHEDULED;
}
