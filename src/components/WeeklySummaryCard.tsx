import { CalendarDays, FileText } from "lucide-react";
import type { Doc } from "@/convex/_generated/dataModel";
import { formatNumber, weekRange } from "@/lib/format";

type Summary = Doc<"weeklySummaries">;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="font-mono text-sm font-bold tabular-nums">{value}</span>
      <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
    </span>
  );
}

/**
 * A weekly digest rendered as a flat, bordered narrative block — the v1
 * "explain GitHub activity" output. The headline and body are plain
 * English; the stats strip is the raw data underneath.
 */
export function WeeklySummaryCard({
  summary,
  repo,
  compact = false,
}: {
  summary: Summary;
  repo: string;
  compact?: boolean;
}) {
  return (
    <div className="border-2 border-foreground/15 bg-card shadow-hard-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-foreground/15 bg-muted/60 px-5 py-2.5">
        <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          <CalendarDays className="size-3.5 text-primary" />
          Weekly digest · {weekRange(summary.weekStart)}
        </span>
        <span className="inline-flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
          <FileText className="size-3.5" />
          {repo}
        </span>
      </div>
      <div className="px-5 py-4">
        <h3 className="text-base font-bold leading-snug tracking-tight">
          {summary.headline}
        </h3>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {summary.content}
        </p>
        {!compact && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t-2 border-foreground/10 pt-3.5">
            <Stat label="commits" value={formatNumber(summary.stats.commits)} />
            <Stat label="PRs merged" value={formatNumber(summary.stats.prsMerged)} />
            <Stat
              label="lines changed"
              value={`+${formatNumber(summary.stats.additions)} −${formatNumber(
                summary.stats.deletions,
              )}`}
            />
            <Stat label="active days" value={formatNumber(summary.stats.activeDays)} />
            <Stat
              label="contributors"
              value={formatNumber(summary.stats.contributors)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
