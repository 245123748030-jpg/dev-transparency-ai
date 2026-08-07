import { useCallback, useMemo } from "react";
import { Link } from "react-router";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  Activity as ActivityIcon,
  ArrowRight,
  Database,
  Loader2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatBlock } from "@/components/StatBlock";
import { WeeklySummaryCard } from "@/components/WeeklySummaryCard";
import { CommitChart, type WeekPoint } from "@/components/CommitChart";
import { EventCard, type ActivityEvent } from "@/components/EventCard";
import { diffLabel, formatNumber, pluralize, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  computeProjectInsights,
  startOfWeekUtc,
  type ProjectInsights,
} from "@/lib/insights";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export default function Dashboard() {
  const projects = useQuery(api.projects.list);
  const commits = useQuery(api.activity.recentCommits, { limit: 300 });
  const prs = useQuery(api.activity.pullRequests, { limit: 80 });
  const summaries = useQuery(api.activity.summaries, { limit: 20 });

  const repoName = useCallback(
    (projectId: string) => {
      const project = projects?.find((p) => p._id === projectId);
      return project ? `${project.owner}/${project.name}` : "unknown repo";
    },
    [projects],
  );

  // Deterministic health / delay / anomaly signals per repository.
  const projectInsights = useMemo(() => {
    const map = new Map<string, ProjectInsights>();
    if (projects === undefined || commits === undefined || prs === undefined) {
      return map;
    }
    for (const project of projects) {
      map.set(
        project._id,
        computeProjectInsights({
          commits: commits.filter((c) => c.projectId === project._id),
          prs: prs.filter((p) => p.projectId === project._id),
        }),
      );
    }
    return map;
  }, [projects, commits, prs]);

  const { weekly, stats7d, recentEvents, featured } = useMemo(() => {
    const now = Date.now();

    // --- 7-day stats ---
    const cutoff = now - 7 * DAY_MS;
    const weekCommits = (commits ?? []).filter((c) => c.authoredAt >= cutoff);
    const weekPrs = (prs ?? []).filter(
      (p) => p.mergedAt !== undefined && p.mergedAt >= cutoff,
    );
    const activeDays = new Set<string>();
    for (const c of weekCommits) activeDays.add(new Date(c.authoredAt).toDateString());
    for (const p of weekPrs) {
      if (p.mergedAt) activeDays.add(new Date(p.mergedAt).toDateString());
    }
    const stats7d = {
      commits: weekCommits.length,
      prsMerged: weekPrs.length,
      activeDays: activeDays.size,
      lines: weekCommits.reduce((n, c) => n + c.additions - c.deletions, 0),
    };

    // --- weekly commit velocity (last 8 weeks) ---
    const thisWeek = startOfWeekUtc(now);
    const weeks = Array.from({ length: 8 }, (_, i) => thisWeek - (7 - i) * WEEK_MS);
    const weekly: WeekPoint[] = weeks.map((weekStart) => ({
      weekStart,
      label: shortDate(weekStart),
    }));
    for (const project of projects ?? []) {
      for (const week of weekly) {
        const count = (commits ?? []).filter(
          (c) =>
            c.projectId === project._id &&
            c.authoredAt >= week.weekStart &&
            c.authoredAt < week.weekStart + WEEK_MS,
        ).length;
        (week as Record<string, number | string>)[project._id] = count;
      }
    }

    // --- recent events (interleaved commits + PRs, newest first) ---
    const events: ActivityEvent[] = [
      ...(commits ?? []).map((commit) => ({
        kind: "commit" as const,
        commit,
        repo: repoName(commit.projectId),
      })),
      ...(prs ?? [])
        .filter((p) => p.state !== "closed")
        .map((pr) => ({
          kind: "pr" as const,
          pr,
          repo: repoName(pr.projectId),
        })),
    ];
    events.sort((a, b) => {
      const ta = a.kind === "commit" ? a.commit.authoredAt : a.pr.createdAt;
      const tb = b.kind === "commit" ? b.commit.authoredAt : b.pr.createdAt;
      return tb - ta;
    });
    const recentEvents = events.slice(0, 7);

    // --- featured digest (most recent weekly summary) ---
    const featured = summaries && summaries.length > 0 ? summaries[0] : null;

    return { weekly, stats7d, recentEvents, featured };
  }, [commits, prs, projects, summaries, repoName]);

  const loading = projects === undefined || commits === undefined || prs === undefined || summaries === undefined;

  if (loading) {
    return (
      <AppShell>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="flex items-center gap-3 border-2 border-foreground/15 bg-card px-5 py-4 font-mono text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            Reading activity…
          </div>
        </div>
      </AppShell>
    );
  }

  const hasDemo = (projects ?? []).some((p) => p.isDemo);

  if (projects !== undefined && projects.length === 0) {
    return (
      <AppShell>
        <div className="flex min-h-[60vh] items-center justify-center px-4">
          <div className="w-full max-w-lg border-2 border-dashed border-foreground/25 bg-card px-8 py-12 text-center shadow-hard-sm">
            <span className="mx-auto grid size-12 place-items-center border-2 border-foreground/25 bg-secondary text-muted-foreground">
              <Database className="size-6" />
            </span>
            <h2 className="mt-5 text-lg font-bold tracking-tight">
              No repositories yet
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Connect a GitHub repository and its real commits and pull
              requests will be explained here — health, delay risk, and
              unusual activity, in plain English.
            </p>
            <Link
              to="/dashboard/projects"
              className="mt-6 inline-flex items-center gap-2 border-2 border-foreground bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              Connect a repository
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const projectSeries = (projects ?? []).map((p) => ({
    key: p._id,
    name: `${p.owner}/${p.name}`,
  }));

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            /overview
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Overview
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            What's happening across your repositories, in plain English.
          </p>
        </div>
        <Link
          to="/dashboard/activity"
          className="inline-flex w-fit items-center gap-2 border-2 border-foreground bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0"
        >
          <ActivityIcon className="size-4" />
          Activity feed
        </Link>
      </div>

      {/* Data source notice */}
      {hasDemo ? (
        <div className="mt-6 flex items-start gap-3 border-2 border-dashed border-foreground/25 bg-secondary/60 px-4 py-3">
          <span className="mt-1 size-2 shrink-0 bg-primary" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">
              Sample workspace.
            </span>{" "}
            The activity below is seeded demo data. Connect real GitHub
            repositories from the{" "}
            <Link
              to="/dashboard/projects"
              className="font-semibold text-foreground underline decoration-primary underline-offset-2 hover:text-primary"
            >
              repositories page
            </Link>{" "}
            to see live activity instead.
          </p>
        </div>
      ) : (
        <div className="mt-6 flex items-start gap-3 border-2 border-foreground/15 bg-card px-4 py-3">
          <span className="mt-1 size-2 shrink-0 bg-primary" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">
              Live GitHub sync.
            </span>{" "}
            This activity is pulled from your connected repositories.{" "}
            <Link
              to="/dashboard/projects"
              className="font-semibold text-primary hover:underline"
            >
              Manage repositories →
            </Link>
          </p>
        </div>
      )}

      {/* Featured weekly digest */}
      {featured && (
        <div className="mt-8">
          <SectionTitle label="Latest digest" title="This week, in plain English" />
          <div className="mt-3">
            <WeeklySummaryCard
              summary={featured}
              repo={repoName(featured.projectId)}
            />
          </div>
        </div>
      )}

      {/* 7-day stats */}
      <div className="mt-8">
        <SectionTitle label="Last 7 days" title="What moved" />
        <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatBlock
            label="Commits"
            value={formatNumber(stats7d.commits)}
            note={stats7d.commits > 0 ? "across all repositories" : "quiet week"}
          />
          <StatBlock
            label="PRs merged"
            value={formatNumber(stats7d.prsMerged)}
            note="pull requests landed"
          />
          <StatBlock
            label="Active days"
            value={formatNumber(stats7d.activeDays)}
            note="of the last 7"
          />
          <StatBlock
            label="Lines changed"
            value={`${stats7d.lines >= 0 ? "+" : ""}${formatNumber(stats7d.lines)}`}
            note="net additions minus deletions"
            accent
          />
        </div>
      </div>

      {/* Commit velocity chart */}
      <div className="mt-8 border-2 border-foreground/15 bg-card shadow-hard-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-foreground/15 bg-muted/60 px-5 py-3">
          <div>
            <h3 className="text-sm font-bold tracking-tight">
              Commit velocity
            </h3>
            <p className="font-mono text-[11px] text-muted-foreground">
              commits per week · last 8 weeks
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {projectSeries.map((s, i) => (
              <span
                key={s.key}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground"
              >
                <span
                  className="inline-block size-2.5 border border-foreground/40"
                  style={{ background: ["var(--primary)", "var(--chart-2)", "var(--chart-3)"][i % 3] }}
                />
                {s.name}
              </span>
            ))}
          </div>
        </div>
        <div className="px-4 py-4 sm:px-5">
          <CommitChart data={weekly} series={projectSeries} />
        </div>
      </div>

      {/* Recent activity */}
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
          {recentEvents.length === 0 && (
            <p className="px-5 py-8 text-sm text-muted-foreground">
              No activity yet. Connect a repository to get started.
            </p>
          )}
          {recentEvents.map((event) => (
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

      {/* Repos summary strip */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {(projects ?? []).map((project) => {
          const insights = projectInsights.get(project._id);
          const healthTone =
            insights && insights.healthScore < 55
              ? "bg-chart-4"
              : insights && insights.healthScore < 75
                ? "bg-chart-2"
                : "bg-primary";
          return (
            <Link
              key={project._id}
              to={`/dashboard/projects/${project._id}`}
              className="group flex items-center justify-between gap-4 border-2 border-foreground/15 bg-card px-5 py-4 shadow-hard-sm transition-colors hover:border-foreground/40"
            >
              <div className="min-w-0">
                <p className="truncate font-mono text-sm font-bold">
                  {project.owner}/{project.name}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {pluralize(project.commitCount, "commit")} ·{" "}
                  {pluralize(project.prMergedCount, "PR")} ·{" "}
                  {diffLabel(project.additions, project.deletions)}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                {insights && (
                  <span
                    title={insights.verdict}
                    className="inline-flex items-center gap-1.5 border border-foreground/20 px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground"
                  >
                    <span className={cn("inline-block size-2", healthTone)} />
                    {insights.healthScore} · {insights.delayLabel.toLowerCase()}
                  </span>
                )}
                <span className="font-mono text-[11px] font-medium text-primary transition-transform duration-150 group-hover:translate-x-0.5">
                  Insights →
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}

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
