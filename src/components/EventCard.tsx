import { GitCommitHorizontal, GitPullRequest, GitMerge } from "lucide-react";
import type { Doc } from "@/convex/_generated/dataModel";
import { diffLabel, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

type Commit = Doc<"commits">;
type Pr = Doc<"pullRequests">;

export type ActivityEvent =
  | { kind: "commit"; commit: Commit; repo: string }
  | { kind: "pr"; pr: Pr; repo: string };

const CATEGORY_LABEL: Record<string, string> = {
  feature: "feature",
  fix: "fix",
  refactor: "refactor",
  chore: "chore",
  docs: "docs",
  test: "test",
  perf: "perf",
  build: "build",
  other: "other",
};

const CATEGORY_STYLE: Record<string, string> = {
  feature: "border-primary/60 text-primary",
  fix: "border-chart-2/60 text-chart-2",
  refactor: "border-chart-3/60 text-chart-3",
  chore: "border-foreground/25 text-muted-foreground",
  docs: "border-foreground/25 text-muted-foreground",
  test: "border-chart-5/60 text-chart-5",
  perf: "border-primary/60 text-primary",
  build: "border-foreground/25 text-muted-foreground",
  other: "border-foreground/25 text-muted-foreground",
};

function Chip({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center border px-1.5 py-px font-mono text-[10px] font-medium uppercase tracking-wide",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A single explained event in the activity feed. */
export function EventCard({ event }: { event: ActivityEvent }) {
  if (event.kind === "commit") {
    const { commit, repo } = event;
    const category = commit.category ?? "other";
    return (
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-4 py-4 transition-colors hover:bg-accent/40 sm:px-5">
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center border-2 border-foreground/15 bg-background">
          <GitCommitHorizontal className="size-4 text-primary" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-semibold leading-snug">
              {commit.messageSubject}
            </p>
            <Chip className={CATEGORY_STYLE[category]}>
              {CATEGORY_LABEL[category]}
            </Chip>
          </div>
          <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {commit.explanation}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted-foreground/80">
            <span className="text-muted-foreground">{commit.sha}</span>
            <span className="text-foreground/40">·</span>
            <span>{commit.authorName}</span>
            <span className="text-foreground/40">·</span>
            <span>{timeAgo(commit.authoredAt)}</span>
            <span className="text-foreground/40">·</span>
            <span>{diffLabel(commit.additions, commit.deletions)}</span>
            <span className="text-foreground/40">·</span>
            <span>{repo}</span>
          </p>
        </div>
      </div>
    );
  }

  const { pr, repo } = event;
  const merged = pr.state === "merged";
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-4 py-4 transition-colors hover:bg-accent/40 sm:px-5">
      <span
        className={cn(
          "mt-0.5 grid size-7 shrink-0 place-items-center border-2 border-foreground/15 bg-background",
          merged && "bg-primary",
        )}
      >
        {merged ? (
          <GitMerge className="size-4 text-primary-foreground" />
        ) : (
          <GitPullRequest className="size-4 text-chart-2" />
        )}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm font-semibold leading-snug">
            {pr.title}
            <span className="ml-1.5 font-mono text-xs font-medium text-muted-foreground">
              #{pr.number}
            </span>
          </p>
          <Chip
            className={
              merged
                ? "border-primary/60 text-primary"
                : "border-chart-2/60 text-chart-2"
            }
          >
            {pr.state}
          </Chip>
        </div>
        <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {pr.explanation}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted-foreground/80">
          <span>{pr.author}</span>
          <span className="text-foreground/40">·</span>
          <span>{merged ? "merged" : "opened"} {timeAgo(pr.createdAt)}</span>
          <span className="text-foreground/40">·</span>
          <span>{diffLabel(pr.additions, pr.deletions)}</span>
          <span className="text-foreground/40">·</span>
          <span>{repo}</span>
        </p>
      </div>
    </div>
  );
}
