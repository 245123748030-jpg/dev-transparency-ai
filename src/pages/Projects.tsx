import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { toast } from "sonner";
import { Link } from "react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  Github,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { diffLabel, pluralize, shortDate } from "@/lib/format";

export default function Projects() {
  const projects = useQuery(api.projects.list);
  const ensureDemoData = useMutation(api.demo.ensureDemoData);
  const removeDemoData = useMutation(api.demo.removeDemoData);

  const handleConnect = () => {
    toast("GitHub connection is coming", {
      description:
        "Live GitHub OAuth sync lands in the next version. For now, explore the sample workspace.",
    });
  };

  const handleReset = async () => {
    await removeDemoData();
    await ensureDemoData();
    toast("Sample workspace reset", {
      description: "The demo repositories were re-seeded with fresh activity.",
    });
  };

  if (projects === undefined) {
    return (
      <AppShell>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="flex items-center gap-3 border-2 border-foreground/15 bg-card px-5 py-4 font-mono text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            Reading repositories…
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div>
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          /repositories
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Repositories
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          The GitHub repositories Dev Transparency AI watches and explains.
        </p>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {(projects ?? []).map((project) => (
          <div
            key={project._id}
            className="flex flex-col border-2 border-foreground/15 bg-card shadow-hard-sm transition-colors hover:border-foreground/40"
          >
            <div className="flex items-start justify-between gap-3 border-b-2 border-foreground/10 px-5 py-4">
              <div className="min-w-0">
                <Link
                  to={`/dashboard/projects/${project._id}`}
                  className="group inline-flex items-center gap-2 font-mono text-base font-bold"
                >
                  <Github className="size-4 shrink-0 text-primary" />
                  <span className="truncate transition-colors group-hover:text-primary">
                    {project.owner}/{project.name}
                  </span>
                </Link>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {project.description}
                </p>
              </div>
              {project.language && (
                <span className="shrink-0 border border-foreground/25 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                  {project.language}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4">
              <span className="font-mono text-xs">
                <span className="font-bold">{pluralize(project.commitCount, "commit")}</span>
                <span className="text-muted-foreground"> · all time</span>
              </span>
              <span className="font-mono text-xs">
                <span className="font-bold">{pluralize(project.prMergedCount, "PR")}</span>
                <span className="text-muted-foreground"> · merged</span>
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {diffLabel(project.additions, project.deletions)}
              </span>
            </div>

            {project.latestSummary && (
              <div className="mx-5 border-2 border-foreground/10 bg-muted/50 px-4 py-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Latest digest · {shortDate(project.latestSummary.weekStart)}
                </p>
                <p className="mt-1 text-xs font-semibold leading-relaxed">
                  {project.latestSummary.headline}
                </p>
              </div>
            )}

            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t-2 border-foreground/10 px-5 py-3.5">
              <p className="font-mono text-[10px] text-muted-foreground">
                {project.lastActivityAt
                  ? `Last activity ${shortDate(project.lastActivityAt)}`
                  : "No activity yet"}
              </p>
              <div className="flex items-center gap-2">
                <Link
                  to={`/dashboard/projects/${project._id}`}
                  className="inline-flex items-center gap-1.5 border-2 border-foreground bg-primary px-3 py-1.5 font-mono text-[11px] font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0"
                >
                  Insights
                  <ArrowRight className="size-3.5" />
                </Link>
                <a
                  href={project.url ?? "https://github.com"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border-2 border-foreground/20 px-3 py-1.5 font-mono text-[11px] font-medium transition-colors hover:border-foreground hover:bg-accent"
                >
                  GitHub
                  <ArrowUpRight className="size-3.5" />
                </a>
              </div>
            </div>
          </div>
        ))}

        {/* Connect a repository */}
        <button
          type="button"
          onClick={handleConnect}
          className="flex min-h-[220px] flex-col items-center justify-center gap-3 border-2 border-dashed border-foreground/25 bg-background px-6 py-10 text-center transition-colors hover:border-primary hover:bg-primary/5"
        >
          <span className="grid size-12 place-items-center border-2 border-foreground/25 bg-secondary text-muted-foreground transition-colors group-hover:border-primary">
            <Database className="size-6" />
          </span>
          <span className="text-sm font-bold">Connect a repository</span>
          <span className="max-w-xs text-xs leading-relaxed text-muted-foreground">
            Add a GitHub repository to start explaining its activity. Live
            OAuth sync arrives in the next version.
          </span>
        </button>
      </div>

      {/* Footer actions */}
      <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t-2 border-foreground/10 pt-6 sm:flex-row sm:items-center">
        <p className="max-w-md font-mono text-[11px] leading-relaxed text-muted-foreground">
          Current repositories are seeded demo data. Resetting regenerates the
          sample workspace from scratch.
        </p>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-2 border-2 border-foreground/20 px-4 py-2 font-mono text-xs font-medium transition-colors hover:border-foreground hover:bg-accent"
        >
          <RefreshCw className="size-3.5" />
          Reset sample workspace
        </button>
      </div>
    </AppShell>
  );
}
