import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Loader2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EventCard, type ActivityEvent } from "@/components/EventCard";
import { dayLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

type TypeFilter = "all" | "commit" | "pr";

const TYPE_TABS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All activity" },
  { value: "commit", label: "Commits" },
  { value: "pr", label: "Pull requests" },
];

export default function Activity() {
  const projects = useQuery(api.projects.list);
  const commits = useQuery(api.activity.recentCommits, { limit: 300 });
  const prs = useQuery(api.activity.pullRequests, { limit: 100 });

  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");

  const repoName = (projectId: string) => {
    const project = projects?.find((p) => p._id === projectId);
    return project ? `${project.owner}/${project.name}` : "unknown repo";
  };

  const groups = useMemo(() => {
    const events: ActivityEvent[] = [
      ...(commits ?? []).map((commit) => ({
        kind: "commit" as const,
        commit,
        repo: repoName(commit.projectId),
      })),
      ...(prs ?? []).map((pr) => ({
        kind: "pr" as const,
        pr,
        repo: repoName(pr.projectId),
      })),
    ];

    const filtered = events.filter((e) => {
      if (typeFilter === "commit" && e.kind !== "commit") return false;
      if (typeFilter === "pr" && e.kind !== "pr") return false;
      const projectId = e.kind === "commit" ? e.commit.projectId : e.pr.projectId;
      if (projectFilter !== "all" && projectId !== projectFilter) return false;
      return true;
    });

    filtered.sort((a, b) => {
      const ta = a.kind === "commit" ? a.commit.authoredAt : a.pr.createdAt;
      const tb = b.kind === "commit" ? b.commit.authoredAt : b.pr.createdAt;
      return tb - ta;
    });

    const grouped = new Map<string, ActivityEvent[]>();
    for (const event of filtered) {
      const ts = event.kind === "commit" ? event.commit.authoredAt : event.pr.createdAt;
      const key = new Date(ts).toDateString();
      const list = grouped.get(key) ?? [];
      list.push(event);
      grouped.set(key, list);
    }
    return Array.from(grouped.entries())
      .map(([key, events]) => ({
        key,
        label: dayLabel(events[0].kind === "commit" ? events[0].commit.authoredAt : events[0].pr.createdAt),
        events,
      }))
      .sort((a, b) => (a.key < b.key ? 1 : -1));
  }, [commits, prs, projects, typeFilter, projectFilter, repoName]);

  const loading = commits === undefined || prs === undefined || projects === undefined;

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

  return (
    <AppShell>
      <div>
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          /activity
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Activity
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Every commit and pull request, explained — newest first.
        </p>
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex border-2 border-foreground/20 bg-background p-1">
          {TYPE_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setTypeFilter(tab.value)}
              className={cn(
                "border-2 px-3.5 py-1.5 text-sm font-medium transition-colors",
                typeFilter === tab.value
                  ? "border-foreground bg-primary font-bold text-primary-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="h-10 border-2 border-foreground/20 bg-background px-3 font-mono text-xs text-foreground outline-none transition-colors hover:border-foreground focus-visible:border-primary"
        >
          <option value="all">All repositories</option>
          {(projects ?? []).map((project) => (
            <option key={project._id} value={project._id}>
              {project.owner}/{project.name}
            </option>
          ))}
        </select>
      </div>

      {/* Feed */}
      {groups.length === 0 ? (
        <div className="mt-8 border-2 border-dashed border-foreground/20 px-6 py-14 text-center">
          <p className="font-mono text-sm text-foreground">No activity found</p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Try a different filter, or connect more repositories.
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {groups.map((group) => (
            <section key={group.key}>
              <div className="mb-2 flex items-center gap-3">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </h2>
                <span className="h-px flex-1 bg-foreground/10" />
                <span className="font-mono text-[11px] text-muted-foreground">
                  {group.events.length}
                </span>
              </div>
              <div className="divide-y-2 divide-foreground/10 border-2 border-foreground/15 bg-card shadow-hard-sm">
                {group.events.map((event) => (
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
            </section>
          ))}
        </div>
      )}
    </AppShell>
  );
}
