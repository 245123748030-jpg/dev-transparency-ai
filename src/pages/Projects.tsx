import { useEffect, useState } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import { Link } from "react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Database,
  Github,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/use-auth";
import { diffLabel, pluralize, shortDate, timeAgo } from "@/lib/format";

interface RepoInfo {
  id: number;
  fullName: string;
  owner: string;
  name: string;
  description?: string;
  language?: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  pushedAt?: string;
}

interface GitHubProfile {
  login: string;
  avatarUrl?: string;
}

export default function Projects() {
  const projects = useQuery(api.projects.list);
  const connection = useQuery(api.sync.gitHubConnection);
  const gitHubProfile = useAction(api.sync.gitHubProfile);
  const listRepos = useAction(api.sync.listRepos);
  const syncRepo = useAction(api.sync.syncRepo);
  const syncAllRepos = useAction(api.sync.syncAllRepos);
  const disconnectRepo = useMutation(api.sync.disconnectRepo);
  const removeDemoData = useMutation(api.demo.removeDemoData);
  const { signIn } = useAuth();

  const [profile, setProfile] = useState<GitHubProfile | null>(null);
  const [repos, setRepos] = useState<RepoInfo[] | null>(null);
  const [reposLoading, setReposLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [syncing, setSyncing] = useState<Record<string, boolean>>({});
  const [syncingAll, setSyncingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connected = connection?.connected ?? false;

  // When GitHub gets linked, load the profile and repository picker. State
  // updates happen only after the fetch resolves (async continuation), so the
  // effect never calls setState synchronously.
  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    void (async () => {
      try {
        const [prof, repoList] = await Promise.all([
          gitHubProfile(),
          listRepos(),
        ]);
        if (cancelled) return;
        setError(null);
        if (prof) setProfile(prof);
        setRepos(repoList ?? []);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your GitHub repositories.",
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [connected, gitHubProfile, listRepos]);

  // The picker shows a loading row while the initial profile/repo fetch is in
  // flight. Derived from connection + loaded state so no effect setState is
  // needed; the Refresh button toggles `reposLoading` directly instead.
  const pickerLoading =
    reposLoading || (connected && repos === null && !error);

  const handleConnect = async () => {
    setError(null);
    try {
      await signIn("github", { redirectTo: "/dashboard/projects" });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "GitHub sign-in failed. Add your AUTH_GITHUB_ID and AUTH_GITHUB_SECRET keys, then try again.";
      setError(message);
      toast.error("GitHub sign-in failed", { description: message });
    }
  };

  const refreshRepos = async () => {
    if (!connected) return;
    setReposLoading(true);
    setError(null);
    try {
      setRepos(await listRepos());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not refresh repositories.",
      );
    } finally {
      setReposLoading(false);
    }
  };

  const handleSync = async (owner: string, name: string) => {
    const fullName = `${owner}/${name}`;
    setSyncing((s) => ({ ...s, [fullName]: true }));
    setError(null);
    try {
      const result = await syncRepo({ owner, name });
      toast.success("Repository synced", {
        description:
          result.commitsSynced > 0 || result.prsSynced > 0
            ? `${fullName} — ${pluralize(result.commitsSynced, "new commit")}, ${pluralize(
                result.prsSynced,
                "pull request",
              )}.`
            : `${fullName} is up to date — nothing new to sync.`,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Sync failed — check the repository name and your GitHub access.";
      setError(message);
      toast.error("Sync failed", { description: message });
    } finally {
      setSyncing((s) => ({ ...s, [fullName]: false }));
    }
  };

  const handleDisconnect = async (
    projectId: Id<"projects">,
    fullName: string,
  ) => {
    try {
      await disconnectRepo({ projectId });
      toast.success("Repository removed", {
        description: `${fullName} and its synced activity were deleted.`,
      });
    } catch (err) {
      toast.error("Could not remove repository", {
        description:
          err instanceof Error ? err.message : "Something went wrong.",
      });
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    setError(null);
    try {
      const result = await syncAllRepos();
      toast.success("Sync complete", {
        description: `${pluralize(result.synced, "repository")} refreshed, ${pluralize(
          result.skipped,
          "skipped",
        )} (recently synced), ${pluralize(result.failed, "failed")}.`,
      });
    } catch (err) {
      toast.error("Sync all failed", {
        description:
          err instanceof Error ? err.message : "Something went wrong.",
      });
    } finally {
      setSyncingAll(false);
    }
  };

  const handleRemoveDemo = async () => {
    try {
      await removeDemoData();
      toast.success("Sample workspace removed", {
        description: "Demo repositories and their activity were deleted.",
      });
    } catch (err) {
      toast.error("Could not remove sample data", {
        description:
          err instanceof Error ? err.message : "Something went wrong.",
      });
    }
  };

  const loading =
    projects === undefined || connection === undefined;

  if (loading) {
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

  const connectedSet = new Set(
    (projects ?? []).map((p) => `${p.owner}/${p.name}`),
  );
  const demoProjects = (projects ?? []).filter((p) => p.isDemo);
  const liveProjects = (projects ?? []).filter((p) => !p.isDemo);
  const query = search.trim().toLowerCase();
  const filteredRepos = (repos ?? []).filter(
    (r) =>
      query.length === 0 ||
      r.fullName.toLowerCase().includes(query) ||
      (r.description ?? "").toLowerCase().includes(query),
  );

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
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
        {connected && profile && (
          <div className="inline-flex w-fit items-center gap-2.5 border-2 border-foreground/20 bg-card px-3.5 py-2 shadow-hard-sm">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.login}
                className="size-6 border border-foreground/25"
              />
            ) : (
              <span className="grid size-6 place-items-center border border-foreground/25 bg-secondary">
                <Github className="size-3.5" />
              </span>
            )}
            <span className="font-mono text-xs font-semibold">
              @{profile.login}
            </span>
            <span className="inline-flex items-center gap-1 border border-primary/40 bg-primary/10 px-1.5 py-px font-mono text-[9px] font-medium uppercase tracking-wider text-primary">
              <Check className="size-2.5" />
              linked
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-6 border-2 border-chart-4/60 bg-chart-4/10 px-4 py-3">
          <p className="text-sm font-semibold text-chart-4">{error}</p>
          {!connected && (
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              Set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET in your project keys,
              then try again.
            </p>
          )}
        </div>
      )}

      {/* GitHub connection */}
      {!connected ? (
        <div className="mt-8 flex flex-col items-start gap-6 border-2 border-foreground/15 bg-card p-6 shadow-hard-sm sm:flex-row sm:items-center sm:p-8">
          <span className="grid size-14 shrink-0 place-items-center border-2 border-foreground bg-primary text-primary-foreground shadow-hard-sm">
            <Github className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold tracking-tight">
              Connect your GitHub account
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Link GitHub once, then choose which repositories to sync. Dev
              Transparency AI will pull in real commits and pull requests and
              explain them in plain English — refreshed whenever you ask.
            </p>
          </div>
          <button
            type="button"
            onClick={handleConnect}
            className="inline-flex shrink-0 items-center gap-2 border-2 border-foreground bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0"
          >
            <Github className="size-4" />
            Connect with GitHub
          </button>
        </div>
      ) : (
        <div className="mt-8 border-2 border-foreground/15 bg-card shadow-hard-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-foreground/10 bg-muted/60 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold tracking-tight">
                Add a repository
              </h2>
              <p className="font-mono text-[11px] text-muted-foreground">
                synced from your GitHub account · first 100 repos by recency
              </p>
            </div>
            <button
              type="button"
              onClick={refreshRepos}
              disabled={reposLoading}
              className="inline-flex items-center gap-1.5 border-2 border-foreground/20 px-3 py-1.5 font-mono text-[11px] font-medium transition-colors hover:border-foreground hover:bg-accent disabled:opacity-50"
            >
              <RefreshCw
                className={`size-3.5 ${reposLoading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>

          <div className="px-5 pt-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your repositories…"
                className="h-10 w-full border-2 border-foreground/20 bg-background pl-9 pr-3 font-mono text-sm outline-none transition-colors focus:border-primary"
              />
            </div>
          </div>

          <div className="mt-3 max-h-80 overflow-y-auto divide-y divide-foreground/10">
            {pickerLoading && repos === null && (
              <div className="flex items-center justify-center gap-3 px-5 py-10 font-mono text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-primary" />
                Loading your repositories…
              </div>
            )}
            {!pickerLoading && filteredRepos.length === 0 && (
              <p className="px-5 py-10 text-center font-mono text-sm text-muted-foreground">
                {query.length > 0
                  ? `No repositories match "${search}".`
                  : "No repositories found in this account."}
              </p>
            )}
            {filteredRepos.map((repo) => {
              const isConnected = connectedSet.has(repo.fullName);
              const isSyncing = syncing[repo.fullName] ?? false;
              return (
                <div
                  key={repo.id}
                  className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/40"
                >
                  <Github className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-sm font-semibold">
                      {repo.fullName}
                      {repo.private && (
                        <Lock className="ml-1.5 inline size-3 text-muted-foreground" />
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {repo.description ??
                        (repo.language
                          ? `A ${repo.language} repository`
                          : "No description provided")}
                    </p>
                  </div>
                  {repo.language && (
                    <span className="hidden shrink-0 border border-foreground/25 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground sm:inline">
                      {repo.language}
                    </span>
                  )}
                  {isConnected ? (
                    <button
                      type="button"
                      onClick={() => handleSync(repo.owner, repo.name)}
                      disabled={isSyncing}
                      className="inline-flex shrink-0 items-center gap-1.5 border-2 border-foreground/20 px-3 py-1.5 font-mono text-[11px] font-medium transition-colors hover:border-foreground hover:bg-accent disabled:opacity-50"
                    >
                      {isSyncing ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="size-3.5" />
                      )}
                      Sync now
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSync(repo.owner, repo.name)}
                      disabled={isSyncing}
                      className="inline-flex shrink-0 items-center gap-1.5 border-2 border-foreground bg-primary px-3 py-1.5 font-mono text-[11px] font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50"
                    >
                      {isSyncing ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Database className="size-3.5" />
                      )}
                      Connect
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Connected repositories */}        <div className="mt-10 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              /watched
            </p>
            <h2 className="mt-1 text-lg font-bold tracking-tight">
              Your repositories
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {connected && liveProjects.length > 0 && (
              <button
                type="button"
                onClick={handleSyncAll}
                disabled={syncingAll}
                className="inline-flex items-center gap-2 border-2 border-foreground bg-primary px-3.5 py-2 font-mono text-[11px] font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50"
              >
                <RefreshCw
                  className={`size-3.5 ${syncingAll ? "animate-spin" : ""}`}
                />
                {syncingAll ? "Syncing all…" : "Sync all"}
              </button>
            )}
            {demoProjects.length > 0 && (
              <button
                type="button"
                onClick={handleRemoveDemo}
                className="inline-flex items-center gap-2 border-2 border-foreground/20 px-3.5 py-2 font-mono text-[11px] font-medium text-muted-foreground transition-colors hover:border-chart-4/60 hover:text-chart-4"
              >
                <Trash2 className="size-3.5" />
                Remove sample workspace
              </button>
            )}
          </div>
        </div>

      {(projects ?? []).length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-3 border-2 border-dashed border-foreground/25 bg-background px-6 py-14 text-center">
          <span className="grid size-12 place-items-center border-2 border-foreground/25 bg-secondary text-muted-foreground">
            <Database className="size-6" />
          </span>
          <p className="text-sm font-bold">Nothing synced yet</p>
          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            {connected
              ? "Pick a repository above and hit Connect. Its real commits and pull requests will show up here, explained in plain English."
              : "Connect your GitHub account, then choose a repository to start watching."}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-5 md:grid-cols-2">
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
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {project.isDemo && (
                    <span className="border border-dashed border-foreground/30 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                      sample
                    </span>
                  )}
                  {project.language && (
                    <span className="border border-foreground/25 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                      {project.language}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4">
                <span className="font-mono text-xs">
                  <span className="font-bold">
                    {pluralize(project.commitCount, "commit")}
                  </span>
                  <span className="text-muted-foreground"> · synced</span>
                </span>
                <span className="font-mono text-xs">
                  <span className="font-bold">
                    {pluralize(project.prMergedCount, "PR")}
                  </span>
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
                  {project.lastSyncedAt
                    ? `Synced ${timeAgo(project.lastSyncedAt)}`
                    : project.lastActivityAt
                      ? `Last activity ${shortDate(project.lastActivityAt)}`
                      : "No activity yet"}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSync(project.owner, project.name)}
                    disabled={syncing[`${project.owner}/${project.name}`]}
                    className="inline-flex items-center gap-1.5 border-2 border-foreground/20 px-3 py-1.5 font-mono text-[11px] font-medium transition-colors hover:border-foreground hover:bg-accent disabled:opacity-50"
                  >
                    {syncing[`${project.owner}/${project.name}`] ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    Sync
                  </button>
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
                  <button
                    type="button"
                    onClick={() =>
                      handleDisconnect(
                        project._id,
                        `${project.owner}/${project.name}`,
                      )
                    }
                    title="Remove repository"
                    className="inline-flex items-center border-2 border-transparent px-2 py-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-chart-4/60 hover:text-chart-4"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Footer */}
      <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t-2 border-foreground/10 pt-6 sm:flex-row sm:items-center">
        <p className="max-w-md font-mono text-[11px] leading-relaxed text-muted-foreground">
          {connected
            ? "Activity is pulled straight from GitHub with your access token — sync anytime to refresh."
            : "Connect GitHub to sync real repositories. Sample data, if present, can be removed above."}
        </p>
      </div>
    </AppShell>
  );
}
