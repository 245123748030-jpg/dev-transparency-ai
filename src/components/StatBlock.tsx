import { cn } from "@/lib/utils";

/**
 * Flat neobrutalist stat block: uppercase mono label, big mono value,
 * optional note. `accent` renders the block in signal green.
 */
export function StatBlock({
  label,
  value,
  note,
  accent = false,
  className,
}: {
  label: string;
  value: string;
  note?: string;
  accent?: boolean;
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
      {note && (
        <p
          className={cn(
            "mt-2 text-xs",
            accent ? "text-primary-foreground/70" : "text-muted-foreground",
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}
