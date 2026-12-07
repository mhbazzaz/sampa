import {
  Activity,
  Braces,
  ChevronRight,
  Code,
  Eye,
  FileText,
  Mail,
  Pencil,
  Search,
  Tag,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Card } from "@/components/Card";
import { EventTypeTemplateEditor } from "@/components/EventTypeTemplateEditor";
import { ErrorState } from "@/components/ErrorState";
import { Spinner } from "@/components/Spinner";
import { api } from "@/services/api";
import type { EventType } from "@/types";
import {
  extractSubjectDefault,
  extractTemplateField,
  extractTemplateDataFields,
  providerLabel,
} from "@/utils/format";

export function EventTypesPage() {
  const [search, setSearch] = useState("");
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingType, setEditingType] = useState<EventType | null>(null);
  const [selectedType, setSelectedType] = useState<EventType | null>(null);

  useEffect(() => {
    setLoading(true);

    api
      .getEventTypes({ skip: 0, take: 100 })
      .then((r) => setEventTypes(r.data))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return eventTypes;

    const q = search.toLowerCase();

    return eventTypes.filter(
      (t) =>
        t.code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        (t.nameFa ?? "").includes(q),
    );
  }, [eventTypes, search]);

  const activeCount = eventTypes.filter((type) => type.isActive).length;

  const selectedFields = useMemo(
    () =>
      selectedType ? extractTemplateDataFields(selectedType.dataSchema) : [],
    [selectedType],
  );

  if (loading) {
    return <Spinner className="mt-20 mx-auto block" size="lg" />;
  }

  if (error) {
    return <ErrorState message={error} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 animate-fade-in">
      <div className="max-w-7xl mx-auto px-6 py-8 space-y-7">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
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
              Event Types
            </h1>

            <p className="text-sm text-slate-500 mt-1">
              Manage notification events and their configured templates.
            </p>
          </div>

          {/* Statistics */}
          <div className="flex items-center gap-3">
            <div
              className="
              bg-white border border-slate-200
              rounded-xl px-4 py-3 min-w-[115px]
              shadow-sm
            "
            >
              <p className="text-xs text-slate-500 font-medium">Total Events</p>

              <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {eventTypes.length}
              </p>
            </div>

            <div
              className="
              bg-white border border-slate-200
              rounded-xl px-4 py-3 min-w-[115px]
              shadow-sm
            "
            >
              <p className="text-xs text-slate-500 font-medium">
                Active Events
              </p>

              <div className="flex items-center gap-2 mt-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />

                <p className="text-xl font-bold text-slate-900 tabular-nums">
                  {activeCount}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Search and Results */}
        <div
          className="
          flex flex-col sm:flex-row
          sm:items-center justify-between gap-4
        "
        >
          <div className="relative w-full sm:max-w-md">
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by event code or name..."
              className="
                w-full pl-10 pr-4 py-3
                text-sm text-slate-700
                bg-white border border-slate-200
                rounded-xl shadow-sm
                placeholder:text-slate-400
                outline-none
                transition-all duration-200
                focus:border-emerald-500
                focus:ring-4 focus:ring-emerald-500/10
              "
            />
          </div>

          <div className="text-xs text-slate-500">
            Showing{" "}
            <span className="font-semibold text-slate-800">
              {filtered.length}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-slate-800">
              {eventTypes.length}
            </span>{" "}
            events
          </div>
        </div>

        {/* Event Cards */}
        <div
          className="
          grid grid-cols-1 md:grid-cols-2
          xl:grid-cols-3 gap-5
        "
        >
          {filtered.map((type) => {
            const subject = extractSubjectDefault(type.dataSchema);
            const fields = extractTemplateDataFields(type.dataSchema);

            return (
              <Card key={type.id} hover>
                <div
                  className="
                  group relative h-full min-h-[310px]
                  flex flex-col overflow-hidden
                  rounded-xl border border-slate-200
                  bg-white shadow-sm
                  hover:border-emerald-200 hover:shadow-md
                  transition-all duration-200
                "
                >
                  <div className="flex flex-col flex-1 p-5">
                    {/* Card Header */}
                    <div
                      className="
                      flex justify-between items-start
                      gap-3 mb-5
                    "
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="
                          w-10 h-10 rounded-lg
                          flex items-center justify-center shrink-0
                          bg-emerald-50 border border-emerald-100
                        "
                        >
                          <Code className="w-5 h-5 text-emerald-700" />
                        </div>

                        <div className="min-w-0">
                          <span
                            className="
                            block text-[10px] uppercase
                            tracking-wider font-semibold
                            text-slate-400 mb-1
                          "
                          >
                            Event Identifier
                          </span>

                          <span
                            className="
                              block max-w-[190px] truncate
                              text-[11px] font-mono font-medium
                              px-2 py-1 rounded-md
                              bg-slate-100 text-slate-600
                              border border-slate-200
                            "
                            title={type.code}
                          >
                            {type.code.replace("ASSESSMENT_REQUEST_", "AR_")}
                          </span>
                        </div>
                      </div>

                      {/* Status */}
                      <span
                        className={`
                        inline-flex items-center gap-1.5
                        px-2.5 py-1.5 rounded-full
                        text-[10px] font-semibold
                        shrink-0 border
                        ${
                          type.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                        }
                      `}
                      >
                        <span
                          className={`
                          w-1.5 h-1.5 rounded-full
                          ${type.isActive ? "bg-emerald-500" : "bg-slate-400"}
                        `}
                        />

                        {type.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>

                    {/* Event Name */}
                    <div className="mb-5">
                      <h3
                        className="
                        text-[15px] font-semibold
                        text-slate-800 leading-snug
                        group-hover:text-emerald-700
                        transition-colors
                      "
                      >
                        {type.name}
                      </h3>

                      {type.nameFa && (
                        <p className="text-xs text-slate-500 mt-1.5">
                          {type.nameFa}
                        </p>
                      )}
                    </div>

                    {/* Email Subject */}
                    <div
                      className="
                      rounded-lg p-3 mb-5
                      bg-slate-50 border border-slate-200
                    "
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <Mail className="w-3.5 h-3.5 text-emerald-700" />

                        <span
                          className="
                          text-[10px] font-semibold
                          uppercase tracking-wider text-slate-500
                        "
                        >
                          Email Subject
                        </span>
                      </div>

                      <p
                        className="
                        text-xs text-slate-700
                        leading-relaxed line-clamp-2
                      "
                      >
                        {subject || "No subject configured"}
                      </p>
                    </div>

                    {/* Template Variables */}
                    <div className="flex-1 mb-5">
                      <div
                        className="
                        flex items-center justify-between mb-3
                      "
                      >
                        <div className="flex items-center gap-2">
                          <Braces className="w-4 h-4 text-slate-500" />

                          <span className="text-xs font-semibold text-slate-700">
                            Template Variables
                          </span>
                        </div>

                        <span
                          className="
                          text-[10px] font-semibold
                          text-slate-600 bg-slate-100
                          border border-slate-200
                          px-2 py-1 rounded-full
                        "
                        >
                          {fields.length}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {fields.slice(0, 5).map((field) => (
                          <span
                            key={field}
                            className="
                              px-2 py-1 rounded-md
                              text-[10px] font-mono font-medium
                              bg-slate-50 text-slate-600
                              border border-slate-200
                            "
                          >
                            {`{{${field}}}`}
                          </span>
                        ))}

                        {fields.length > 5 && (
                          <span
                            className="
                            px-2 py-1 rounded-md
                            text-[10px] font-semibold
                            bg-slate-100 text-slate-600
                            border border-slate-200
                          "
                          >
                            +{fields.length - 5} more
                          </span>
                        )}

                        {fields.length === 0 && (
                          <span className="text-xs text-slate-400 italic">
                            No variables defined
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div
                      className="
                      flex items-center justify-between gap-3
                      pt-4 border-t border-slate-100
                    "
                    >
                      <span
                        className="
                        inline-flex items-center gap-1.5
                        text-[11px] font-medium
                        text-slate-600 bg-slate-50
                        border border-slate-200
                        px-2.5 py-1.5 rounded-lg
                      "
                      >
                        <Tag className="w-3 h-3 text-slate-400" />
                        {providerLabel(type.providerKey)}
                      </span>

                      <div className="flex items-center gap-2">
                        {extractTemplateField(type.dataSchema) !== null && (
                          <button
                            type="button"
                            onClick={() => setEditingType(type)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedType(type)}
                          className="
                            inline-flex items-center gap-2
                            px-3.5 py-2 rounded-lg
                            text-[11px] font-semibold
                            text-white bg-emerald-700
                            hover:bg-emerald-800
                            shadow-sm hover:shadow
                            transition-all duration-200
                            active:scale-[0.98]
                          "
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Preview
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Empty State */}
        {filtered.length === 0 && (
          <div
            className="
            flex flex-col items-center justify-center
            py-20 bg-white border border-dashed
            border-slate-200 rounded-xl
          "
          >
            <div
              className="
              w-12 h-12 rounded-xl
              bg-emerald-50 border border-emerald-100
              flex items-center justify-center mb-4
            "
            >
              <Search className="w-5 h-5 text-emerald-600" />
            </div>

            <h3 className="text-sm font-semibold text-slate-800">
              No event types found
            </h3>

            <p className="text-xs text-slate-400 mt-1">
              Try searching with a different name or event code.
            </p>
          </div>
        )}
      </div>

      {editingType && (
        <EventTypeTemplateEditor
          key={editingType.id}
          eventType={editingType}
          onClose={() => setEditingType(null)}
          onSave={(updated) => {
            setEventTypes((types) =>
              types.map((type) =>
                type.id === updated.id ? { ...type, ...updated } : type,
              ),
            );
            setEditingType(null);
          }}
        />
      )}

      {/* Preview Modal */}
      {selectedType && (
        <div
          className="
            fixed inset-0 z-50
            flex items-center justify-center
            p-4 sm:p-6
            bg-slate-950/50 backdrop-blur-sm
            animate-fade-in
          "
          onClick={() => setSelectedType(null)}
        >
          <div
            className="
              relative flex flex-col
              bg-white rounded-2xl
              shadow-2xl shadow-slate-950/20
              border border-slate-200
              w-full max-w-5xl
              max-h-[90vh]
              overflow-hidden
              animate-fade-in
            "
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              className="
              flex items-start justify-between
              px-6 sm:px-8 py-5
              border-b border-slate-200
              bg-white shrink-0
            "
            >
              <div className="flex items-start gap-4 min-w-0">
                <div
                  className="
                  w-11 h-11 rounded-xl
                  bg-emerald-50 border border-emerald-100
                  flex items-center justify-center shrink-0
                "
                >
                  <FileText className="w-5 h-5 text-emerald-700" />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h2
                      className="
                      text-lg font-bold
                      text-slate-900 tracking-tight
                    "
                    >
                      {selectedType.name}
                    </h2>

                    <span
                      className={`
                      text-[10px] font-semibold
                      px-2 py-1 rounded-full border
                      ${
                        selectedType.isActive
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }
                    `}
                    >
                      {selectedType.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <p className="text-xs font-mono text-slate-400 break-all">
                    {selectedType.code}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedType(null)}
                className="
                  w-9 h-9 rounded-lg
                  flex items-center justify-center
                  text-slate-400 bg-white border border-slate-200
                  hover:bg-slate-50 hover:text-slate-700
                  transition-all shrink-0 ml-4
                "
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div
              className="
              flex-1 overflow-y-auto
              bg-slate-50
              px-6 sm:px-8 py-6
              space-y-5
            "
            >
              {/* Description */}
              <section
                className="
                bg-white rounded-xl
                border border-slate-200
                p-5
              "
              >
                <div className="flex items-center gap-2 mb-3">
                  <Code className="w-4 h-4 text-emerald-700" />

                  <h3 className="text-sm font-semibold text-slate-800">
                    Description
                  </h3>
                </div>

                <p className="text-sm text-slate-600 leading-7">
                  {selectedType.description || "No description available."}
                </p>
              </section>

              {/* Template Variables */}
              <section
                className="
                bg-white rounded-xl
                border border-slate-200
                p-5
              "
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Braces className="w-4 h-4 text-emerald-700" />

                    <h3 className="text-sm font-semibold text-slate-800">
                      Template Variables
                    </h3>
                  </div>

                  <span
                    className="
                    text-xs font-semibold
                    text-slate-600 bg-slate-100
                    border border-slate-200
                    px-2.5 py-1 rounded-full
                  "
                  >
                    {selectedFields.length} variables
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {selectedFields.map((field) => (
                    <span
                      key={field}
                      className="
                        inline-flex items-center
                        px-3 py-2 rounded-lg
                        text-xs font-mono font-medium
                        text-slate-600
                        bg-slate-50 border border-slate-200
                      "
                    >
                      {`{{${field}}}`}
                    </span>
                  ))}

                  {selectedFields.length === 0 && (
                    <p className="text-xs text-slate-400 italic">
                      No template variables defined.
                    </p>
                  )}
                </div>
              </section>

              {/* Email Template Preview */}
              <section
                className="
                bg-white rounded-xl
                border border-slate-200
                overflow-hidden
              "
              >
                <div
                  className="
                  flex items-center justify-between
                  px-5 py-4
                  bg-white border-b border-slate-200
                "
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="
                      w-9 h-9 rounded-lg
                      bg-emerald-50 border border-emerald-100
                      flex items-center justify-center
                    "
                    >
                      <Mail className="w-4 h-4 text-emerald-700" />
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-slate-800">
                        Email Template Preview
                      </h3>

                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Rendered HTML email template
                      </p>
                    </div>
                  </div>

                  <span
                    className="
                    text-[10px] font-semibold
                    text-slate-500 bg-slate-100
                    border border-slate-200
                    px-2.5 py-1 rounded-full
                  "
                  >
                    HTML Preview
                  </span>
                </div>

                <div className="p-3 sm:p-4 bg-slate-100">
                  <div
                    className="
                    bg-white rounded-lg
                    border border-slate-200
                    overflow-hidden
                  "
                  >
                    <iframe
                      srcDoc={extractTemplateField(selectedType.dataSchema) ?? "No template defined"}
                      className="w-full h-[480px] border-0 bg-white"
                      title={`Preview: ${selectedType.name}`}
                      sandbox=""
                    />
                  </div>
                </div>
              </section>
            </div>

            {/* Modal Footer */}
            <div
              className="
              px-6 sm:px-8 py-4
              border-t border-slate-200
              bg-white shrink-0
              flex items-center justify-between gap-3
            "
            >
              <div className="text-xs text-slate-500">
                Provider:
                <span className="ml-1.5 font-semibold text-slate-700">
                  {providerLabel(selectedType.providerKey)}
                </span>
              </div>

              <button
                onClick={() => setSelectedType(null)}
                className="
                  px-5 py-2.5 rounded-lg
                  bg-emerald-700 text-white
                  text-xs font-semibold
                  hover:bg-emerald-800
                  transition-all duration-200
                  shadow-sm
                "
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
