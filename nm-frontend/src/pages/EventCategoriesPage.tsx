import { Card } from "@/components/Card";
import { ErrorState } from "@/components/ErrorState";
import { Pagination } from "@/components/Pagination";
import { Spinner } from "@/components/Spinner";
import { api } from "@/services/api";
import type { EventCategory } from "@/types";
import {
  AlertCircle,
  Check,
  ChevronRight,
  FileText,
  FolderTree,
  Hash,
  Languages,
  Layers,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

const PAGE_SIZE = 20;

type Draft = {
  id?: string;
  name: string;
  nameFa: string;
  description: string;
};

const emptyDraft = (): Draft => ({
  name: "",
  nameFa: "",
  description: "",
});

export function EventCategoriesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [rows, setRows] = useState<EventCategory[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = (nextPage = page, name = appliedSearch) => {
    setLoading(true);
    setError(null);

    api
      .getEventCategories({
        skip: (nextPage - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        name: name.trim() || undefined,
      })
      .then((result) => {
        setRows(result.data ?? []);
        setCount(result.count ?? 0);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(1, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(search);
    load(1, search);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;

    setSaving(true);
    setFormError(null);

    try {
      const body = {
        name: draft.name.trim(),
        nameFa: draft.nameFa.trim(),
        description: draft.description.trim(),
      };

      if (draft.id) {
        await api.updateEventCategory(draft.id, body);
      } else {
        await api.createEventCategory(body);
      }

      setDraft(null);
      load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not save category");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (category: EventCategory) => {
    const confirmed = window.confirm(
      `Remove category “${category.name}”? Types still linked to it will block this.`,
    );

    if (!confirmed) return;

    try {
      await api.deleteEventCategory(category.id);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove category");
    }
  };

  const openCreateModal = () => {
    setFormError(null);
    setDraft(emptyDraft());
  };

  const openEditModal = (category: EventCategory) => {
    setFormError(null);
    setDraft({
      id: category.id,
      name: category.name,
      nameFa: category.nameFa,
      description: category.description ?? "",
    });
  };

  const isEditing = Boolean(draft?.id);

  return (
    <div className="min-h-screen bg-[#f7f9f8] p-4 sm:p-6 lg:p-8 animate-fade-in">
      <div className="max-w-7xl mx-auto space-y-7">
        {/* Page heading */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
              <FolderTree className="w-5 h-5" />
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">
                  Notification management
                </span>
                <ChevronRight className="w-3 h-3 text-slate-300" />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Configuration
                </span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Event Categories
              </h1>

              <p className="text-sm text-slate-500 mt-1">
                Organize and manage categories for your notification event
                types.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-emerald-700 text-white shadow-sm shadow-emerald-900/10 hover:bg-emerald-800 hover:shadow-md active:scale-[0.98] transition-all"
          >
            <Plus className="w-4 h-4" />
            New category
          </button>
        </div>

        {/* Overview cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <OverviewCard
            label="Total categories"
            value={count}
            description="Registered event categories"
            icon={<FolderTree className="w-4 h-4" />}
            variant="green"
          />

          <OverviewCard
            label="Categories on this page"
            value={rows.length}
            description="Currently displayed"
            icon={<Layers className="w-4 h-4" />}
          />

          <OverviewCard
            label="Linked event types"
            value={rows.reduce(
              (total, category) => total + (category.eventTypes?.length ?? 0),
              0,
            )}
            description="Across displayed categories"
            icon={<Tag className="w-4 h-4" />}
          />
        </div>

        {/* Main table area */}
        <Card>
          {/* Toolbar */}
          <div className="p-5 border-b border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  All categories
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Browse, search, and manage your event categories.
                </p>
              </div>

              <form onSubmit={onSearch} className="relative w-full sm:w-80">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />

                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search categories..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700 placeholder:text-slate-400 outline-none transition-all focus:bg-white focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/10"
                />
              </form>
            </div>

            {appliedSearch && (
              <div className="mt-4 flex items-center gap-2">
                <span className="text-xs text-slate-500">
                  Search results for:
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2.5 py-1">
                  {appliedSearch}
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setAppliedSearch("");
                      setPage(1);
                      load(1, "");
                    }}
                    className="hover:text-emerald-900"
                    aria-label="Clear search"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              </div>
            )}
          </div>

          {/* Loading */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 gap-3">
              <Spinner size="lg" />
              <p className="text-xs text-slate-400">Loading categories...</p>
            </div>
          ) : error ? (
            <div className="p-6">
              <ErrorState message={error} onRetry={() => load()} />
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-5 text-center">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mb-4">
                <FolderTree className="w-7 h-7 text-slate-400" />
              </div>

              <h3 className="text-sm font-semibold text-slate-800">
                No categories found
              </h3>

              <p className="text-xs text-slate-400 mt-1.5 max-w-xs leading-relaxed">
                {appliedSearch
                  ? "No categories match your search. Try another keyword."
                  : "You have not created any event categories yet. Create your first category to get started."}
              </p>

              {!appliedSearch && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-5 inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create category
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100">
                      <th className="px-5 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Category
                      </th>
                      <th className="px-5 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Persian name
                      </th>
                      <th className="px-5 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Description
                      </th>
                      <th className="px-5 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center">
                        Event types
                      </th>
                      <th className="px-5 py-3.5 w-24" />
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {rows.map((category) => (
                      <tr
                        key={category.id}
                        className="group hover:bg-emerald-50/30 transition-colors"
                      >
                        {/* Category name */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 shrink-0 group-hover:bg-white transition-colors">
                              <FolderTree className="w-4 h-4" />
                            </div>

                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-800 truncate">
                                {category.name}
                              </p>
                              <p className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">
                                {category.id}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Persian name */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <Languages className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="text-sm text-slate-700" dir="auto">
                              {category.nameFa}
                            </span>
                          </div>
                        </td>

                        {/* Description */}
                        <td className="px-5 py-4 max-w-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                            <span
                              className="text-xs text-slate-500 truncate"
                              title={category.description || ""}
                            >
                              {category.description ||
                                "No description provided"}
                            </span>
                          </div>
                        </td>

                        {/* Event types count */}
                        <td className="px-5 py-4 text-center">
                          <span className="inline-flex items-center justify-center min-w-9 h-7 px-2 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 tabular-nums">
                            {category.eventTypes?.length ?? 0}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-4">
                          <div className="flex justify-end items-center gap-1 opacity-100 sm:opacity-60 sm:group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => openEditModal(category)}
                              className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                              aria-label={`Edit ${category.name}`}
                              title="Edit category"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => remove(category)}
                              className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              aria-label={`Remove ${category.name}`}
                              title="Delete category"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination footer */}
              <div className="border-t border-slate-100">
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={count}
                  onPageChange={(next) => {
                    setPage(next);
                    load(next);
                  }}
                />
              </div>
            </>
          )}
        </Card>

        {/* Create / Edit modal */}
        {draft && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/40 backdrop-blur-[3px] animate-fade-in"
            onClick={() => setDraft(null)}
          >
            <form
              className="relative bg-white rounded-2xl shadow-2xl shadow-slate-950/20 border border-slate-200 max-w-xl w-full overflow-hidden"
              onClick={(e) => e.stopPropagation()}
              onSubmit={save}
            >
              {/* Modal header */}
              <div className="relative px-6 py-5 border-b border-slate-100 bg-slate-50/70">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
                      {isEditing ? (
                        <Pencil className="w-5 h-5" />
                      ) : (
                        <Plus className="w-5 h-5" />
                      )}
                    </div>

                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {isEditing ? "Edit category" : "Create new category"}
                      </h2>
                      <p className="text-xs text-slate-500 mt-1">
                        {isEditing
                          ? "Update the category information below."
                          : "Add a new category to organize your event types."}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    disabled={saving}
                    className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors disabled:opacity-50"
                    aria-label="Close modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Form body */}
              <div className="p-6 space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="category-name"
                    className="flex items-center gap-2 text-xs font-semibold text-slate-700"
                  >
                    <Hash className="w-3.5 h-3.5 text-slate-400" />
                    Category name
                    <span className="text-red-500">*</span>
                  </label>

                  <input
                    id="category-name"
                    required
                    value={draft.name}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                    placeholder="e.g. Assessment Requests"
                    className="w-full px-3.5 py-3 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 outline-none transition-all focus:bg-white focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/10"
                  />
                  <p className="text-[11px] text-slate-400">
                    Use a clear, descriptive English name.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="category-name-fa"
                    className="flex items-center gap-2 text-xs font-semibold text-slate-700"
                  >
                    <Languages className="w-3.5 h-3.5 text-slate-400" />
                    Persian name
                    <span className="text-red-500">*</span>
                  </label>

                  <input
                    id="category-name-fa"
                    required
                    dir="auto"
                    value={draft.nameFa}
                    onChange={(e) =>
                      setDraft({ ...draft, nameFa: e.target.value })
                    }
                    placeholder="نام دسته‌بندی"
                    className="w-full px-3.5 py-3 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 outline-none transition-all focus:bg-white focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/10"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="category-description"
                    className="flex items-center gap-2 text-xs font-semibold text-slate-700"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    Description
                    <span className="text-[10px] font-normal text-slate-400">
                      (Optional)
                    </span>
                  </label>

                  <textarea
                    id="category-description"
                    value={draft.description}
                    onChange={(e) =>
                      setDraft({ ...draft, description: e.target.value })
                    }
                    rows={4}
                    placeholder="Describe the purpose of this category..."
                    className="w-full px-3.5 py-3 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 outline-none resize-y transition-all focus:bg-white focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/10"
                  />
                </div>

                {formError && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-100">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-700 leading-relaxed">
                      {formError}
                    </p>
                  </div>
                )}
              </div>

              {/* Modal footer */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 px-6 py-4 bg-slate-50/70 border-t border-slate-100">
                <p className="text-[10px] text-slate-400">
                  {isEditing
                    ? "Changes will be saved to this category."
                    : "New category will be added to your configuration."}
                </p>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    disabled={saving}
                    className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-800 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 min-w-32 px-4 py-2.5 text-xs font-semibold rounded-xl bg-emerald-700 text-white shadow-sm hover:bg-emerald-800 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? (
                      <>
                        <Spinner size="sm" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        {isEditing ? "Save changes" : "Create category"}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Reusable components ─────────────────────────────────────────────────────

interface OverviewCardProps {
  label: string;
  value: number;
  description: string;
  icon: React.ReactNode;
  variant?: "default" | "green";
}

function OverviewCard({
  label,
  value,
  description,
  icon,
  variant = "default",
}: OverviewCardProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="text-2xl font-bold tracking-tight text-slate-900 mt-2 tabular-nums">
            {value.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">{description}</p>
        </div>

        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            variant === "green"
              ? "bg-emerald-50 border border-emerald-100 text-emerald-700"
              : "bg-slate-100 border border-slate-200 text-slate-600"
          }`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
