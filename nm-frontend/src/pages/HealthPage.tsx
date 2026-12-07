import {
  Activity,
  AlertTriangle,
  Braces,
  CheckCircle,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Database,
  RefreshCw,
  Server,
  ShieldCheck,
  Timer,
  XCircle,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Card } from "@/components/Card";
import { ErrorState } from "@/components/ErrorState";
import { FullPageSpinner } from "@/components/Spinner";
import { api } from "@/services/api";

import type { HealthStatus, WorkerMetrics } from "@/types";

import { formatDate, formatRelative } from "@/utils/format";

export function HealthPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [metrics, setMetrics] = useState<WorkerMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const fetchAll = async () => {
    setLoading(true);
    setError(null);

    try {
      const [h, m] = await Promise.allSettled([
        api.getHealth(),
        api.getMetrics(),
      ]);

      const errors: string[] = [];

      if (h.status === "fulfilled") {
        setHealth(h.value);
      } else {
        errors.push(
          h.reason instanceof Error
            ? h.reason.message
            : "Failed to retrieve system health.",
        );
      }

      if (m.status === "fulfilled") {
        setMetrics(m.value.worker);
      } else {
        errors.push(
          m.reason instanceof Error
            ? m.reason.message
            : "Failed to retrieve worker metrics.",
        );
      }

      if (errors.length > 0) {
        throw new Error(errors.join(" "));
      }

      setLastRefresh(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load health data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();

    const interval = setInterval(fetchAll, 30_000);

    return () => clearInterval(interval);
  }, []);

  if (loading && !health) {
    return <FullPageSpinner />;
  }

  if (error && !health) {
    return <ErrorState message={error} onRetry={fetchAll} />;
  }

  const isHealthy = health?.status === "healthy";
  const isDbUp = health?.checks?.database === "up";

  const successRate =
    metrics && metrics.totalProcessed > 0
      ? Math.round((metrics.totalSucceeded / metrics.totalProcessed) * 100)
      : 0;

  const workerMetrics = metrics
    ? [
        {
          label: "Total Processed",
          value: metrics.totalProcessed,
          description: "Total worker executions",
          icon: <Activity className="h-4 w-4" />,
          iconClass: "bg-slate-100 text-slate-600",
          valueClass: "text-slate-900",
        },
        {
          label: "Succeeded",
          value: metrics.totalSucceeded,
          description: "Successfully completed",
          icon: <CheckCircle className="h-4 w-4" />,
          iconClass: "bg-emerald-50 text-emerald-700",
          valueClass: "text-emerald-700",
        },
        {
          label: "Failed",
          value: metrics.totalFailed,
          description: "Unsuccessful executions",
          icon: <XCircle className="h-4 w-4" />,
          iconClass: "bg-red-50 text-red-600",
          valueClass: "text-red-700",
        },
        {
          label: "Recovered",
          value: metrics.totalRecovered,
          description: "Recovered executions",
          icon: <Zap className="h-4 w-4" />,
          iconClass: "bg-amber-50 text-amber-700",
          valueClass: "text-amber-700",
        },
      ]
    : [];

  return (
    <div className="min-h-full bg-[#f7f9f8]">
      <div className="mx-auto max-w-7xl animate-fade-in space-y-7 p-4 sm:p-6 lg:p-8">
        {/* Header */}

        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-400">
              <span>Notification Management</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-emerald-700">System Health</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              System Health
            </h1>

            <p className="mt-1.5 text-sm text-slate-500">
              Monitor application availability, database connectivity, and
              worker performance.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-sm transition-all hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Refreshing..." : "Refresh status"}
          </button>
        </div>

        {/* Refresh information */}

        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Timer className="h-4 w-4" />
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700">
                Automatic monitoring enabled
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Health status refreshes automatically every 30 seconds
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Clock className="h-3.5 w-3.5" />

            <span>
              Last checked:{" "}
              <span className="font-semibold text-slate-600">
                {lastRefresh ? formatRelative(lastRefresh.toISOString()) : "—"}
              </span>
            </span>
          </div>
        </div>

        {/* Partial error */}

        {error && health && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />

            <div>
              <p className="text-xs font-semibold text-amber-800">
                Some monitoring data could not be refreshed
              </p>
              <p className="mt-1 text-xs text-amber-700">{error}</p>
            </div>
          </div>
        )}

        {/* Service health */}

        <section>
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-800">
              Service availability
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Current status of application components
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Application status */}

            <HealthStatusCard
              title="Application"
              status={health?.status ?? "Unknown"}
              description="Overall application health"
              icon={<Server className="h-5 w-5" />}
              healthy={isHealthy}
            />

            {/* Database status */}

            <HealthStatusCard
              title="Database"
              status={health?.checks?.database ?? "Unknown"}
              description="Database connectivity"
              icon={<Database className="h-5 w-5" />}
              healthy={isDbUp}
            />

            {/* Worker status */}

            <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)] transition-all hover:border-emerald-200 hover:shadow-md">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Background Worker
                  </p>

                  <div className="mt-3 flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        metrics ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    />

                    <span
                      className={`text-xl font-bold ${
                        metrics ? "text-emerald-700" : "text-slate-400"
                      }`}
                    >
                      {metrics ? "Available" : "Unknown"}
                    </span>
                  </div>
                </div>

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <Cpu className="h-5 w-5" />
                </div>
              </div>

              <p className="mt-4 text-[11px] text-slate-400">
                {metrics?.lastRunAt
                  ? `Last execution ${formatRelative(metrics.lastRunAt)}`
                  : "Worker execution information unavailable"}
              </p>

              <div className="absolute bottom-0 left-0 h-[2px] w-full bg-slate-100">
                <div
                  className={`h-full transition-all ${
                    metrics ? "w-full bg-emerald-500" : "w-0"
                  }`}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Worker metrics */}

        {metrics && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                <Activity className="h-4 w-4" />
              </div>

              <div>
                <h2 className="text-sm font-semibold text-slate-800">
                  Worker performance
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  In-memory execution counters
                </p>
              </div>
            </div>

            <Card>
              <div className="flex flex-col justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    Worker Metrics
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Counters reset whenever the service restarts
                  </p>
                </div>

                <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] font-medium text-slate-500">
                  <Activity className="h-3 w-3" />
                  Runtime metrics
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-4">
                {workerMetrics.map((item) => (
                  <WorkerMetricCard key={item.label} {...item} />
                ))}
              </div>

              {/* Success rate */}

              {metrics.totalProcessed > 0 && (
                <div className="border-t border-slate-100 px-5 py-5 sm:px-6">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:p-5">
                    <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />

                        <span className="text-xs font-semibold text-slate-700">
                          Session Success Rate
                        </span>
                      </div>

                      <span className="text-xl font-bold tabular-nums text-emerald-700">
                        {successRate}%
                      </span>
                    </div>

                    <div
                      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
                      role="progressbar"
                      aria-valuenow={successRate}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Worker session success rate"
                    >
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all duration-700"
                        style={{ width: `${successRate}%` }}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>
                        {metrics.totalSucceeded.toLocaleString()} successful
                      </span>

                      <span>{metrics.totalFailed.toLocaleString()} failed</span>

                      <span>
                        {metrics.totalProcessed.toLocaleString()} processed
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </section>
        )}

        {/* Raw health response */}

        {health && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                <Braces className="h-4 w-4" />
              </div>

              <div>
                <h2 className="text-sm font-semibold text-slate-800">
                  Diagnostic information
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Raw response returned by the health endpoint
                </p>
              </div>
            </div>

            <Card>
              <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    Raw Health Response
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Application diagnostic payload
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    navigator.clipboard.writeText(
                      JSON.stringify(health, null, 2),
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy JSON
                </button>
              </div>

              <div className="p-4 sm:p-6">
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#111827]">
                  <div className="flex items-center justify-between border-b border-slate-700/70 bg-[#1e293b] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-red-400" />
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    </div>

                    <span className="font-mono text-[10px] text-slate-400">
                      health-response.json
                    </span>

                    <Braces className="h-3.5 w-3.5 text-slate-500" />
                  </div>

                  <pre className="max-h-[420px] overflow-auto p-4 font-mono text-xs leading-6 text-emerald-300 sm:p-5">
                    {JSON.stringify(health, null, 2)}
                  </pre>
                </div>

                <div className="mt-3 flex flex-col gap-1 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Response timestamp: {formatDate(health.timestamp)}
                  </span>

                  <span>
                    Last refreshed: {formatRelative(lastRefresh.toISOString())}
                  </span>
                </div>
              </div>
            </Card>
          </section>
        )}

        {/* Footer */}

        <div className="flex items-center justify-between border-t border-slate-200/70 pt-4">
          <p className="text-[11px] text-slate-400">
            Notification Management · System Monitoring
          </p>

          <p className="text-[11px] text-slate-400">
            Refresh interval: 30 seconds
          </p>
        </div>
      </div>
    </div>
  );
}

// Service health card

function HealthStatusCard({
  title,
  status,
  description,
  icon,
  healthy,
}: {
  title: string;
  status: string;
  description: string;
  icon: React.ReactNode;
  healthy: boolean;
}) {
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border bg-white p-5 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)] transition-all hover:-translate-y-0.5 hover:shadow-md ${
        healthy
          ? "border-emerald-200/80 hover:border-emerald-300"
          : "border-red-200/80 hover:border-red-300"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {title}
          </p>

          <div className="mt-3 flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                healthy ? "bg-emerald-500" : "bg-red-500"
              }`}
            />

            <span
              className={`text-xl font-bold capitalize ${
                healthy ? "text-emerald-700" : "text-red-700"
              }`}
            >
              {status}
            </span>
          </div>
        </div>

        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
            healthy
              ? "bg-emerald-50 text-emerald-700"
              : "bg-red-50 text-red-600"
          }`}
        >
          {icon}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <p className="text-[11px] text-slate-400">{description}</p>

        <span
          className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
            healthy ? "text-emerald-600" : "text-red-600"
          }`}
        >
          {healthy ? (
            <>
              <CheckCircle className="h-3 w-3" />
              Operational
            </>
          ) : (
            <>
              <AlertTriangle className="h-3 w-3" />
              Attention
            </>
          )}
        </span>
      </div>

      <div
        className={`absolute bottom-0 left-0 h-[2px] w-full ${
          healthy ? "bg-emerald-500" : "bg-red-500"
        }`}
      />
    </div>
  );
}

// Worker metric card

function WorkerMetricCard({
  label,
  value,
  description,
  icon,
  iconClass,
  valueClass,
}: {
  label: string;
  value: number;
  description: string;
  icon: React.ReactNode;
  iconClass: string;
  valueClass: string;
}) {
  return (
    <div className="group rounded-xl border border-slate-100 bg-white p-4 transition-all hover:border-emerald-200 hover:bg-emerald-50/20">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>

        <div
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${iconClass}`}
        >
          {icon}
        </div>
      </div>

      <p
        className={`mt-3 text-2xl font-bold tracking-tight tabular-nums ${valueClass}`}
      >
        {value.toLocaleString()}
      </p>

      <p className="mt-1.5 text-[10px] text-slate-400">{description}</p>
    </div>
  );
}
