import type { Event, EventExecutionHistory } from '@/types';
import { scopeLabel } from '@/utils/format';

type Outcomes = { succeeded: number; failed: number };

const emptyOutcomes = (): Outcomes => ({ succeeded: 0, failed: 0 });
const DAY_MS = 86_400_000;

const latencyBuckets = [
  { label: '< 1 min', limit: 60_000 },
  { label: '1–5 min', limit: 300_000 },
  { label: '5–30 min', limit: 1_800_000 },
  { label: '30–60 min', limit: 3_600_000 },
  { label: '1 hr or more', limit: Infinity },
];

export function getExecutionAttempts(events: readonly Event[]): EventExecutionHistory[] {
  return events.flatMap((event) => event.executionHistory ?? []);
}

export function formatRate(numerator: number, denominator: number) {
  return denominator ? `${((numerator / denominator) * 100).toFixed(1)}%` : '—';
}

export function formatDuration(ms: number | null) {
  if (ms === null) return '—';
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3_600_000) return `${(ms / 60_000).toFixed(1)} min`;
  return `${(ms / 3_600_000).toFixed(1)} hr`;
}

export function summarizeEvents(events: readonly Event[]) {
  const statuses = { SCHEDULED: 0, PROCESSING: 0, PROCESSED: 0, DEAD: 0 };
  const outcomes = emptyOutcomes();
  const byScope = new Map<string, Outcomes>();
  const byType = new Map<string, number>();
  const byDay = new Map<string, Outcomes & { created: number }>();
  const latencies: number[] = [];
  const latency = latencyBuckets.map(({ label }) => ({ label, count: 0 }));
  let eventsWithAttempts = 0;
  let eventsWithSuccess = 0;

  function dayFor(timestamp: string) {
    const ms = Date.parse(timestamp);
    if (!Number.isFinite(ms)) return undefined;
    const date = new Date(ms).toISOString().slice(0, 10);
    const day = byDay.get(date) ?? { created: 0, ...emptyOutcomes() };
    byDay.set(date, day);
    return day;
  }

  for (const event of events) {
    statuses[event.status]++;
    const createdDay = dayFor(event.createdAt);
    if (createdDay) createdDay.created++;

    const type = event.eventType?.code ?? event.eventTypeId ?? 'Unknown';
    byType.set(type, (byType.get(type) ?? 0) + 1);

    const attempts = event.executionHistory ?? [];
    if (!attempts.length) continue;
    eventsWithAttempts++;
    const scope = scopeLabel(event.scope);
    const scopeOutcomes = byScope.get(scope) ?? emptyOutcomes();
    byScope.set(scope, scopeOutcomes);

    let firstSuccess = Infinity;
    let hasSuccess = false;
    for (const attempt of attempts) {
      const outcome = attempt.isSuccess ? 'succeeded' : 'failed';
      outcomes[outcome]++;
      scopeOutcomes[outcome]++;
      const executedDay = dayFor(attempt.executedAt);
      if (executedDay) executedDay[outcome]++;

      if (attempt.isSuccess) {
        hasSuccess = true;
        const executedAt = Date.parse(attempt.executedAt);
        if (Number.isFinite(executedAt)) firstSuccess = Math.min(firstSuccess, executedAt);
      }
    }

    if (hasSuccess) eventsWithSuccess++;
    const elapsed = firstSuccess - Date.parse(event.createdAt);
    if (Number.isFinite(elapsed) && elapsed >= 0) {
      latencies.push(elapsed);
      const bucket = latencyBuckets.findIndex(({ limit }) => elapsed < limit);
      latency[bucket].count++;
    }
  }

  latencies.sort((a, b) => a - b);
  const p95 = latencies[Math.ceil(latencies.length * 0.95) - 1] ?? null;

  return {
    statuses,
    outcomes,
    eventsWithAttempts,
    eventsWithSuccess,
    byDay,
    byScope: [...byScope].map(([label, counts]) => ({ label, ...counts })),
    topTypes: [...byType]
      .sort(
        ([codeA, countA], [codeB, countB]) => countB - countA || codeA.localeCompare(codeB),
      )
      .slice(0, 8)
      .map(([label, count]) => ({ label, count })),
    latency,
    latencyCount: latencies.length,
    p95,
  };
}

export function recentActivity(
  byDay: ReturnType<typeof summarizeEvents>['byDay'],
  days: number,
  now = new Date(),
) {
  const lastDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(lastDay - (days - 1 - index) * DAY_MS).toISOString().slice(0, 10);
    return { date, ...(byDay.get(date) ?? { created: 0, ...emptyOutcomes() }) };
  });
}
