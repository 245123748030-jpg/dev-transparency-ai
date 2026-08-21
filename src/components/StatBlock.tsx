import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Flat neobrutalist stat block: uppercase mono label, big mono value,
 * optional note. `accent` renders the block in signal green.
 * Optional `delta` / `deltaLabel` render a week-over-week comparison chip.
 */
export function StatBlock({
  label,
  value,
  note,
  accent = false,
  delta,
  className,
}: {
  label: string;
  value: string;
  note?: string;
  accent?: boolean;
  delta?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-2 bg-card px-5 py-4 shadow-hard-sm transition-colors",
        accent
          ? "border-foreground bg-primary text-primary-foreground"
          : "border-foreground/15",
        className,
      )}
    >
      <p
        className={cn(
          "font-mono text-[11px] font-medium uppercase tracking-wider",
          accent ? "text-primary-foreground/70" : "text-muted-foreground",
        )}
      >
        {label}
      </p>
      <p className="mt-1 font-mono text-3xl font-bold tabular-nums leading-none">
        {value}
      </p>
      <div className="mt-2 flex items-center gap-2">
        {note && (
          <p
            className={cn(
              "text-xs",
              accent ? "text-primary-foreground/70" : "text-muted-foreground",
            )}
          >
            {note}
          </p>
        )}
        {delta !== undefined && delta !== 0 && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 border px-1.5 py-px font-mono text-[10px] font-medium",
              delta > 0
                ? "border-primary/40 text-primary"
                : "border-chart-4/40 text-chart-4",
            )}
          >
            {delta > 0 ? (
              <ArrowUp className="size-2.5" />
            ) : (
              <ArrowDown className="size-2.5" />
            )}
            {delta > 0 ? "+" : ""}{delta}
          </span>
        )}
        {delta === 0 && (
          <span className="inline-flex items-center gap-0.5 border border-foreground/20 px-1.5 py-px font-mono text-[10px] font-medium text-muted-foreground">
            <Minus className="size-2.5" />
            0
          </span>
        )}
      </div>
    </div>
  );
}
