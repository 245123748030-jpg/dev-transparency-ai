import { useCallback, useMemo } from "react";
import { Link } from "react-router";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  Activity as ActivityIcon,
  ArrowRight,
  Database,
  GitMerge,
  Loader2,
  Users,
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

  const {
    weekly,
    stats7d,
    prevStats7d,
    recentEvents,
    featured,
    contributors,
    prFunnel,
    healthCards,
  } = useMemo(() => {
    const now = Date.now(); // eslint-disable-line react-hooks/purity -- constant for a single render
    // --- 7-day stats + previous 7-day stats for deltas ---
    const cutoff = now - 7 * DAY_MS;
    const prevCutoff = now - 14 * DAY_MS;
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

    const prevWeekCommits = (commits ?? []).filter(
      (c) => c.authoredAt >= prevCutoff && c.authoredAt < cutoff,
    );
    const prevWeekPrs = (prs ?? []).filter(
      (p) =>
        p.mergedAt !== undefined &&
        p.mergedAt >= prevCutoff &&
        p.mergedAt < cutoff,
    );
    const prevActiveDays = new Set<string>();
    for (const c of prevWeekCommits)
      prevActiveDays.add(new Date(c.authoredAt).toDateString());
    for (const p of prevWeekPrs) {
      if (p.mergedAt) prevActiveDays.add(new Date(p.mergedAt).toDateString());
    }
    const prevStats7d = {
      commits: prevWeekCommits.length,
      prsMerged: prevWeekPrs.length,
      activeDays: prevActiveDays.size,
      lines: prevWeekCommits.reduce((n, c) => n + c.additions - c.deletions, 0),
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

    // --- top contributors (last 7 days) ---
    const contributorMap = new Map<string, number>();
    for (const c of weekCommits) {
      contributorMap.set(
        c.authorName,
        (contributorMap.get(c.authorName) ?? 0) + 1,
      );
    }
    const contributors = [...contributorMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    // --- PR funnel (all time) ---
    const allPrs = prs ?? [];
    const prFunnel = {
      open: allPrs.filter((p) => p.state === "open").length,
      merged: allPrs.filter((p) => p.state === "merged").length,
      closed: allPrs.filter((p) => p.state === "closed").length,
      total: allPrs.length,
    };

    // --- per-repo health cards ---
    const healthCards = (projects ?? []).map((project) => {
      const ins = projectInsights.get(project._id);
      return {
        id: project._id,
        name: `${project.owner}/${project.name}`,
        score: ins?.healthScore ?? 0,
        label: ins?.healthLabel ?? "—",
        delayLabel: ins?.delayLabel ?? "—",
        delayRisk: ins?.delayRisk ?? "on_pace" as const,
      };
    });

    return {
      weekly,
      stats7d,
      prevStats7d,
      recentEvents,
      featured,
      contributors,
      prFunnel,
      healthCards,
    };
  }, [commits, prs, projects, summaries, repoName, projectInsights]);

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

      {/* Health overview */}
      {healthCards.length > 0 && (
        <div className="mt-8">
          <SectionTitle
            label="Health overview"
            title="Project scores at a glance"
          />
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {healthCards.map((card) => {
              const tone =
                card.score >= 75
                  ? "bg-primary"
                  : card.score >= 55
                    ? "bg-chart-2"
                    : "bg-chart-4";
              return (
                <Link
                  key={card.id}
                  to={`/dashboard/projects/${card.id}`}
                  className="group flex items-center gap-4 border-2 border-foreground/15 bg-card px-4 py-3 shadow-hard-sm transition-colors hover:border-foreground/40"
                >
                  <div className="flex flex-col items-center gap-0.5">
                    <span
                      className="font-mono text-2xl font-bold tabular-nums leading-none"
                      style={{
                        color: card.score >= 75
                          ? "var(--primary)"
                          : card.score >= 55
                            ? "var(--chart-2)"
                            : "var(--chart-4)",
                      }}
                    >
                      {card.score}
                    </span>
                    <span className="font-mono text-[9px] text-muted-foreground">
                      /100
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs font-bold">
                      {card.name}
                    </p>
                    <div className="mt-1 h-1.5 w-full bg-foreground/10">
                      <div
                        className={cn("h-full transition-all", tone)}
                        style={{ width: `${card.score}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="font-mono text-[10px] font-medium text-muted-foreground">
                        {card.label}
                      </span>
                      <span className="text-foreground/30">·</span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {card.delayLabel}
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="size-3.5 shrink-0 text-primary opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                </Link>
              );
            })}
          </div>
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
            delta={stats7d.commits - prevStats7d.commits}
          />
          <StatBlock
            label="PRs merged"
            value={formatNumber(stats7d.prsMerged)}
            note="pull requests landed"
            delta={stats7d.prsMerged - prevStats7d.prsMerged}
          />
          <StatBlock
            label="Active days"
            value={formatNumber(stats7d.activeDays)}
            note="of the last 7"
            delta={stats7d.activeDays - prevStats7d.activeDays}
          />
          <StatBlock
            label="Lines changed"
            value={`${stats7d.lines >= 0 ? "+" : ""}${formatNumber(stats7d.lines)}`}
            note="net additions minus deletions"
            accent
            delta={stats7d.lines - prevStats7d.lines}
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

      {/* PR funnel + contributor spotlight side-by-side */}
      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        {/* PR funnel */}
        <div className="border-2 border-foreground/15 bg-card shadow-hard-sm">
          <div className="flex items-center justify-between border-b-2 border-foreground/15 bg-muted/60 px-5 py-3">
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                PR pipeline
              </h3>
              <p className="font-mono text-[11px] text-muted-foreground">
                all pull requests · all repositories
              </p>
            </div>
            <GitMerge className="size-4 text-muted-foreground" />
          </div>
          <div className="px-5 py-4">
            {prFunnel.total === 0 ? (
              <p className="text-sm text-muted-foreground">
                No pull requests yet.
              </p>
            ) : (
              <>
                {/* Stacked bar */}
                <div className="flex h-4 w-full overflow-hidden border border-foreground/20">
                  {prFunnel.merged > 0 && (
                    <div
                      className="bg-primary"
                      style={{
                        width: `${(prFunnel.merged / prFunnel.total) * 100}%`,
                      }}
                    />
                  )}
                  {prFunnel.open > 0 && (
                    <div
                      className="bg-chart-2"
                      style={{
                        width: `${(prFunnel.open / prFunnel.total) * 100}%`,
                      }}
                    />
                  )}
                  {prFunnel.closed > 0 && (
                    <div
                      className="bg-foreground/20"
                      style={{
                        width: `${(prFunnel.closed / prFunnel.total) * 100}%`,
                      }}
                    />
                  )}
                </div>
                {/* Legend */}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                    <span className="inline-block size-2 bg-primary" />
                    Merged
                    <span className="font-bold text-foreground">
                      {prFunnel.merged}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                    <span className="inline-block size-2 bg-chart-2" />
                    Open
                    <span className="font-bold text-foreground">
                      {prFunnel.open}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                    <span className="inline-block size-2 bg-foreground/20" />
                    Closed
                    <span className="font-bold text-foreground">
                      {prFunnel.closed}
                    </span>
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Contributor spotlight */}
        <div className="border-2 border-foreground/15 bg-card shadow-hard-sm">
          <div className="flex items-center justify-between border-b-2 border-foreground/15 bg-muted/60 px-5 py-3">
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                Top contributors
              </h3>
              <p className="font-mono text-[11px] text-muted-foreground">
                most commits · last 7 days
              </p>
            </div>
            <Users className="size-4 text-muted-foreground" />
          </div>
          <div className="px-5 py-4">
            {contributors.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No commits in the last 7 days.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {contributors.map(([name, count], i) => {
                  const maxCount = contributors[0][1];
                  const pct = maxCount > 0 ? (count / maxCount) * 100 : 0;
                  return (
                    <li key={name} className="flex items-center gap-3">
                      <span className="flex size-7 shrink-0 items-center justify-center border border-foreground/20 bg-background font-mono text-[10px] font-bold text-muted-foreground">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between">
                          <span className="truncate text-sm font-semibold">
                            {name}
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-[11px] font-bold tabular-nums">
                            {count}
                          </span>
                        </div>
                        <div className="mt-1 h-1 w-full bg-foreground/10">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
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
