import {
  Activity,
  CalendarDays,
  ChevronRight,
  Filter,
  Layers,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Card } from "@/components/Card";
import { ErrorState } from "@/components/ErrorState";
import { Pagination } from "@/components/Pagination";
import { Spinner } from "@/components/Spinner";
import { StatusBadge } from "@/components/StatusBadge";
import { useApi } from "@/hooks/useApi";
import { api } from "@/services/api";

import type { Event, EventQuery, EventStatus } from "@/types";

import {
  formatDate,
  formatRelative,
  parseEventPayload,
  scopeLabel,
} from "@/utils/format";

const PAGE_SIZE = 20;

const STATUS_OPTIONS: Array<EventStatus | "ALL"> = [
  "ALL",
  "SCHEDULED",
  "PROCESSING",
  "PROCESSED",
  "DEAD",
];

export function EventsPage() {
  const navigate = useNavigate();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<EventStatus | "ALL">("ALL");
  const [scopeFilter, setScopeFilter] = useState<"ALL" | "sampa" | "darfa">(
    "ALL",
  );

  const queryParams = useMemo<EventQuery>(
    () => ({
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      scope: scopeFilter === "ALL" ? undefined : scopeFilter,
    }),
    [page, scopeFilter],
  );

  const eventsApi = useApi({
    fetcher: (params: EventQuery) => api.getEvents(params),
    initialParams: queryParams,
  });

  // Re-fetch whenever server-side params change
  useEffect(() => {
    eventsApi.refetch(queryParams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, scopeFilter]);

  // Client-side filter: status + search text
  const filteredEvents = useMemo(() => {
    let rows = eventsApi.data?.data ?? [];

    if (statusFilter !== "ALL") {
      rows = rows.filter((e) => e.status === statusFilter);
    }

    if (search.trim()) {
      const q = search.toLowerCase();

      rows = rows.filter((e) => {
        const payload = parseEventPayload(e.data);
        const to = payload?.Email?.To?.join(" ") ?? "";
        const reqNum = payload?.Template_Data?.RequestNumber ?? "";
        const applicant = payload?.Template_Data?.ApplicantName ?? "";

        return (
          e.sourceId.toLowerCase().includes(q) ||
          (e.identifier ?? "").toLowerCase().includes(q) ||
          to.toLowerCase().includes(q) ||
          reqNum.toLowerCase().includes(q) ||
          applicant.toLowerCase().includes(q)
        );
      });
    }

    return rows;
  }, [eventsApi.data, statusFilter, search]);

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    setSearch("");
    setStatusFilter("ALL");
    setScopeFilter("ALL");
    setPage(1);
  }, []);

  const hasFilters =
    search.trim() !== "" || statusFilter !== "ALL" || scopeFilter !== "ALL";

  const totalCount = eventsApi.data?.count ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 animate-fade-in">
      <div className="max-w-7xl mx-auto px-6 py-8 space-y-7">
        {/* Page Header */}
        <div
          className="
          flex flex-col sm:flex-row
          sm:items-center sm:justify-between gap-5
        "
        >
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div
                className="
                w-9 h-9 rounded-xl
                bg-emerald-50 border border-emerald-100
                flex items-center justify-center
              "
              >
                <Activity className="w-4 h-4 text-emerald-700" />
              </div>

              <span
                className="
                text-xs font-semibold text-emerald-700
                uppercase tracking-wider
              "
              >
                Notification Management
              </span>
            </div>

            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Events
            </h1>

            <p className="text-sm text-slate-500 mt-1">
              {eventsApi.data
                ? `${totalCount.toLocaleString()} total events — monitor and trace notification activity.`
                : "Monitor and trace notification activity."}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Total Events */}
            <div
              className="
              bg-white border border-slate-200
              rounded-xl px-4 py-3 min-w-[115px]
              shadow-sm
            "
            >
              <p className="text-xs text-slate-500 font-medium">Total Events</p>

              <p
                className="
                text-xl font-bold text-slate-900
                mt-1 tabular-nums
              "
              >
                {eventsApi.data ? totalCount.toLocaleString() : "—"}
              </p>
            </div>

            {/* Refresh */}
            <button
              onClick={() => eventsApi.refetch(queryParams)}
              disabled={eventsApi.loading}
              className="
                inline-flex items-center justify-center gap-2
                px-4 py-3 rounded-xl
                bg-white border border-slate-200
                text-sm font-semibold text-slate-600
                hover:text-emerald-700 hover:border-emerald-200
                hover:bg-emerald-50/40
                disabled:opacity-40 disabled:cursor-not-allowed
                shadow-sm transition-all duration-200
              "
            >
              <RefreshCw
                className={`
                  w-4 h-4
                  ${eventsApi.loading ? "animate-spin" : ""}
                `}
              />

              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Filters Section */}
        <Card>
          <div className="p-5 space-y-4">
            {/* Filter Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-500" />

                <h2 className="text-sm font-semibold text-slate-800">
                  Filters
                </h2>

                {hasFilters && (
                  <span
                    className="
                    w-1.5 h-1.5 rounded-full
                    bg-emerald-500
                  "
                  />
                )}
              </div>

              {hasFilters && (
                <button
                  onClick={clearFilters}
                  className="
                    inline-flex items-center gap-1.5
                    text-xs font-medium text-slate-500
                    hover:text-emerald-700 transition-colors
                  "
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear filters
                </button>
              )}
            </div>

            {/* Search and Scope */}
            <div
              className="
              flex flex-col lg:flex-row
              lg:items-center gap-3
            "
            >
              {/* Search */}
              <div className="relative flex-1 min-w-0">
                <Search
                  className="
                  absolute left-3.5 top-1/2
                  -translate-y-1/2 w-4 h-4
                  text-slate-400 pointer-events-none
                "
                />

                <input
                  type="text"
                  value={search}
                  onChange={handleSearch}
                  placeholder="Search by request number, email, source ID..."
                  className="
                    w-full pl-10 pr-10 py-2.5
                    text-sm text-slate-700
                    bg-white border border-slate-200
                    rounded-lg shadow-sm
                    placeholder:text-slate-400
                    outline-none
                    transition-all duration-200
                    focus:border-emerald-500
                    focus:ring-4 focus:ring-emerald-500/10
                  "
                />

                {search && (
                  <button
                    onClick={() => setSearch("")}
                    className="
                      absolute right-3 top-1/2
                      -translate-y-1/2
                      text-slate-400 hover:text-slate-700
                      transition-colors
                    "
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Scope Select */}
              <div className="relative w-full lg:w-48 shrink-0">
                <Layers
                  className="
                  absolute left-3 top-1/2
                  -translate-y-1/2 w-4 h-4
                  text-slate-400 pointer-events-none
                "
                />

                <select
                  value={scopeFilter}
                  onChange={(e) => {
                    setScopeFilter(e.target.value as typeof scopeFilter);
                    setPage(1);
                  }}
                  className="
                    appearance-none w-full
                    pl-9 pr-9 py-2.5
                    text-sm font-medium text-slate-600
                    bg-white border border-slate-200
                    rounded-lg shadow-sm
                    outline-none cursor-pointer
                    transition-all duration-200
                    focus:border-emerald-500
                    focus:ring-4 focus:ring-emerald-500/10
                  "
                >
                  <option value="ALL">All scopes</option>
                  <option value="sampa">Sampa</option>
                  <option value="darfa">Darfa</option>
                </select>

                <ChevronRight
                  className="
                  absolute right-3 top-1/2
                  -translate-y-1/2 w-3.5 h-3.5
                  text-slate-400 rotate-90
                  pointer-events-none
                "
                />
              </div>
            </div>

            {/* Status Filters */}
            <div
              className="
              flex flex-col sm:flex-row
              sm:items-center gap-3
              pt-1
            "
            >
              <span
                className="
                text-[11px] font-semibold
                uppercase tracking-wider text-slate-400
                shrink-0
              "
              >
                Event Status
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {STATUS_OPTIONS.map((status) => (
                  <button
                    key={status}
                    onClick={() => {
                      setStatusFilter(status);
                      setPage(1);
                    }}
                    className={`
                      px-3 py-1.5
                      text-xs font-semibold rounded-lg
                      border transition-all duration-200
                      ${
                        statusFilter === status
                          ? "bg-emerald-700 text-white border-emerald-700 shadow-sm"
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300"
                      }
                    `}
                  >
                    {status === "ALL"
                      ? "All"
                      : status.charAt(0) + status.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Events Table */}
        <Card>
          {eventsApi.loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Spinner size="lg" />

              <p className="text-xs text-slate-400">
                Loading notification events...
              </p>
            </div>
          ) : eventsApi.error ? (
            <div className="py-6">
              <ErrorState
                message={eventsApi.error}
                onRetry={() => eventsApi.refetch(queryParams)}
              />
            </div>
          ) : filteredEvents.length === 0 ? (
            <div
              className="
              flex flex-col items-center
              justify-center py-20
              text-slate-400 gap-3
            "
            >
              <div
                className="
                w-14 h-14 rounded-xl
                bg-slate-100 border border-slate-200
                flex items-center justify-center
              "
              >
                <Mail className="w-6 h-6 text-slate-400" />
              </div>

              <div className="text-center">
                <p className="text-sm font-semibold text-slate-700">
                  {hasFilters ? "No matching events" : "No events found"}
                </p>

                <p className="text-xs text-slate-400 mt-1">
                  {hasFilters
                    ? "Try adjusting your search or filter criteria."
                    : "Notification events will appear here when available."}
                </p>
              </div>

              {hasFilters && (
                <button
                  onClick={clearFilters}
                  className="
                    mt-1 px-3 py-2 rounded-lg
                    text-xs font-semibold
                    text-emerald-700 bg-emerald-50
                    border border-emerald-100
                    hover:bg-emerald-100
                    transition-colors
                  "
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Table Information */}
              <div
                className="
                flex flex-col sm:flex-row
                sm:items-center sm:justify-between
                gap-2 px-5 py-4
                border-b border-slate-100
              "
              >
                <div>
                  <h2 className="text-sm font-semibold text-slate-800">
                    Notification Events
                  </h2>

                  <p className="text-xs text-slate-400 mt-0.5">
                    Select an event to view its details and execution history.
                  </p>
                </div>

                <span
                  className="
                  text-xs font-medium text-slate-500
                  bg-slate-100 border border-slate-200
                  px-2.5 py-1 rounded-lg
                "
                >
                  {filteredEvents.length} results
                </span>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr
                      className="
                      border-b border-slate-200
                      bg-slate-50/80
                    "
                    >
                      <th
                        className="
                        px-5 py-3.5
                        text-[10px] font-semibold
                        text-slate-500 uppercase tracking-wider
                      "
                      >
                        Status
                      </th>

                      <th
                        className="
                        px-5 py-3.5
                        text-[10px] font-semibold
                        text-slate-500 uppercase tracking-wider
                      "
                      >
                        Request #
                      </th>

                      <th
                        className="
                        px-5 py-3.5
                        text-[10px] font-semibold
                        text-slate-500 uppercase tracking-wider
                      "
                      >
                        Recipient
                      </th>

                      <th
                        className="
                        px-5 py-3.5
                        text-[10px] font-semibold
                        text-slate-500 uppercase tracking-wider
                      "
                      >
                        Type
                      </th>

                      <th
                        className="
                        px-5 py-3.5
                        text-[10px] font-semibold
                        text-slate-500 uppercase tracking-wider
                      "
                      >
                        Scope
                      </th>

                      <th
                        className="
                        px-5 py-3.5
                        text-[10px] font-semibold
                        text-slate-500 uppercase tracking-wider
                      "
                      >
                        Retries
                      </th>

                      <th
                        className="
                        px-5 py-3.5
                        text-[10px] font-semibold
                        text-slate-500 uppercase tracking-wider
                      "
                      >
                        Created
                      </th>

                      <th className="w-8 px-3 py-3.5" />
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredEvents.map((event: Event) => {
                      const payload = parseEventPayload(event.data);

                      const to = payload?.Email?.To?.join(", ") ?? "—";

                      const reqNum =
                        payload?.Template_Data?.RequestNumber ?? "—";

                      const typeName = event.eventType?.code
                        ? event.eventType.code.replace(
                            "ASSESSMENT_REQUEST_",
                            "",
                          )
                        : "—";

                      return (
                        <tr
                          key={event.id}
                          onClick={() => navigate(`/events/${event.id}`)}
                          className="
                            group cursor-pointer
                            bg-white
                            hover:bg-emerald-50/30
                            transition-colors duration-150
                          "
                        >
                          {/* Status */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            <StatusBadge status={event.status} size="sm" />
                          </td>

                          {/* Request Number */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            <span
                              className="
                              text-sm font-semibold
                              text-slate-800
                              group-hover:text-emerald-700
                              transition-colors
                            "
                            >
                              {reqNum}
                            </span>
                          </td>

                          {/* Recipient */}
                          <td
                            className="
                              px-5 py-4 text-sm
                              text-slate-600
                              max-w-[200px] truncate
                            "
                            title={to}
                          >
                            {to}
                          </td>

                          {/* Event Type */}
                          <td className="px-5 py-4">
                            <span
                              className="
                                inline-block max-w-[220px] truncate
                                text-[11px] font-mono font-medium
                                bg-slate-100 text-slate-600
                                border border-slate-200
                                px-2.5 py-1 rounded-md
                              "
                              title={typeName}
                            >
                              {typeName !== "—"
                                ? typeName.length > 22
                                  ? typeName.substring(0, 22) + "…"
                                  : typeName
                                : "—"}
                            </span>
                          </td>

                          {/* Scope */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            <span
                              className="
                              text-xs font-medium
                              text-slate-600
                            "
                            >
                              {scopeLabel(event.scope)}
                            </span>
                          </td>

                          {/* Retries */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            <span
                              className={`
                              inline-flex items-center gap-1
                              text-xs font-semibold
                              ${
                                event.retryAttempt > 0
                                  ? "text-amber-700"
                                  : "text-slate-500"
                              }
                            `}
                            >
                              {event.retryAttempt > 0 && (
                                <RefreshCw className="w-3 h-3" />
                              )}

                              {event.retryAttempt}
                              <span className="text-slate-400 font-normal">
                                / {event.maxRetryCount}
                              </span>
                            </span>
                          </td>

                          {/* Created */}
                          <td
                            className="
                              px-5 py-4 text-xs
                              text-slate-500 whitespace-nowrap
                            "
                            title={formatDate(event.createdAt)}
                          >
                            <div className="flex items-center gap-1.5">
                              <CalendarDays
                                className="
                                w-3.5 h-3.5 text-slate-400
                              "
                              />

                              {formatRelative(event.createdAt)}
                            </div>
                          </td>

                          {/* Navigation */}
                          <td className="px-3 py-4">
                            <ChevronRight
                              className="
                              w-4 h-4 text-slate-300
                              group-hover:text-emerald-600
                              group-hover:translate-x-0.5
                              transition-all
                            "
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="border-t border-slate-100">
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={eventsApi.data?.count ?? filteredEvents.length}
                  onPageChange={setPage}
                />
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
