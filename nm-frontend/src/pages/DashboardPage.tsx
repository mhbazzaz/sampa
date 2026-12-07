import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle,
  ChevronRight,
  Clock,
  Inbox,
  Mail,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/Card";
import { ErrorState } from "@/components/ErrorState";
import { FullPageSpinner } from "@/components/Spinner";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/services/api";

import type {
  Event,
  EventExecutionHistory,
  EventStatus,
  WorkerMetrics,
} from "@/types";

import { formatRelative, parseEventPayload } from "@/utils/format";

const STATUS_COLORS: Record<EventStatus, string> = {
  SCHEDULED: "#64748b",
  PROCESSING: "#d97706",
  PROCESSED: "#059669",
  DEAD: "#dc2626",
};

const chartTooltipStyle = {
  borderRadius: "10px",
  border: "1px solid #e2e8f0",
  boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
  fontSize: "12px",
  padding: "10px 14px",
};

export function DashboardPage() {
  const navigate = useNavigate();

  const [events, setEvents] = useState<Event[]>([]);
  const [history, setHistory] = useState<EventExecutionHistory[]>([]);
  const [metrics, setMetrics] = useState<WorkerMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    Promise.all([
      api.getEvents({ skip: 0, take: 500 }),
      api.getExecutionHistory({ skip: 0, take: 500 }),
      api.getMetrics().catch(() => null),
    ])
      .then(([evt, hist, met]) => {
        if (!isMounted) return;

        setEvents(Array.isArray(evt?.data) ? evt.data : []);
        setHistory(Array.isArray(hist?.data) ? hist.data : []);
        setMetrics(met?.worker ?? null);
      })
      .catch((e: unknown) => {
        if (!isMounted) return;

        setError(
          e instanceof Error
            ? e.message
            : "An unexpected error occurred while loading dashboard data.",
        );
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Derived statistics

  const stats = useMemo(() => {
    const byStatus = events.reduce(
      (acc, event) => {
        if (event.status) {
          acc[event.status] = (acc[event.status] ?? 0) + 1;
        }

        return acc;
      },
      {} as Record<EventStatus, number>,
    );

    const processed = byStatus.PROCESSED ?? 0;

    const successRate =
      events.length > 0 ? Math.round((processed / events.length) * 100) : 0;

    return {
      byStatus,
      successRate,
      total: events.length,
    };
  }, [events]);

  const statusChartData = useMemo(
    () =>
      (Object.entries(stats.byStatus) as [EventStatus, number][]).map(
        ([status, count]) => ({
          name: status,
          value: count,
        }),
      ),
    [stats.byStatus],
  );

  // Execution timeline

  const timelineData = useMemo(() => {
    const byDay: Record<
      string,
      {
        date: string;
        success: number;
        failure: number;
      }
    > = {};

    history.forEach((h) => {
      const executedAt = typeof h.executedAt === "string" ? h.executedAt : "";

      if (!executedAt) return;

      const day = executedAt.slice(0, 10);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;

      if (!byDay[day]) {
        byDay[day] = {
          date: day,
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
  }, [history]);

  // Recent events

  const recentEvents = useMemo(
    () =>
      [...events]
        .sort((a, b) => {
          const dateA = typeof a.createdAt === "string" ? a.createdAt : "";
          const dateB = typeof b.createdAt === "string" ? b.createdAt : "";

          return dateB.localeCompare(dateA);
        })
        .slice(0, 10),
    [events],
  );

  if (loading) {
    return <FullPageSpinner />;
  }

  if (error) {
    return <ErrorState message={error} />;
  }

  return (
    <div className="min-h-full bg-[#f7f9f8]">
      <div className="mx-auto max-w-[1600px] space-y-7 p-4 sm:p-6 lg:p-8">
        {/* Page header */}

        <header className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-400">
              <span>Notification Management</span>
              <ChevronRight className="h-3 w-3" />
              <span className="font-semibold text-emerald-700">Dashboard</span>
            </div>

            <h1 className="text-[26px] font-bold tracking-tight text-slate-900 sm:text-3xl">
              Dashboard Overview
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Monitor notification activity, delivery performance, and
              background worker execution from one place.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:self-auto">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Activity className="h-[18px] w-[18px]" />
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-800">
                Operational overview
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Dashboard data loaded
              </p>
            </div>
          </div>
        </header>

        {/* Event overview */}

        <section>
          <SectionHeading
            title="Event overview"
            description="Key notification delivery indicators"
            icon={<BarChart3 />}
            trailing={
              <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-500">
                {stats.total.toLocaleString()} events loaded
              </span>
            }
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Total events"
              value={stats.total.toLocaleString()}
              description="Notification events retrieved"
              icon={<Mail />}
              accent="slate"
            />

            <MetricCard
              label="Successfully processed"
              value={(stats.byStatus.PROCESSED ?? 0).toLocaleString()}
              description="Events with processed status"
              icon={<CheckCircle />}
              accent="green"
            />

            <MetricCard
              label="Success rate"
              value={`${stats.successRate}%`}
              description="Processed events / total events"
              icon={<TrendingUp />}
              accent="green"
              valueClass="text-emerald-700"
            />

            <MetricCard
              label="Dead events"
              value={(stats.byStatus.DEAD ?? 0).toLocaleString()}
              description="Events requiring attention"
              icon={<XCircle />}
              accent="red"
            />
          </div>
        </section>

        {/* Worker performance */}

        {metrics && (
          <section>
            <SectionHeading
              title="Worker performance"
              description="Background notification processing metrics"
              icon={<Activity />}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Total processed"
                value={metrics.totalProcessed.toLocaleString()}
                description="Total worker executions"
                icon={<Activity />}
                accent="slate"
                compact
              />

              <MetricCard
                label="Succeeded"
                value={metrics.totalSucceeded.toLocaleString()}
                description="Successful worker executions"
                icon={<CheckCircle />}
                accent="green"
                compact
              />

              <MetricCard
                label="Failed"
                value={metrics.totalFailed.toLocaleString()}
                description="Failed worker executions"
                icon={<AlertTriangle />}
                accent="amber"
                compact
              />

              <MetricCard
                label="Last execution"
                value={
                  metrics.lastRunAt ? formatRelative(metrics.lastRunAt) : "—"
                }
                description="Most recent worker execution"
                icon={<Clock />}
                accent="slate"
                compact
              />
            </div>
          </section>
        )}

        {/* Analytics */}

        <section>
          <SectionHeading
            title="Analytics"
            description="Distribution and execution trends"
            icon={<TrendingUp />}
          />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* Event status distribution */}

            <Card>
              <ChartHeader
                title="Event status distribution"
                description="Current breakdown of notification events"
                icon={<Activity />}
              />

              <div className="p-4 sm:p-6">
                {statusChartData.length > 0 ? (
                  <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[1fr_150px]">
                    <div className="min-w-0">
                      <ResponsiveContainer width="100%" height={270}>
                        <PieChart>
                          <Pie
                            data={statusChartData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={100}
                            innerRadius={68}
                            paddingAngle={3}
                            stroke="white"
                            strokeWidth={4}
                            label={({ percent }) =>
                              percent > 0.04
                                ? `${Math.round(percent * 100)}%`
                                : ""
                            }
                            labelLine={false}
                          >
                            {statusChartData.map((entry, index) => (
                              <Cell
                                key={`${entry.name}-${index}`}
                                fill={STATUS_COLORS[entry.name as EventStatus]}
                              />
                            ))}
                          </Pie>

                          <Tooltip contentStyle={chartTooltipStyle} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-4">
                      {statusChartData.map((entry) => (
                        <div
                          key={entry.name}
                          className="flex items-center justify-between gap-3"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor:
                                  STATUS_COLORS[entry.name as EventStatus],
                              }}
                            />

                            <span className="truncate text-[11px] font-medium text-slate-500">
                              {entry.name}
                            </span>
                          </div>

                          <span className="text-xs font-bold tabular-nums text-slate-800">
                            {entry.value.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <ChartEmptyState />
                )}
              </div>
            </Card>

            {/* Execution timeline */}

            <Card>
              <ChartHeader
                title="Execution timeline"
                description="Successful and failed dispatches by day"
                icon={<TrendingUp />}
              />

              <div className="p-4 sm:p-6">
                {timelineData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                      data={timelineData}
                      margin={{ top: 12, right: 8, left: -18, bottom: 0 }}
                      barGap={5}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#e9eef0"
                        vertical={false}
                      />

                      <XAxis
                        dataKey="date"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                        tickFormatter={(value) =>
                          typeof value === "string" ? value.slice(5) : ""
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
                        height={32}
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{
                          fontSize: "11px",
                          color: "#64748b",
                        }}
                      />

                      <Bar
                        dataKey="success"
                        name="Success"
                        fill="#059669"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={32}
                      />

                      <Bar
                        dataKey="failure"
                        name="Failure"
                        fill="#dc2626"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={32}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartEmptyState />
                )}
              </div>
            </Card>
          </div>
        </section>

        {/* Recent events */}

        <Card>
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-700">
                <Inbox className="h-[18px] w-[18px]" />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Recent events
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Latest notification activity
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate("/events")}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 shadow-sm transition-all duration-150 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-100"
            >
              View all events
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentEvents.length > 0 ? (
            <>
              {/* Desktop table */}

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70">
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
                        Event
                      </th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
                        Recipient
                      </th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
                        Status
                      </th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
                        Created
                      </th>
                      <th className="w-12 px-6 py-3" />
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {recentEvents.map((event) => {
                      const payload = parseEventPayload(event.data);

                      const to = payload?.Email?.To?.[0] ?? "—";

                      const reqNum =
                        payload?.Template_Data?.RequestNumber ??
                        (typeof event.sourceId === "string"
                          ? event.sourceId.slice(0, 8)
                          : "—");

                      const createdAt =
                        typeof event.createdAt === "string"
                          ? event.createdAt
                          : "";

                      return (
                        <tr
                          key={event.id}
                          onClick={() => navigate(`/events/${event.id}`)}
                          className="group cursor-pointer transition-colors hover:bg-slate-50/80"
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors group-hover:border-emerald-100 group-hover:bg-emerald-50 group-hover:text-emerald-700">
                                <Mail className="h-4 w-4" />
                              </div>

                              <div className="min-w-0">
                                <p className="max-w-[220px] truncate text-xs font-semibold text-slate-800 group-hover:text-emerald-700">
                                  {reqNum}
                                </p>
                                <p className="mt-1 text-[10px] text-slate-400">
                                  ID: {event.id.slice(0, 8)}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="max-w-[240px] truncate px-6 py-4 text-xs text-slate-500">
                            {to}
                          </td>

                          <td className="px-6 py-4">
                            <StatusBadge status={event.status} size="sm" />
                          </td>

                          <td className="whitespace-nowrap px-6 py-4 text-xs text-slate-400">
                            {createdAt ? formatRelative(createdAt) : "—"}
                          </td>

                          <td className="px-6 py-4">
                            <ChevronRight className="h-4 w-4 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile event list */}

              <div className="divide-y divide-slate-100 md:hidden">
                {recentEvents.map((event) => {
                  const payload = parseEventPayload(event.data);
                  const to = payload?.Email?.To?.[0] ?? "—";

                  const reqNum =
                    payload?.Template_Data?.RequestNumber ??
                    (typeof event.sourceId === "string"
                      ? event.sourceId.slice(0, 8)
                      : "—");

                  const createdAt =
                    typeof event.createdAt === "string" ? event.createdAt : "";

                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => navigate(`/events/${event.id}`)}
                      className="flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500">
                        <Mail className="h-4 w-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-xs font-semibold text-slate-800">
                            {reqNum}
                          </p>
                          <StatusBadge status={event.status} size="sm" />
                        </div>

                        <p className="mt-1 truncate text-[11px] text-slate-400">
                          {to}
                        </p>

                        <p className="mt-1 text-[10px] text-slate-400">
                          {createdAt ? formatRelative(createdAt) : "—"}
                        </p>
                      </div>

                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="py-10">
              <ChartEmptyState message="No recent events found" />
            </div>
          )}
        </Card>

        {/* Footer */}

        <footer className="flex flex-col justify-between gap-2 border-t border-slate-200/80 pt-4 sm:flex-row sm:items-center">
          <p className="text-[11px] text-slate-400">Notification Management</p>

          <p className="text-[11px] text-slate-400">
            Showing latest {recentEvents.length} events
          </p>
        </footer>
      </div>
    </div>
  );
}

// ------------------------------------------------------
// Section heading
// ------------------------------------------------------

function SectionHeading({
  title,
  description,
  icon,
  trailing,
}: {
  title: string;
  description: string;
  icon: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 [&>svg]:h-4 [&>svg]:w-4">
          {icon}
        </div>

        <div>
          <h2 className="text-sm font-semibold tracking-tight text-slate-800">
            {title}
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">{description}</p>
        </div>
      </div>

      {trailing}
    </div>
  );
}

// ------------------------------------------------------
// Metric card
// ------------------------------------------------------

function MetricCard({
  label,
  value,
  description,
  icon,
  accent,
  valueClass,
  compact = false,
}: {
  label: string;
  value: string;
  description: string;
  icon: ReactNode;
  accent: "slate" | "green" | "amber" | "red";
  valueClass?: string;
  compact?: boolean;
}) {
  const accentStyles = {
    slate: {
      icon: "border-slate-200 bg-slate-50 text-slate-600",
      line: "bg-slate-300",
    },
    green: {
      icon: "border-emerald-100 bg-emerald-50 text-emerald-700",
      line: "bg-emerald-500",
    },
    amber: {
      icon: "border-amber-100 bg-amber-50 text-amber-700",
      line: "bg-amber-500",
    },
    red: {
      icon: "border-red-100 bg-red-50 text-red-600",
      line: "bg-red-500",
    },
  };

  const style = accentStyles[accent];

  return (
    <div
      className={[
        "group relative overflow-hidden rounded-xl border border-slate-200/80 bg-white",
        "shadow-[0_1px_3px_rgba(15,23,42,0.04)]",
        "transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-200",
        "hover:shadow-[0_8px_24px_rgba(15,23,42,0.07)]",
        compact ? "p-4" : "p-5",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            {label}
          </p>

          <p
            className={[
              "mt-3 truncate font-bold leading-none tracking-tight tabular-nums",
              compact ? "text-xl" : "text-[28px]",
              valueClass ?? "text-slate-900",
            ].join(" ")}
          >
            {value}
          </p>
        </div>

        <div
          className={[
            "flex shrink-0 items-center justify-center rounded-xl border",
            compact ? "h-10 w-10" : "h-11 w-11",
            style.icon,
            "[&>svg]:h-[18px] [&>svg]:w-[18px]",
          ].join(" ")}
        >
          {icon}
        </div>
      </div>

      <p className="mt-4 truncate border-t border-slate-100 pt-3 text-[11px] text-slate-400">
        {description}
      </p>

      <div
        className={[
          "absolute bottom-0 left-0 h-[2px] w-0 transition-all duration-300 group-hover:w-full",
          style.line,
        ].join(" ")}
      />
    </div>
  );
}

// ------------------------------------------------------
// Chart header
// ------------------------------------------------------

function ChartHeader({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
      <div>
        <h3 className="text-[13px] font-semibold tracking-tight text-slate-900">
          {title}
        </h3>

        <p className="mt-1 text-xs text-slate-400">{description}</p>
      </div>

      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-700 [&>svg]:h-4 [&>svg]:w-4">
        {icon}
      </div>
    </div>
  );
}

// ------------------------------------------------------
// Chart empty state
// ------------------------------------------------------

function ChartEmptyState({
  message = "No data available",
}: {
  message?: string;
}) {
  return (
    <div className="flex h-[280px] flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
        <BarChart3 className="h-5 w-5" />
      </div>

      <p className="text-sm font-semibold text-slate-700">{message}</p>

      <p className="mt-1.5 text-xs text-slate-400">
        Data will appear here when available
      </p>
    </div>
  );
}
