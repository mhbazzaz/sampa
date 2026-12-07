import clsx from "clsx";

interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function Spinner({ size = "md", className }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={clsx(
        "inline-block shrink-0 animate-spin rounded-full border-[2.5px] border-slate-200 border-t-emerald-600",
        size === "sm" && "h-4 w-4",
        size === "md" && "h-7 w-7",
        size === "lg" && "h-11 w-11 border-[3px]",
        className,
      )}
    />
  );
}

export function FullPageSpinner() {
  return (
    <div
      className="flex min-h-[400px] flex-col items-center justify-center gap-4"
      role="status"
      aria-busy="true"
      aria-label="Loading application"
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50 shadow-sm">
        <Spinner size="lg" />
      </div>

      <div className="text-center">
        <p className="text-sm font-semibold tracking-tight text-slate-800">
          Loading
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Please wait while we prepare your data
        </p>
      </div>
    </div>
  );
}
