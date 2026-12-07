import { AlertCircle, RefreshCw } from "lucide-react";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center px-6 py-12">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-red-100 bg-red-50 shadow-sm">
        <AlertCircle className="h-6 w-6 text-red-500" strokeWidth={1.8} />
      </div>

      <div className="max-w-md text-center">
        <h3 className="text-sm font-semibold tracking-tight text-slate-900">
          Something went wrong
        </h3>

        <p className="mt-2 text-[13px] leading-6 text-slate-500">{message}</p>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-emerald-900/10 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-800 hover:bg-emerald-800 hover:shadow-md focus:outline-none focus:ring-4 focus:ring-emerald-100 active:translate-y-0"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
          Try again
        </button>
      )}
    </div>
  );
}
