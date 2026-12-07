import { Activity, CheckCircle, Clock, Inbox, Mail, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Card, CardHeader } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { ExecutionActivityChart } from '@/components/ExecutionActivityChart';
import { NotificationChart } from '@/components/NotificationChart';
import { FullPageSpinner } from '@/components/Spinner';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { useApi } from '@/hooks/useApi';
import { useEventStatistics } from '@/hooks/useEventStatistics';
import { api } from '@/services/api';
import type { Event } from '@/types';
import { formatRate } from '@/utils/eventStatistics';
import { formatRecipients, formatRelative, parseEventPayload } from '@/utils/format';

export function DashboardPage() {
  const { data, stats, loading, error, refetch } = useEventStatistics();
  const metrics = useApi({ fetcher: () => api.getMetrics(), initialParams: undefined });

  if (loading) return <FullPageSpinner />;
  if (error || !data)
    return <ErrorState message={error ?? 'Dashboard data unavailable'} onRetry={refetch} />;

  const { succeeded, failed } = stats.outcomes;
  const statusData = Object.entries(stats.statuses).map(([status, count]) => ({
    label: status.charAt(0) + status.slice(1).toLowerCase(),
    count,
  }));
  const worker = metrics.data?.worker;

  return (
    <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Status and execution statistics for the latest {data.data.length.toLocaleString()}{' '}
          events.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total events"
          value={data.count.toLocaleString()}
          icon={<Inbox />}
          accent="blue"
          description="All available events"
        />
        <StatCard
          label="Scheduled"
          value={stats.statuses.SCHEDULED.toLocaleString()}
          icon={<Clock />}
          accent="teal"
          description="Events in the sample awaiting execution"
        />
        <StatCard
          label="Attempt success rate"
          value={formatRate(succeeded, succeeded + failed)}
          icon={<CheckCircle />}
          accent="green"
          description={`${succeeded.toLocaleString()} of ${(succeeded + failed).toLocaleString()} recorded attempts`}
        />
        <StatCard
          label="Dead events"
          value={stats.statuses.DEAD.toLocaleString()}
          icon={<XCircle />}
          accent="red"
          description="Events in the sample with dead status"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <NotificationChart
          title="Event status"
          subtitle="Current status of events in the sample"
          data={statusData}
          categoryKey="label"
          series={[{ key: 'count', label: 'Events', color: '#0f766e' }]}
        />
        <ExecutionActivityChart byDay={stats.byDay} />
      </div>

      <Card>
        <CardHeader
          title="Recent events"
          action={
            <Link
              className="text-sm font-semibold text-emerald-700 hover:underline"
              to="/events"
            >
              View all events
            </Link>
          }
        />
        {data.data.length ? (
          <ul className="divide-y divide-slate-100">
            {data.data.slice(0, 10).map((event) => (
              <RecentEventRow key={event.id} event={event} />
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-slate-500">No recent events</p>
        )}
      </Card>

      <section className="space-y-3">
        <div>
          <h2 className="font-semibold text-slate-900">Worker performance</h2>
          <p className="text-xs text-slate-500">
            Counters since the responding worker started
          </p>
        </div>
        {worker ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Processed"
              value={worker.totalProcessed.toLocaleString()}
              icon={<Activity />}
              accent="blue"
            />
            <StatCard
              label="Succeeded"
              value={worker.totalSucceeded.toLocaleString()}
              icon={<CheckCircle />}
              accent="green"
            />
            <StatCard
              label="Failed attempts"
              value={worker.totalFailed.toLocaleString()}
              icon={<XCircle />}
              accent="red"
            />
            <StatCard
              label="Last run"
              value={formatRelative(worker.lastRunAt)}
              icon={<Clock />}
              accent="teal"
            />
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            {metrics.loading ? 'Loading worker metrics…' : 'Worker metrics unavailable'}
          </p>
        )}
      </section>
    </main>
  );
}

function RecentEventRow({ event }: { event: Event }) {
  const payload = parseEventPayload(event.data);
  const name = payload?.Template_Data?.RequestNumber ?? event.sourceId.slice(0, 8);
  return (
    <li>
      <Link
        to={`/events/${event.id}`}
        className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50"
      >
        <Mail aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-900">{name}</p>
          <p className="truncate text-xs text-slate-500">
            {formatRecipients(payload?.Email?.To)}
          </p>
        </div>
        <StatusBadge status={event.status} size="sm" />
        <span className="hidden text-xs text-slate-500 sm:block">
          {formatRelative(event.createdAt)}
        </span>
      </Link>
    </li>
  );
}
