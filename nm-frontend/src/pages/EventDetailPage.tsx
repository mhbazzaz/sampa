import { Card } from "@/components/Card";
import { ErrorState } from "@/components/ErrorState";
import { FullPageSpinner } from "@/components/Spinner";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/services/api";
import type { Event, EventExecutionHistory, EventType } from "@/types";
import {
  formatDate,
  formatRelative,
  parseEventPayload,
  providerLabel,
  scopeLabel,
} from "@/utils/format";
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Clock,
  Code2,
  Copy,
  Info,
  Mail,
  Tag,
  Timer,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [event, setEvent] = useState<Event | null>(null);
  const [eventType, setEventType] = useState<EventType | null>(null);
  const [history, setHistory] = useState<EventExecutionHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    setLoading(true);
    setError(null);

    Promise.all([
      api.getEvent(id),
      api.getExecutionHistory({ eventId: id, skip: 0, take: 100 }),
    ])
      .then(async ([evt, hist]) => {
        setEvent(evt);
        setHistory(hist.data);

        if (evt.eventTypeId) {
          api
            .getEventTypeById(evt.eventTypeId)
            .then(setEventType)
            .catch(() => {});
        }
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Failed to load event"),
      )
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <FullPageSpinner />;

  if (error || !event) {
    return (
      <div className="p-6">
        <ErrorState
          message={error ?? "Event not found"}
          onRetry={() => navigate("/events")}
        />
      </div>
    );
  }

  const payload = parseEventPayload(event.data);
  const templateData = payload?.Template_Data ?? {};
  const emailMeta = payload?.Email;

  const sortedHistory = [...history].sort((a, b) =>
    b.executedAt.localeCompare(a.executedAt),
  );

  const rawPayload = JSON.stringify(payload ?? JSON.parse(event.data), null, 2);
  const successfulAttempts = sortedHistory.filter((h) => h.isSuccess).length;
  const failedAttempts = sortedHistory.filter((h) => !h.isSuccess).length;

  return (
    <div className="min-h-screen bg-[#f7f9f8] p-4 sm:p-6 lg:p-8 animate-fade-in">
      <div className="max-w-7xl mx-auto space-y-7">
        {/* Navigation */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("/events")}
            className="group inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-emerald-700 transition-colors"
          >
            <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-slate-200 shadow-sm group-hover:border-emerald-200 group-hover:bg-emerald-50 transition-all">
              <ArrowLeft className="w-4 h-4" />
            </span>
            Back to Events
          </button>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
            <span>Events</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-slate-700 font-medium">Event Details</span>
          </div>
        </div>

        {/* Hero section */}
        <section className="relative overflow-hidden bg-white border border-slate-200 rounded-2xl shadow-sm">
          <div className="absolute inset-y-0 left-0 w-1 bg-emerald-600" />
          <div className="absolute -right-16 -top-24 w-72 h-72 rounded-full bg-emerald-50/70 blur-3xl pointer-events-none" />

          <div className="relative p-5 sm:p-7">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-6">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                  <Mail className="w-5 h-5" />
                </div>

                <div className="min-w-0 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-emerald-700">
                      Event details
                    </span>
                    <span className="w-1 h-1 rounded-full bg-slate-300" />
                    <span className="text-xs text-slate-400">
                      {scopeLabel(event.scope)}
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 break-words">
                    {templateData.RequestNumber ?? "Event"}
                  </h1>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-slate-400">Event ID</span>
                    <code className="text-xs font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-2 py-1 break-all">
                      {event.id}
                    </code>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 xl:justify-end">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Current status
                  </span>
                  <StatusBadge status={event.status} />
                </div>

                <div className="hidden sm:block h-10 w-px bg-slate-200 mx-1" />

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Retry attempts
                  </span>
                  <span className="text-sm font-semibold text-slate-800 tabular-nums">
                    {event.retryAttempt}
                    <span className="text-slate-400 font-normal">
                      {" "}
                      / {event.maxRetryCount}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick information strip */}
          <div className="relative grid grid-cols-1 sm:grid-cols-3 border-t border-slate-100 bg-slate-50/70">
            <QuickInfo
              icon={<CalendarDays className="w-4 h-4" />}
              label="Created"
              value={formatDate(event.createdAt)}
            />
            <QuickInfo
              icon={<Clock className="w-4 h-4" />}
              label="Scheduled"
              value={formatDate(event.scheduledAt)}
            />
            <QuickInfo
              icon={<Activity className="w-4 h-4" />}
              label="Processed"
              value={formatDate(event.processedAt)}
              last
            />
          </div>
        </section>

        {/* Summary metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            icon={<Activity className="w-4 h-4" />}
            label="Total Attempts"
            value={sortedHistory.length}
            description="Recorded dispatch attempts"
          />

          <MetricCard
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Successful"
            value={successfulAttempts}
            description="Successfully dispatched"
            variant="success"
          />

          <MetricCard
            icon={<XCircle className="w-4 h-4" />}
            label="Failed"
            value={failedAttempts}
            description="Unsuccessful attempts"
            variant="danger"
          />
        </div>

        {/* Main content */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
          {/* Main column */}
          <div className="xl:col-span-2 space-y-5">
            {/* Event metadata */}
            <SectionCard
              title="Event Metadata"
              subtitle="General information and scheduling configuration"
              icon={<Info className="w-4 h-4" />}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                <InfoItem label="Source ID" value={event.sourceId} mono />
                <InfoItem
                  label="Identifier"
                  value={event.identifier ?? "—"}
                  mono
                />
                <InfoItem label="Scope" value={scopeLabel(event.scope)} />
                <InfoItem
                  label="Retry Attempts"
                  value={`${event.retryAttempt} / ${event.maxRetryCount}`}
                  highlight={event.retryAttempt > 0}
                />
                <InfoItem
                  label="Crons"
                  value={
                    event.crons.length
                      ? event.crons.join(", ")
                      : "None (one-shot)"
                  }
                />
                <InfoItem label="Version" value={String(event._v)} mono />
                <InfoItem label="Created" value={formatDate(event.createdAt)} />
                <InfoItem
                  label="Scheduled"
                  value={formatDate(event.scheduledAt)}
                />
                <InfoItem
                  label="Processed"
                  value={formatDate(event.processedAt)}
                />
                <InfoItem
                  label="Next Retry"
                  value={formatDate(event.nextRetryAt)}
                />
              </div>
            </SectionCard>

            {/* Email configuration */}
            {emailMeta && (
              <SectionCard
                title="Email Configuration"
                subtitle="Recipients and delivery settings"
                icon={<Mail className="w-4 h-4" />}
              >
                <div className="space-y-5">
                  <InfoItem
                    label="To"
                    value={emailMeta.To?.join(", ") ?? "—"}
                  />

                  {emailMeta.Cc?.length ? (
                    <InfoItem label="Cc" value={emailMeta.Cc.join(", ")} />
                  ) : null}

                  {emailMeta.Subject && (
                    <InfoItem label="Subject" value={emailMeta.Subject} />
                  )}

                  {emailMeta.Priority && (
                    <InfoItem label="Priority" value={emailMeta.Priority} />
                  )}
                </div>
              </SectionCard>
            )}

            {/* Template data */}
            {Object.keys(templateData).length > 0 && (
              <SectionCard
                title="Template Data"
                subtitle={`${Object.keys(templateData).length} template variables`}
                icon={<Code2 className="w-4 h-4" />}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(templateData).map(([key, val]) => (
                    <div
                      key={key}
                      className="group rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 hover:border-emerald-200 hover:bg-emerald-50/30 transition-colors min-w-0"
                    >
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        {key}
                      </dt>
                      <dd className="text-sm font-medium text-slate-800 break-words leading-relaxed">
                        {String(val)}
                      </dd>
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}

            {/* Execution history */}
            <SectionCard
              title="Execution History"
              subtitle="Timeline of dispatch attempts"
              icon={<Clock className="w-4 h-4" />}
              trailing={
                <span className="text-xs font-medium text-slate-500 bg-slate-100 rounded-lg px-2.5 py-1">
                  {sortedHistory.length} attempts
                </span>
              }
            >
              {sortedHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-12 text-center">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mb-3">
                    <Clock className="w-5 h-5 text-slate-400" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">
                    No execution records yet
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Dispatch attempts will appear here when available.
                  </p>
                </div>
              ) : (
                <ol className="relative ml-3 border-l-2 border-slate-100 space-y-7">
                  {sortedHistory.map((h, idx) => (
                    <li key={h.id} className="relative pl-7">
                      {/* Timeline node */}
                      <span
                        className={`absolute -left-[10px] top-1 w-[18px] h-[18px] rounded-full border-[3px] border-white ring-1 flex items-center justify-center ${
                          h.isSuccess
                            ? "bg-emerald-500 ring-emerald-200"
                            : "bg-red-500 ring-red-200"
                        }`}
                      />

                      <div
                        className={`rounded-xl border p-4 transition-colors ${
                          idx === 0
                            ? "border-emerald-100 bg-emerald-50/30"
                            : "border-slate-100 bg-white hover:border-slate-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`flex items-center gap-1.5 text-sm font-semibold ${
                                h.isSuccess
                                  ? "text-emerald-700"
                                  : "text-red-700"
                              }`}
                            >
                              {h.isSuccess ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <XCircle className="w-4 h-4" />
                              )}
                              {h.isSuccess ? "Dispatched" : "Failed"}
                            </span>

                            {idx === 0 && (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100/70 border border-emerald-100 px-2 py-1 rounded-md">
                                Latest
                              </span>
                            )}
                          </div>

                          <span className="text-xs font-medium text-slate-500 bg-white border border-slate-200 rounded-lg px-2.5 py-1">
                            Attempt {h.retryAttempt + 1}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                            {formatDate(h.executedAt)}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span>{formatRelative(h.executedAt)}</span>
                        </div>

                        {h.step && (
                          <div className="mt-3">
                            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-600 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                              <CircleDot className="w-3 h-3 text-slate-400" />
                              {h.step}
                            </span>
                          </div>
                        )}

                        {h.errorMessage && (
                          <div className="mt-4 overflow-hidden rounded-lg border border-red-100 bg-white">
                            <div className="flex items-center gap-2 px-3.5 py-2.5 bg-red-50/70 border-b border-red-100">
                              <XCircle className="w-3.5 h-3.5 text-red-600" />
                              <span className="text-xs font-semibold text-red-700">
                                Error Details
                              </span>
                            </div>
                            <pre className="p-3.5 text-xs font-mono text-red-700/90 leading-relaxed whitespace-pre-wrap break-words overflow-x-auto">
                              {h.errorMessage}
                            </pre>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </SectionCard>
          </div>

          {/* Sidebar */}
          <aside className="space-y-5">
            {/* Event type */}
            {eventType && (
              <SectionCard
                title="Event Type"
                subtitle="Event configuration"
                icon={<Tag className="w-4 h-4" />}
                compact
              >
                <div className="space-y-4">
                  <InfoItem label="Code" value={eventType.code} mono small />
                  <InfoItem label="Name" value={eventType.name} small />
                  <InfoItem label="Name (FA)" value={eventType.nameFa} small />

                  <div className="h-px bg-slate-100" />

                  <InfoItem
                    label="Provider"
                    value={providerLabel(eventType.providerKey)}
                    small
                  />

                  <InfoItem
                    label="Default Delay"
                    value={`${eventType.defaultDelaySeconds}s`}
                    small
                  />

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-medium text-slate-500">
                      Configuration status
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                        eventType.isActive
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          eventType.isActive ? "bg-emerald-500" : "bg-slate-400"
                        }`}
                      />
                      {eventType.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                </div>
              </SectionCard>
            )}

            {/* Raw payload */}
            <Card>
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                    <Code2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">
                      Raw Payload
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      JSON representation
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(rawPayload)}
                  title="Copy JSON"
                  className="flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-emerald-700 hover:border-emerald-200 hover:bg-emerald-50 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-3">
                <div className="rounded-xl overflow-hidden bg-[#111827] border border-slate-800">
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-white/[0.03]">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-red-400/80" />
                      <span className="w-2 h-2 rounded-full bg-amber-400/80" />
                      <span className="w-2 h-2 rounded-full bg-emerald-400/80" />
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">
                      event-payload.json
                    </span>
                  </div>

                  <pre className="p-4 text-[11px] sm:text-xs font-mono text-slate-300 leading-[1.8] max-h-[520px] overflow-auto whitespace-pre-wrap break-words">
                    {rawPayload}
                  </pre>
                </div>
              </div>
            </Card>

            {/* Scheduling details */}
            <Card>
              <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-700">
                  <Timer className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    Retry Schedule
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Current retry information
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <InfoItem
                  label="Maximum Retries"
                  value={String(event.maxRetryCount)}
                  small
                />
                <InfoItem
                  label="Current Attempts"
                  value={String(event.retryAttempt)}
                  small
                />
                <InfoItem
                  label="Next Retry"
                  value={formatDate(event.nextRetryAt)}
                  small
                />

                <div className="pt-1">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                      Retry usage
                    </span>
                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                      {event.retryAttempt} / {event.maxRetryCount}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{
                        width: `${
                          event.maxRetryCount > 0
                            ? Math.min(
                                (event.retryAttempt / event.maxRetryCount) *
                                  100,
                                100,
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}

// ── Reusable components ─────────────────────────────────────────────────────

interface InfoItemProps {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
  small?: boolean;
}

function InfoItem({ label, value, mono, highlight, small }: InfoItemProps) {
  return (
    <div className="min-w-0">
      <dt
        className={`font-semibold text-slate-400 uppercase tracking-wider ${
          small ? "text-[10px]" : "text-[11px]"
        }`}
      >
        {label}
      </dt>
      <dd
        className={`mt-1.5 break-words leading-relaxed ${
          mono ? "font-mono" : ""
        } ${
          highlight ? "text-amber-700 font-semibold" : "text-slate-800"
        } ${small ? "text-xs" : "text-sm"}`}
      >
        {value}
      </dd>
    </div>
  );
}

interface QuickInfoProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  last?: boolean;
}

function QuickInfo({ icon, label, value, last }: QuickInfoProps) {
  return (
    <div
      className={`flex items-start gap-3 px-5 py-4 ${
        !last ? "sm:border-r border-slate-100" : ""
      }`}
    >
      <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </p>
        <p className="text-xs font-medium text-slate-700 mt-1 break-words">
          {value}
        </p>
      </div>
    </div>
  );
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  description: string;
  variant?: "default" | "success" | "danger";
}

function MetricCard({
  icon,
  label,
  value,
  description,
  variant = "default",
}: MetricCardProps) {
  const styles = {
    default: {
      icon: "bg-slate-100 text-slate-600",
      value: "text-slate-900",
    },
    success: {
      icon: "bg-emerald-50 text-emerald-700",
      value: "text-emerald-700",
    },
    danger: {
      icon: "bg-red-50 text-red-600",
      value: "text-red-600",
    },
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p
            className={`text-2xl font-bold tracking-tight mt-2 tabular-nums ${styles[variant].value}`}
          >
            {value.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">{description}</p>
        </div>
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center ${styles[variant].icon}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

interface SectionCardProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  compact?: boolean;
  children: React.ReactNode;
}

function SectionCard({
  title,
  subtitle,
  icon,
  trailing,
  compact,
  children,
}: SectionCardProps) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
        <div className="flex items-start gap-3 min-w-0">
          {icon && (
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {subtitle && (
              <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
            )}
          </div>
        </div>
        {trailing}
      </div>

      <div className={compact ? "p-5" : "p-5 sm:p-6"}>{children}</div>
    </Card>
  );
}
