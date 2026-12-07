import { Activity, CheckCircle, Inbox, Timer } from 'lucide-react';

import { ErrorState } from '@/components/ErrorState';
import { ExecutionActivityChart } from '@/components/ExecutionActivityChart';
import { NotificationChart, OUTCOME_SERIES } from '@/components/NotificationChart';
import { FullPageSpinner } from '@/components/Spinner';
import { StatCard } from '@/components/StatCard';
import { useEventStatistics } from '@/hooks/useEventStatistics';
import { formatDuration, formatRate } from '@/utils/eventStatistics';

export function AnalyticsPage() {
  const { data, stats, loading, error, refetch } = useEventStatistics();

  if (loading) return <FullPageSpinner />;
  if (error || !data)
    return <ErrorState message={error ?? 'Analytics data unavailable'} onRetry={refetch} />;

  const { succeeded, failed } = stats.outcomes;
  const attempts = succeeded + failed;

  return (
    <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Analytics</h1>
        <p className="mt-1 text-sm text-slate-500">
          Based on the latest {data.data.length.toLocaleString()} of{' '}
          {data.count.toLocaleString()} events and their recorded attempts.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Execution attempts"
          value={attempts.toLocaleString()}
          icon={<Activity />}
          accent="blue"
          description={`${failed.toLocaleString()} failed`}
        />
        <StatCard
          label="Attempt success rate"
          value={formatRate(succeeded, attempts)}
          icon={<CheckCircle />}
          accent="green"
          description={`${succeeded.toLocaleString()} successful attempts`}
        />
        <StatCard
          label="Events with a success"
          value={formatRate(stats.eventsWithSuccess, stats.eventsWithAttempts)}
          icon={<Inbox />}
          accent="teal"
          description={`${stats.eventsWithSuccess.toLocaleString()} of ${stats.eventsWithAttempts.toLocaleString()} events with attempts`}
        />
        <StatCard
          label="P95 time to first success"
          value={formatDuration(stats.p95)}
          icon={<Timer />}
          accent="purple"
          description="Elapsed time since event creation, including scheduling delays"
        />
      </div>

      <ExecutionActivityChart byDay={stats.byDay} includeCreated />

      <div className="grid gap-5 xl:grid-cols-2">
        <NotificationChart
          title="Execution outcomes by scope"
          subtitle="Successful and failed attempts per scope"
          data={stats.byScope}
          categoryKey="label"
          series={OUTCOME_SERIES}
          stacked
        />
        <NotificationChart
          title="Time to first successful attempt"
          subtitle={`${stats.latencyCount.toLocaleString()} events with a recorded success and valid timestamps`}
          data={stats.latency}
          categoryKey="label"
          series={[{ key: 'count', label: 'Events', color: '#7c3aed' }]}
        />
      </div>

      <NotificationChart
        title="Most frequent event types"
        subtitle="Top eight by number of events in the sample"
        data={stats.topTypes}
        categoryKey="label"
        formatCategory={(label) => {
          const short = label.replace('ASSESSMENT_REQUEST_', 'AR_');
          return short.length > 16 ? `${short.slice(0, 15)}…` : short;
        }}
        series={[{ key: 'count', label: 'Events', color: '#0f766e' }]}
        direction="vertical"
      />
    </main>
  );
}
