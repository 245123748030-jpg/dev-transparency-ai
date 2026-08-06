import { useMemo } from "react";
import { Link, useParams } from "react-router";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Github,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EventCard, type ActivityEvent } from "@/components/EventCard";
import { StatBlock } from "@/components/StatBlock";
import { WeeklySummaryCard } from "@/components/WeeklySummaryCard";
import {
  computeProjectInsights,
  type DelayRisk,
  type FlagSeverity,
} from "@/lib/insights";
import { diffLabel, formatNumber, pluralize, shortDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const DELAY_TONE: Record<DelayRisk, string> = {
  on_pace: "border-primary/60 text-primary",
  watching: "border-chart-2/60 text-chart-2",
  at_risk: "border-chart-4/60 text-chart-4",
};

const FLAG_TONE: Record<FlagSeverity, string> = {
  info: "border-foreground/25 text-foreground",
  warning: "border-chart-2/60 text-chart-2",
  alert: "border-chart-4/60 text-chart-4",
};

function SectionTitle({ label, title }: { label: string; title: string }) {
  return (
    <div>
      <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <h2 className="mt-1 text-lg font-bold tracking-tight">{title}</h2>
    </div>
  );
}

function InsightBlock({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-2 border-foreground/15 bg-card p-5 shadow-hard-sm">
      <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function HealthGauge({ score }: { score: number }) {
  const tone =
    score >= 75 ? "bg-primary" : score >= 55 ? "bg-chart-2" : "bg-chart-4";
  return (
    <div>
      <div className="flex items-baseline gap-1.5">
        <span className="font-mono text-5xl font-bold tabular-nums leading-none">
          {score}
        </span>
        <span className="font-mono text-[11px] text-muted-foreground">/ 100</span>
      </div>
      <div className="mt-3 h-2.5 w-full border border-foreground/25 bg-background">
        <div className={cn("h-full transition-all", tone)} style={{ width: `${score}%` }} />
      </div>
      <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
        A transparent 0–100 score built from commit consistency, momentum, and
        review throughput over the last eight weeks — the math is shown, never
        hidden.
      </p>
    </div>
  );
}

function WeekStrip({ counts, starts }: { counts: number[]; starts: number[] }) {
  const max = Math.max(...counts, 1);
  return (
    <div className="flex gap-1.5">
      {counts.map((n, i) => (
        <div
          key={starts[i]}
          className="flex flex-1 flex-col items-center gap-1"
          title={`${shortDate(starts[i])}: ${n} commit${n === 1 ? "" : "s"}`}
        >
          <div className="flex h-14 w-full items-end border border-foreground/20 bg-background p-1">
            <div
              className={cn("w-full", n > 0 ? "bg-primary" : "bg-foreground/10")}
              style={{ height: `${Math.max(10, (n / max) * 100)}%` }}
            />
          </div>
          <span className="font-mono text-[9px] text-muted-foreground">
            {shortDate(starts[i])}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function ProjectDetail() {
  const { projectId = "" } = useParams();
  const projects = useQuery(api.projects.list);
  const commits = useQuery(api.activity.recentCommits, { limit: 500 });
  const prs = useQuery(api.activity.pullRequests, { limit: 300 });
  const summaries = useQuery(api.activity.summaries, { limit: 40 });

  const project = projects?.find((p) => p._id === projectId);

  const data = useMemo(() => {
    if (
      project === undefined ||
      commits === undefined ||
      prs === undefined ||
      summaries === undefined
    ) {
      return null;
    }
    const pCommits = commits
      .filter((c) => c.projectId === projectId)
      .sort((a, b) => b.authoredAt - a.authoredAt);
    const pPrs = prs
      .filter((p) => p.projectId === projectId)
      .sort((a, b) => b.createdAt - a.createdAt);
    const pSummaries = summaries.filter((s) => s.projectId === projectId);

    const insights = computeProjectInsights({ commits: pCommits, prs: pPrs });
    const contributors = new Set(pCommits.map((c) => c.authorName)).size;

    const events: ActivityEvent[] = [
      ...pCommits.map((commit) => ({
        kind: "commit" as const,
        commit,
        repo: `${project.owner}/${project.name}`,
      })),
      ...pPrs
        .filter((p) => p.state !== "closed")
        .map((pr) => ({
          kind: "pr" as const,
          pr,
          repo: `${project.owner}/${project.name}`,
        })),
    ];
    events.sort((a, b) => {
      const ta = a.kind === "commit" ? a.commit.authoredAt : a.pr.createdAt;
      const tb = b.kind === "commit" ? b.commit.authoredAt : b.pr.createdAt;
      return tb - ta;
    });

    return { pCommits, pPrs, pSummaries, insights, contributors, events };
  }, [project, projectId, commits, prs, summaries]);

  if (
    projects === undefined ||
    commits === undefined ||
    prs === undefined ||
    summaries === undefined
  ) {
    return (
      <AppShell>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="flex items-center gap-3 border-2 border-foreground/15 bg-card px-5 py-4 font-mono text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            Reading repository…
          </div>
        </div>
      </AppShell>
    );
  }

  if (project === undefined || data === null) {
    return (
      <AppShell>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="max-w-md border-2 border-dashed border-foreground/25 bg-card px-8 py-10 text-center">
            <p className="font-mono text-sm font-bold">Repository not found</p>
            <p className="mt-2 text-sm text-muted-foreground">
              It may have been removed, or the link is out of date.
            </p>
            <Link
              to="/dashboard/projects"
              className="mt-6 inline-flex items-center gap-2 border-2 border-foreground bg-primary px-4 py-2 text-sm font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <ArrowLeft className="size-4" />
              Back to repositories
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const { pSummaries, insights, contributors, events } = data;

  return (
    <AppShell>
      <Link
        to="/dashboard/projects"
        className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        All repositories
      </Link>

      {/* Header */}
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            /repositories/{project.name}
          </p>
          <h1 className="mt-1 truncate font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            {project.owner}/{project.name}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {project.description}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
            {project.language && (
              <span className="border border-foreground/25 px-2 py-0.5 uppercase tracking-wide">
                {project.language}
              </span>
            )}
            {project.isDemo && (
              <span className="border border-dashed border-foreground/30 px-2 py-0.5">
                sample workspace
              </span>
            )}
            {project.lastActivityAt !== undefined && (
              <span className="inline-flex items-center gap-1.5">
                last activity {timeAgo(project.lastActivityAt)}
              </span>
            )}
          </div>
        </div>
        <a
          href={project.url ?? "https://github.com"}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit shrink-0 items-center gap-2 border-2 border-foreground/20 px-4 py-2.5 text-sm font-semibold transition-colors hover:border-foreground hover:bg-accent"
        >
          <Github className="size-4" />
          View on GitHub
          <ArrowUpRight className="size-3.5" />
        </a>
      </div>

      {/* Verdict banner */}
      <div className="mt-6 flex items-start gap-3 border-2 border-primary/50 bg-primary/10 px-4 py-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="text-sm leading-relaxed">
          <span className="font-bold text-foreground">Verdict:</span>{" "}
          <span className="text-foreground/90">{insights.verdict}</span>
        </p>
      </div>

      {/* Insights grid */}
      <div className="mt-6 grid gap-5 md:grid-cols-3">
        <InsightBlock label="Project health">
          <HealthGauge score={insights.healthScore} />
        </InsightBlock>

        <InsightBlock label="Delivery risk">
          <span
            className={cn(
              "inline-flex items-center border px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider",
              DELAY_TONE[insights.delayRisk],
            )}
          >
            {insights.delayLabel}
          </span>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {insights.delayDetail}
          </p>
          <p className="mb-1.5 mt-4 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Commits per week · last 8 weeks
          </p>
          <WeekStrip counts={insights.weekCounts} starts={insights.weekStarts} />
        </InsightBlock>

        <InsightBlock label="Anomaly watch">
          {insights.flags.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              No unusual patterns detected — activity is following the usual
              rhythm. This pane stays quiet unless something deviates.
            </p>
          ) : (
            <ul className="space-y-3">
              {insights.flags.map((flag) => (
                <li key={flag.title} className="border-l-2 border-foreground/15 pl-3">
                  <span
                    className={cn(
                      "inline-flex items-center border px-1.5 py-px font-mono text-[10px] font-medium uppercase tracking-wide",
                      FLAG_TONE[flag.severity],
                    )}
                  >
                    {flag.severity}
                  </span>
                  <p className="mt-1.5 text-sm font-semibold leading-snug">
                    {flag.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {flag.detail}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </InsightBlock>
      </div>

      {/* All-time stats */}
      <div className="mt-8">
        <SectionTitle label="All time" title="Repository totals" />
        <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatBlock
            label="Commits"
            value={formatNumber(data.pCommits.length)}
            note="observed over 8 weeks"
          />
          <StatBlock
            label="PRs merged"
            value={formatNumber(data.pPrs.filter((p) => p.state === "merged").length)}
            note={pluralize(data.pPrs.filter((p) => p.state === "open").length, "PR") + " still open"}
          />
          <StatBlock
            label="Contributors"
            value={formatNumber(contributors)}
            note="distinct committers"
          />
          <StatBlock
            label="Lines changed"
            value={diffLabel(
              data.pCommits.reduce((n, c) => n + c.additions, 0),
              data.pCommits.reduce((n, c) => n + c.deletions, 0),
            )}
            note="net additions minus deletions"
            accent
          />
        </div>
      </div>

      {/* Latest digest */}
      {pSummaries.length > 0 && (
        <div className="mt-8">
          <SectionTitle label="Latest digest" title="This week, in plain English" />
          <div className="mt-3">
            <WeeklySummaryCard
              summary={pSummaries[0]}
              repo={`${project.owner}/${project.name}`}
            />
          </div>
        </div>
      )}

      {/* Digest history */}
      {pSummaries.length > 1 && (
        <div className="mt-8">
          <SectionTitle label="History" title="Previous digests" />
          <div className="mt-3 space-y-3">
            {pSummaries.slice(1).map((summary) => (
              <WeeklySummaryCard
                key={summary._id}
                summary={summary}
                repo={`${project.owner}/${project.name}`}
                compact
              />
            ))}
          </div>
        </div>
      )}

      {/* Activity */}
      <div className="mt-8">
        <div className="flex items-end justify-between">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              /activity
            </p>
            <h2 className="mt-1 text-lg font-bold tracking-tight">
              Recent activity
            </h2>
          </div>
          <Link
            to="/dashboard/activity"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-primary hover:underline"
          >
            View all
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <div className="mt-3 divide-y-2 divide-foreground/10 border-2 border-foreground/15 bg-card shadow-hard-sm">
          {events.length === 0 && (
            <p className="px-5 py-8 text-sm text-muted-foreground">
              No activity yet for this repository.
            </p>
          )}
          {events.slice(0, 8).map((event) => (
            <EventCard
              key={
                event.kind === "commit"
                  ? `c-${event.commit._id}`
                  : `p-${event.pr._id}`
              }
              event={event}
            />
          ))}
        </div>
      </div>
    </AppShell>
  );
}
