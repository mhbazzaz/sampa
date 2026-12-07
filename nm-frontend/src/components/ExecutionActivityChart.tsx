import { useState } from 'react';

import { NotificationChart, OUTCOME_SERIES } from '@/components/NotificationChart';
import { recentActivity, summarizeEvents } from '@/utils/eventStatistics';

interface Props {
  byDay: ReturnType<typeof summarizeEvents>['byDay'];
  includeCreated?: boolean;
}

export function ExecutionActivityChart({ byDay, includeCreated = false }: Props) {
  const [days, setDays] = useState(30);
  const data = recentActivity(byDay, days);

  return (
    <NotificationChart
      title={
        includeCreated ? 'New events and execution attempts' : 'Execution attempts by day'
      }
      subtitle="UTC dates · recent event sample"
      data={data}
      categoryKey="date"
      formatCategory={(date) => date.slice(5)}
      series={
        includeCreated
          ? [{ key: 'created', label: 'New events', color: '#64748b' }, ...OUTCOME_SERIES]
          : OUTCOME_SERIES
      }
      stacked={!includeCreated}
      action={
        <select
          aria-label="Activity period"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
        >
          <option value={7}>7 days</option>
          <option value={30}>30 days</option>
          <option value={90}>90 days</option>
        </select>
      }
    />
  );
}
