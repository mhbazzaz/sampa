import { EventStatus } from "@/types";
import { getStatusConfig } from "@/utils/status";
import clsx from "clsx";

interface StatusBadgeProps {
  status: EventStatus;
  size?: "sm" | "md";
}

export function StatusBadge({ status, size = "md" }: StatusBadgeProps) {
  const cfg = getStatusConfig(status);

  return (
    <span
      className={clsx(
        "inline-flex w-fit items-center gap-2 whitespace-nowrap rounded-full border font-semibold tracking-tight",
        "transition-colors duration-150",
        cfg.bg,
        cfg.border,
        cfg.color,
        size === "sm" ? "px-2.5 py-1 text-[10px]" : "px-3 py-1.5 text-xs",
      )}
    >
      <span
        className={clsx(
          "relative inline-flex shrink-0 items-center justify-center rounded-full",
          size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2",
          cfg.dot,
        )}
      />

      <span className="leading-none">{cfg.label}</span>
    </span>
  );
}
