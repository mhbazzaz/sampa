import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle,
  ChevronRight,
  Clock,
  Percent,
  Timer,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/Card";
import { ErrorState } from "@/components/ErrorState";
import { FullPageSpinner } from "@/components/Spinner";
import { api } from "@/services/api";

import type { Event, EventExecutionHistory, EventType } from "@/types";

const chartTooltipStyle = {
  borderRadius: "12px",
  border: "1px solid #e2e8f0",
  boxShadow: "0 8px 24px -8px rgb(15 23 42 / 0.16)",
  fontSize: "12px",
  padding: "10px 14px",
};

export function AnalyticsPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [history, setHistory] = useState<EventExecutionHistory[]>([]);
  const [types, setTypes] = useState<EventType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    Promise.all([
      api.getEvents({ skip: 0, take: 1000 }),
      api.getExecutionHistory({ skip: 0, take: 1000 }),
      api.getEventTypes({ skip: 0, take: 100 }),
    ])
      .then(([evt, hist, typ]) => {
        if (!isMounted) return;

        setEvents(Array.isArray(evt?.data) ? evt.data : []);
        setHistory(Array.isArray(hist?.data) ? hist.data : []);
        setTypes(Array.isArray(typ?.data) ? typ.data : []);
      })
      .catch((e: unknown) => {
        if (!isMounted) return;

        setError(
          e instanceof Error ? e.message : "Failed to load analytics data",
        );
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Computed analytics

  const successRate = useMemo(() => {
    if (history.length === 0) return 0;

    return Math.round(
      (history.filter((h) => h?.isSuccess === true).length / history.length) *
        100,
    );
  }, [history]);

  const processingTime = useMemo(() => {
    const times: number[] = [];

    events.forEach((e) => {
      if (
        typeof e?.createdAt !== "string" ||
        typeof e?.processedAt !== "string"
      ) {
        return;
      }

      const createdAt = new Date(e.createdAt).getTime();
      const processedAt = new Date(e.processedAt).getTime();

      if (!Number.isFinite(createdAt) || !Number.isFinite(processedAt)) {
        return;
      }

      const diff = processedAt - createdAt;

      if (diff >= 0 && diff < 3_600_000) {
        times.push(diff);
      }
    });

    if (times.length === 0) {
      return { avg: 0, min: 0, max: 0, p95: 0 };
    }

    times.sort((a, b) => a - b);

    const avg = Math.round(
      times.reduce((sum, time) => sum + time, 0) / times.length,
    );

    const p95 = times[Math.ceil(times.length * 0.95) - 1] ?? 0;

    return {
      avg,
      min: times[0] ?? 0,
      max: times[times.length - 1] ?? 0,
      p95,
    };
  }, [events]);

  const eventsByType = useMemo(() => {
    const map = new Map<string, number>();

    events.forEach((e) => {
      const type = types.find((t) => t?.id === e?.eventTypeId);

      const label =
        typeof type?.code === "string" && type.code.length > 0
          ? type.code.replace("ASSESSMENT_REQUEST_", "AR_")
          : "Unknown";

      map.set(label, (map.get(label) ?? 0) + 1);
    });

    return Array.from(map.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [events, types]);

  const timelineData = useMemo(() => {
    const byDay: Record<
      string,
      { date: string; events: number; success: number; failure: number }
    > = {};

    events.forEach((e) => {
      if (typeof e?.createdAt !== "string" || !e.createdAt.trim()) {
        return;
      }

      const day = e.createdAt.substring(0, 10);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        return;
      }

      if (!byDay[day]) {
        byDay[day] = {
          date: day,
          events: 0,
          success: 0,
          failure: 0,
        };
      }

      byDay[day].events += 1;
    });

    history.forEach((h) => {
      if (typeof h?.executedAt !== "string" || !h.executedAt.trim()) {
        return;
      }

      const day = h.executedAt.substring(0, 10);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        return;
      }

      if (!byDay[day]) {
        byDay[day] = {
          date: day,
          events: 0,
          success: 0,
          failure: 0,
        };
      }

      if (h.isSuccess) {
        byDay[day].success += 1;
      } else {
        byDay[day].failure += 1;
      }
    });

    return Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date));
  }, [events, history]);

  const retryRate = useMemo(() => {
    if (events.length === 0) return 0;

    return Math.round(
      (events.filter((e) => (e?.retryAttempt ?? 0) > 0).length /
        events.length) *
        100,
    );
  }, [events]);

  const successfulAttempts = history.filter((h) => h?.isSuccess).length;

  const failedAttempts = history.filter((h) => !h?.isSuccess).length;

  if (loading) return <FullPageSpinner />;
  if (error) return <ErrorState message={error} />;

  return (
    <div className="min-h-full bg-[#f7f9f8]">
      <div className="mx-auto max-w-7xl animate-fade-in space-y-7 p-4 sm:p-6 lg:p-8">
        {/* Header */}

        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-400">
              <span>Notification Management</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-emerald-700">Analytics</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Analytics
            </h1>

            <p className="mt-1.5 text-sm text-slate-500">
              Understand notification performance, delivery trends, and
              processing efficiency.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm sm:self-auto">
            <CalendarDays className="h-4 w-4 text-emerald-700" />
            <span className="text-xs font-semibold text-slate-600">
              Performance overview
            </span>
          </div>
        </div>

        {/* KPI cards */}

        <section>
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-800">
              Key performance indicators
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Summary of notification system performance
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Total Events"
              value={events.length.toLocaleString()}
              description="Loaded notification events"
              icon={<BarChart3 className="h-5 w-5" />}
              iconClass="bg-slate-100 text-slate-600"
            />

            <MetricCard
              label="Success Rate"
              value={`${successRate}%`}
              description={`${successfulAttempts.toLocaleString()} successful executions`}
              icon={<Percent className="h-5 w-5" />}
              iconClass="bg-emerald-50 text-emerald-700"
              valueClass="text-emerald-700"
            />

            <MetricCard
              label="Avg Processing"
              value={`${(processingTime.avg / 1000).toFixed(1)}s`}
              description="Average creation-to-dispatch time"
              icon={<Clock className="h-5 w-5" />}
              iconClass="bg-slate-100 text-slate-600"
            />

            <MetricCard
              label="Retry Rate"
              value={`${retryRate}%`}
              description="Events with at least one retry"
              icon={<TrendingUp className="h-5 w-5" />}
              iconClass="bg-amber-50 text-amber-700"
            />
          </div>
        </section>

        {/* Event volume timeline */}

        <section>
          <div className="mb-3 flex items-center gap-2">
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
              <Activity className="h-4 w-4" />
            </div>

            <div>
              <h2 className="text-sm font-semibold text-slate-800">
                Event activity
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Daily notification volume and execution outcomes
              </p>
            </div>
          </div>

          <Card>
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Events Over Time
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Daily volume with success and failure breakdown
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <DataPill label="Events" color="bg-slate-500" />
                <DataPill label="Success" color="bg-emerald-600" />
                <DataPill label="Failure" color="bg-red-500" />
              </div>
            </div>

            <div className="p-4 sm:p-6">
              {timelineData.length > 0 ? (
                <ResponsiveContainer width="100%" height={320}>
                  <AreaChart
                    data={timelineData}
                    margin={{ top: 12, right: 12, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="analyticsEvents"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#64748b"
                          stopOpacity={0.18}
                        />
                        <stop
                          offset="95%"
                          stopColor="#64748b"
                          stopOpacity={0}
                        />
                      </linearGradient>

                      <linearGradient
                        id="analyticsSuccess"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#059669"
                          stopOpacity={0.2}
                        />
                        <stop
                          offset="95%"
                          stopColor="#059669"
                          stopOpacity={0}
                        />
                      </linearGradient>

                      <linearGradient
                        id="analyticsFailure"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#dc2626"
                          stopOpacity={0.14}
                        />
                        <stop
                          offset="95%"
                          stopColor="#dc2626"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>

                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#e2e8f0"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: "#94a3b8" }}
                      tickFormatter={(v) =>
                        typeof v === "string" ? v.substring(5) : ""
                      }
                      dy={8}
                    />

                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: "#94a3b8" }}
                      allowDecimals={false}
                    />

                    <Tooltip contentStyle={chartTooltipStyle} />

                    <Legend
                      verticalAlign="bottom"
                      height={35}
                      iconType="circle"
                      iconSize={8}
                      wrapperStyle={{
                        fontSize: "11px",
                        color: "#64748b",
                      }}
                    />

                    <Area
                      type="monotone"
                      dataKey="events"
                      name="Events"
                      stroke="#64748b"
                      strokeWidth={2}
                      fill="url(#analyticsEvents)"
                    />

                    <Area
                      type="monotone"
                      dataKey="success"
                      name="Success"
                      stroke="#059669"
                      strokeWidth={2.5}
                      fill="url(#analyticsSuccess)"
                    />

                    <Area
                      type="monotone"
                      dataKey="failure"
                      name="Failure"
                      stroke="#dc2626"
                      strokeWidth={1.8}
                      strokeDasharray="5 3"
                      fill="url(#analyticsFailure)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <ChartEmptyState />
              )}
            </div>
          </Card>
        </section>

        {/* Detailed analytics */}

        <section>
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-800">
              Performance breakdown
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Event categories and processing efficiency
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* Top event types */}

            <Card>
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    Top Event Types
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Most frequent notification categories
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700">
                  <BarChart3 className="h-4 w-4" />
                </div>
              </div>

              <div className="p-4 sm:p-6">
                {eventsByType.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart
                      data={eventsByType}
                      layout="vertical"
                      margin={{ top: 5, right: 12, left: 8, bottom: 5 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#e2e8f0"
                        horizontal={false}
                      />

                      <XAxis
                        type="number"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                        allowDecimals={false}
                      />

                      <YAxis
                        type="category"
                        dataKey="code"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "#64748b" }}
                        width={145}
                      />

                      <Tooltip contentStyle={chartTooltipStyle} />

                      <Bar
                        dataKey="count"
                        name="Events"
                        fill="#059669"
                        radius={[0, 6, 6, 0]}
                        maxBarSize={24}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartEmptyState />
                )}
              </div>
            </Card>

            {/* Processing time */}

            <Card>
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    Processing Time
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Time from event creation to dispatch
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700">
                  <Timer className="h-4 w-4" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-5 sm:gap-4 sm:p-6">
                <ProcessingMetric
                  label="Minimum"
                  value={processingTime.min}
                  description="Fastest dispatch"
                  variant="success"
                />

                <ProcessingMetric
                  label="Average"
                  value={processingTime.avg}
                  description="Mean processing time"
                  variant="default"
                />

                <ProcessingMetric
                  label="P95"
                  value={processingTime.p95}
                  description="95th percentile"
                  variant="warning"
                />

                <ProcessingMetric
                  label="Maximum"
                  value={processingTime.max}
                  description="Slowest dispatch"
                  variant="danger"
                />
              </div>

              {/* Success rate */}

              <div className="border-t border-slate-100 px-5 py-5 sm:px-6">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-emerald-600" />
                    <span className="text-xs font-semibold text-slate-700">
                      Execution success rate
                    </span>
                  </div>

                  <span className="text-lg font-bold tabular-nums text-emerald-700">
                    {successRate}%
                  </span>
                </div>

                <div
                  className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-valuenow={successRate}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Execution success rate"
                >
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-700"
                    style={{ width: `${successRate}%` }}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {successfulAttempts.toLocaleString()} succeeded
                  </span>

                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                    {failedAttempts.toLocaleString()} failed
                  </span>

                  <span>{history.length.toLocaleString()} total attempts</span>
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* Footer */}

        <div className="flex items-center justify-between border-t border-slate-200/70 pt-4">
          <p className="text-[11px] text-slate-400">
            Notification Management Analytics
          </p>

          <p className="text-[11px] text-slate-400">
            Based on {events.length.toLocaleString()} events and{" "}
            {history.length.toLocaleString()} execution records
          </p>
        </div>
      </div>
    </div>
  );
}

// Reusable metric card

function MetricCard({
  label,
  value,
  description,
  icon,
  iconClass,
  valueClass = "text-slate-900",
}: {
  label: string;
  value: string;
  description: string;
  icon: React.ReactNode;
  iconClass: string;
  valueClass?: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_8px_24px_-10px_rgba(15,23,42,0.16)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>

          <p
            className={`mt-2 truncate text-2xl font-bold tracking-tight ${valueClass}`}
          >
            {value}
          </p>
        </div>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
        >
          {icon}
        </div>
      </div>

      <p className="mt-3 truncate text-[11px] text-slate-400">{description}</p>

      <div className="absolute bottom-0 left-0 h-[2px] w-0 bg-emerald-600 transition-all duration-300 group-hover:w-full" />
    </div>
  );
}

// Processing time metric

function ProcessingMetric({
  label,
  value,
  description,
  variant,
}: {
  label: string;
  value: number;
  description: string;
  variant: "success" | "default" | "warning" | "danger";
}) {
  const variants = {
    success: {
      value: "text-emerald-700",
      icon: "bg-emerald-50 text-emerald-700",
      iconElement: <Zap className="h-3.5 w-3.5" />,
    },
    default: {
      value: "text-slate-900",
      icon: "bg-slate-100 text-slate-600",
      iconElement: <Clock className="h-3.5 w-3.5" />,
    },
    warning: {
      value: "text-amber-700",
      icon: "bg-amber-50 text-amber-700",
      iconElement: <TrendingUp className="h-3.5 w-3.5" />,
    },
    danger: {
      value: "text-red-700",
      icon: "bg-red-50 text-red-600",
      iconElement: <AlertTriangle className="h-3.5 w-3.5" />,
    },
  };

  const style = variants[variant];

  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition-colors hover:border-emerald-100 hover:bg-emerald-50/30">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          {label}
        </span>

        <span
          className={`flex h-7 w-7 items-center justify-center rounded-lg ${style.icon}`}
        >
          {style.iconElement}
        </span>
      </div>

      <p
        className={`text-2xl font-bold tracking-tight tabular-nums ${style.value}`}
      >
        {value.toLocaleString()}
        <span className="ml-1 text-xs font-medium text-slate-400">ms</span>
      </p>

      <p className="mt-1.5 text-[10px] text-slate-400">{description}</p>
    </div>
  );
}

// Chart legend pill

function DataPill({ label, color }: { label: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[10px] font-medium text-slate-500">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {label}
    </span>
  );
}

// Chart empty state

function ChartEmptyState() {
  return (
    <div className="flex h-[300px] flex-col items-center justify-center text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <BarChart3 className="h-5 w-5" />
      </div>

      <p className="text-sm font-medium text-slate-600">
        No analytics data available
      </p>

      <p className="mt-1 text-xs text-slate-400">
        Data will appear here when notification activity is recorded
      </p>
    </div>
  );
}
