import { getAuthUserId } from "@convex-dev/auth/server";
import {
  action,
  internalQuery,
  internalMutation,
  mutation,
  query,
  ActionCtx,
  MutationCtx,
} from "./_generated/server";
import { api, internal } from "./_generated/api";
import { v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";

/**
 * Live GitHub sync.
 *
 * After a user signs in with GitHub OAuth, Convex Auth stores the GitHub
 * access token in authAccounts.secret (provider "github"). These functions
 * use that token to read the user's repositories and pull real commits and
 * pull requests into the same tables the dashboard already reads.
 *
 * Actions run arbitrary code (the GitHub API calls) but in this Convex
 * version they touch the database only through runQuery/runMutation, so the
 * token read lives in an internal query and all writes live in an internal
 * mutation invoked from the sync action.
 *
 * Narration stays deterministic and factual: structured data is derived from
 * the GitHub API, and plain-English explanations are generated from that
 * data — matching the product rule that models/decisions come first and
 * language only explains.
 */

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const GITHUB_API = "https://api.github.com";

/* GitHub API response shapes — the API is untyped JSON, so call sites read
 * through these narrow interfaces instead of `any`. */
interface GitHubUser {
  login: string;
  avatar_url?: string;
}
interface GitHubRepo {
  id: number;
  full_name: string;
  name: string;
  owner: { login: string };
  description: string | null;
  language: string | null;
  private: boolean;
  default_branch: string;
  html_url: string;
  pushed_at?: string;
}
interface GitHubCommit {
  sha: string;
  commit?: {
    message?: string;
    author?: { name?: string; date?: string };
    committer?: { date?: string };
  };
  author?: { login?: string } | null;
}
interface GitHubCommitDetail {
  commit?: { author?: { email?: string } };
  stats?: { additions?: number; deletions?: number };
  files?: { filename: string }[];
}
interface GitHubPr {
  number: number;
  title: string;
  state: "open" | "closed";
  merged_at: string | null;
  closed_at: string | null;
  created_at: string;
  user?: { login?: string } | null;
  additions?: number;
  deletions?: number;
  changed_files?: number;
}

type CommitCategory =
  | "feature"
  | "fix"
  | "refactor"
  | "chore"
  | "docs"
  | "test"
  | "perf"
  | "build"
  | "other";

type PrState = "open" | "merged" | "closed";

/* ------------------------------------------------------------------ */
/* GitHub API helpers                                                  */
/* ------------------------------------------------------------------ */

async function githubFetch<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${GITHUB_API}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "dev-transparency-ai",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!res.ok) {
    let message = `GitHub API error (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.message === "string") message = body.message;
    } catch {
      // keep the generic message
    }
    throw new Error(message);
  }
  return res.json() as T;
}

/** The signed-in user's GitHub access token. Never exposed to the client. */
export const readGitHubToken = internalQuery({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) =>
        q.eq("userId", userId).eq("provider", "github"),
      )
      .first();
    return account?.secret ?? null;
  },
});

async function getGitHubToken(ctx: ActionCtx): Promise<string | null> {
  return ctx.runQuery(internal.sync.readGitHubToken);
}

/* ------------------------------------------------------------------ */
/* Connection state                                                    */
/* ------------------------------------------------------------------ */

/** Whether the signed-in user has linked a GitHub account (reactive). */
export const gitHubConnection = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return { connected: false as const };
    }
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) =>
        q.eq("userId", userId).eq("provider", "github"),
      )
      .first();
    return {
      connected: account !== null,
      githubId: account?.providerAccountId,
    };
  },
});

/** The connected GitHub user's login and avatar, for display. */
export const gitHubProfile = action({
  args: {},
  handler: async (ctx) => {
    const token = await getGitHubToken(ctx);
    if (token === null) return null;
    const data = await githubFetch<GitHubUser>("/user", token);
    return {
      login: data.login,
      avatarUrl: data.avatar_url,
    };
  },
});

/* ------------------------------------------------------------------ */
/* Repository discovery                                                */
/* ------------------------------------------------------------------ */

/** The user's GitHub repositories, for the connect picker. */
export const listRepos = action({
  args: {},
  handler: async (ctx) => {
    const token = await getGitHubToken(ctx);
    if (token === null) return [];
    const repos = await githubFetch<GitHubRepo[]>(
      "/user/repos?per_page=100&sort=updated&direction=desc",
      token,
    );
    return repos.map((repo) => ({
      id: repo.id,
      fullName: repo.full_name,
      owner: repo.owner.login,
      name: repo.name,
      description: repo.description ?? undefined,
      language: repo.language ?? undefined,
      private: repo.private,
      defaultBranch: repo.default_branch,
      htmlUrl: repo.html_url,
      pushedAt: repo.pushed_at,
    }));
  },
});

/* ------------------------------------------------------------------ */
/* Narration — explanations are derived from data, never the reverse    */
/* ------------------------------------------------------------------ */

function categorizeCommit(subject: string): CommitCategory {
  const s = subject.trim().toLowerCase();
  if (/^(fix|bug)/.test(s)) return "fix";
  if (/^feat/.test(s)) return "feature";
  if (/^refactor/.test(s)) return "refactor";
  if (/^docs/.test(s)) return "docs";
  if (/^test/.test(s)) return "test";
  if (/^perf/.test(s)) return "perf";
  if (/^build|^ci/.test(s)) return "build";
  if (/^(chore|style)/.test(s)) return "chore";
  return "other";
}

const CATEGORY_VERB: Record<CommitCategory, string> = {
  feature: "new capability",
  fix: "fix",
  refactor: "refactor",
  chore: "housekeeping",
  docs: "documentation",
  test: "test",
  perf: "performance",
  build: "build & CI",
  other: "change",
};

function narrateCommit(input: {
  author: string;
  subject: string;
  category: CommitCategory;
  filesChanged: number;
  additions: number;
  deletions: number;
}): string {
  const noun = CATEGORY_VERB[input.category];
  return `By ${input.author}: "${input.subject}" — a ${noun} touching ${input.filesChanged} file${
    input.filesChanged === 1 ? "" : "s"
  } (+${input.additions} −${input.deletions}).`;
}

function narratePr(input: {
  number: number;
  title: string;
  author: string;
  state: PrState;
  changedFiles: number;
  additions: number;
  deletions: number;
}): string {
  const files = `${input.changedFiles} file${input.changedFiles === 1 ? "" : "s"} (+${input.additions} −${input.deletions})`;
  switch (input.state) {
    case "merged":
      return `Pull request #${input.number} — "${input.title}" — by ${input.author} was merged (${files}).`;
    case "open":
      return `Pull request #${input.number} — "${input.title}" — by ${input.author} is open, waiting on review (${files}).`;
    case "closed":
      return `Pull request #${input.number} — "${input.title}" — by ${input.author} was closed without merging.`;
  }
}

function themePhrase(dominant: CommitCategory | null): string {
  switch (dominant) {
    case "feature":
      return "feature work leading the week";
    case "fix":
      return "fixes and stabilization";
    case "refactor":
      return "refactoring and cleanup";
    case "docs":
      return "documentation updates";
    case "test":
      return "test coverage and validation";
    case "perf":
      return "performance work";
    case "build":
      return "build and CI upkeep";
    case "chore":
      return "housekeeping";
    default:
      return "steady progress";
  }
}

function startOfWeekUtc(ts: number): number {
  const d = new Date(ts);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day);
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime();
}

function subjectOf(message: string): string {
  return message.split("\n")[0].trim();
}

/* ------------------------------------------------------------------ */
/* Sync a repository                                                    */
/* ------------------------------------------------------------------ */

export const syncRepo = action({
  args: { owner: v.string(), name: v.string() },
  handler: async (
    ctx,
    { owner, name },
  ): Promise<{
    projectId: Id<"projects">;
    owner: string;
    name: string;
    commitsSynced: number;
    prsSynced: number;
  }> => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("You must be signed in.");
    const token = await getGitHubToken(ctx);
    if (token === null) {
      throw new Error("Connect your GitHub account first.");
    }

    const now = Date.now();

    // Repository metadata (may be deleted/renamed — tolerate failure).
    let repoMeta: GitHubRepo | null = null;
    try {
      repoMeta = await githubFetch<GitHubRepo>(
        `/repos/${owner}/${name}`,
        token,
      );
    } catch {
      // proceed with the sync anyway
    }

    // Pull requests — the list endpoint includes merge state and diff stats.
    const prs = await githubFetch<GitHubPr[]>(
      `/repos/${owner}/${name}/pulls?state=all&per_page=100&sort=updated&direction=desc`,
      token,
    );

    // Commits since the last sync (trailing 8 weeks on first sync). The last
    // sync time lives in the DB, so ask for it before computing `since`.
    const lastSyncedAt: number | null = await ctx.runQuery(
      internal.sync.lastSyncedAtFor,
      { owner, name },
    );
    const since = lastSyncedAt
      ? new Date(lastSyncedAt - 24 * 3600_000).toISOString()
      : new Date(now - 8 * WEEK_MS).toISOString();
    const commits = await githubFetch<GitHubCommit[]>(
      `/repos/${owner}/${name}/commits?per_page=100&since=${encodeURIComponent(since)}`,
      token,
    );

    // Diff stats need one detail call per commit — run in small batches to
    // stay gentle on GitHub's rate limit.
    const details: (GitHubCommitDetail | null)[] = new Array(
      commits.length,
    ).fill(null);
    const BATCH = 10;
    for (let i = 0; i < commits.length; i += BATCH) {
      const batch = commits.slice(i, i + BATCH);
      const results = await Promise.all(
        batch.map(async (c: GitHubCommit) => {
          try {
            return await githubFetch<GitHubCommitDetail>(
              `/repos/${owner}/${name}/commits/${encodeURIComponent(c.sha)}`,
              token,
            );
          } catch {
            return null;
          }
        }),
      );
      for (let j = 0; j < results.length; j++) details[i + j] = results[j];
    }

    // Normalize into ready-to-store rows (narration generated here).
    const commitInputs = commits.map((c: GitHubCommit, i: number) => {
      const detail = details[i];
      const message = c.commit?.message ?? "";
      const subject = subjectOf(message);
      const category = categorizeCommit(subject);
      const author = c.author?.login ?? c.commit?.author?.name ?? "Unknown";
      const authoredAt = Date.parse(
        c.commit?.author?.date ?? c.commit?.committer?.date ?? "",
      );
      return {
        sha: c.sha,
        authorName: author,
        authorEmail: detail?.commit?.author?.email,
        messageSubject: subject,
        message,
        authoredAt: Number.isNaN(authoredAt) ? now : authoredAt,
        additions: detail?.stats?.additions ?? 0,
        deletions: detail?.stats?.deletions ?? 0,
        filesChanged: detail?.files?.length ?? 0,
        files: detail?.files?.map((f) => f.filename),
        category,
        explanation: narrateCommit({
          author,
          subject,
          category,
          filesChanged: detail?.files?.length ?? 0,
          additions: detail?.stats?.additions ?? 0,
          deletions: detail?.stats?.deletions ?? 0,
        }),
      };
    });

    const prInputs = prs.map((p: GitHubPr) => {
      const number = p.number;
      const mergedAt = p.merged_at ? Date.parse(p.merged_at) : undefined;
      const state: PrState = mergedAt
        ? "merged"
        : p.state === "open"
          ? "open"
          : "closed";
      return {
        number,
        title: p.title,
        state,
        author: p.user?.login ?? "Unknown",
        createdAt: Date.parse(p.created_at) || now,
        mergedAt,
        closedAt: p.closed_at ? Date.parse(p.closed_at) : undefined,
        additions: p.additions ?? 0,
        deletions: p.deletions ?? 0,
        changedFiles: p.changed_files ?? 0,
        explanation: narratePr({
          number,
          title: p.title,
          author: p.user?.login ?? "Unknown",
          state,
          changedFiles: p.changed_files ?? 0,
          additions: p.additions ?? 0,
          deletions: p.deletions ?? 0,
        }),
      };
    });

    const result = await ctx.runMutation(internal.sync.applySyncData, {
      owner,
      name,
      repoMeta,
      commits: commitInputs,
      prs: prInputs,
    });

    return {
      projectId: result.projectId,
      owner,
      name,
      commitsSynced: result.commitsSynced,
      prsSynced: result.prsSynced,
    };
  },
});

/* ------------------------------------------------------------------ */
/* Auto-sync all connected repositories                                */
/* ------------------------------------------------------------------ */

// Repositories synced within this window are skipped on auto-sync, so the
// dashboard refresh stays gentle on GitHub's rate limit.
const AUTO_SYNC_COOLDOWN_MS = 5 * 60 * 1000;

/**
 * Sync every connected (non-demo) repository for the signed-in user.
 * Runs when the dashboard loads so activity stays current without manual
 * "Sync now" clicks. Repos synced within the cooldown window are skipped;
 * failures are recorded per-repo and never abort the batch.
 */
export const syncAllRepos = action({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("You must be signed in.");
    const token = await getGitHubToken(ctx);
    if (token === null) {
      return { synced: 0, skipped: 0, failed: 0, repos: [] };
    }

    const projects = await ctx.runQuery(internal.projects.listForSync);
    const now = Date.now();

    const repos: Array<{
      owner: string;
      name: string;
      status: "synced" | "skipped" | "failed";
      error?: string;
    }> = [];

    // Sequential, not parallel — one repo at a time keeps the GitHub API
    // calls (and the per-commit diff-stat requests) within a steady cadence.
    for (const project of projects) {
      if (project.isDemo) continue;
      const owner = project.owner;
      const name = project.name;
      const lastSyncedAt = project.lastSyncedAt ?? 0;
      if (now - lastSyncedAt < AUTO_SYNC_COOLDOWN_MS) {
        repos.push({ owner, name, status: "skipped" });
        continue;
      }
      try {
        await ctx.runAction(api.sync.syncRepo, { owner, name });
        repos.push({ owner, name, status: "synced" });
      } catch (err) {
        repos.push({
          owner,
          name,
          status: "failed",
          error: err instanceof Error ? err.message : "Sync failed",
        });
      }
    }

    return {
      synced: repos.filter((r) => r.status === "synced").length,
      skipped: repos.filter((r) => r.status === "skipped").length,
      failed: repos.filter((r) => r.status === "failed").length,
      repos,
    };
  },
});

/** Last sync timestamp for a repo, read by the sync action. */
export const lastSyncedAtFor = internalQuery({
  args: { owner: v.string(), name: v.string() },
  handler: async (ctx, { owner, name }) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const project = await ctx.db
      .query("projects")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("owner"), owner))
      .filter((q) => q.eq(q.field("name"), name))
      .first();
    return project?.lastSyncedAt ?? null;
  },
});

/**
 * All database writes for a sync, applied atomically: upsert the project
 * row, insert new commits, upsert pull requests, rebuild weekly digests.
 * Internal — called by the syncRepo action.
 */
export const applySyncData = internalMutation({
  args: {
    owner: v.string(),
    name: v.string(),
    repoMeta: v.any(),
    commits: v.array(v.any()),
    prs: v.array(v.any()),
  },
  handler: async (
    ctx,
    { owner, name, repoMeta, commits, prs },
  ): Promise<{
    projectId: Id<"projects">;
    commitsSynced: number;
    prsSynced: number;
  }> => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("You must be signed in.");

    const now = Date.now();

    let project = await ctx.db
      .query("projects")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("owner"), owner))
      .filter((q) => q.eq(q.field("name"), name))
      .first();

    let projectId: Id<"projects">;
    if (project === null) {
      projectId = await ctx.db.insert("projects", {
        userId,
        owner,
        name,
        githubId: repoMeta?.id,
        description: repoMeta?.description ?? undefined,
        defaultBranch: repoMeta?.default_branch ?? "main",
        language: repoMeta?.language ?? undefined,
        url: repoMeta?.html_url ?? `https://github.com/${owner}/${name}`,
        isDemo: false,
        lastSyncedAt: now,
      });
      const created = await ctx.db.get(projectId);
      if (created === null) {
        throw new Error("Failed to create repository record.");
      }
      project = created;
    } else {
      projectId = project._id;
      await ctx.db.patch(projectId, {
        githubId: repoMeta?.id ?? project.githubId,
        description: repoMeta?.description ?? project.description,
        defaultBranch: repoMeta?.default_branch ?? project.defaultBranch,
        language: repoMeta?.language ?? project.language,
        url: repoMeta?.html_url ?? project.url,
        isDemo: false,
      });
    }

    const existingShas = new Set(
      (
        await ctx.db
          .query("commits")
          .withIndex("by_project_time", (q) => q.eq("projectId", projectId))
          .collect()
      ).map((c) => c.sha),
    );
    const existingPrs = new Map(
      (
        await ctx.db
          .query("pullRequests")
          .withIndex("by_project_time", (q) => q.eq("projectId", projectId))
          .collect()
      ).map((p) => [p.number, p]),
    );

    let commitsSynced = 0;
    for (const input of commits) {
      const sha = input.sha as string;
      if (existingShas.has(sha)) continue;
      existingShas.add(sha);
      commitsSynced++;
      await ctx.db.insert("commits", {
        userId,
        projectId,
        sha,
        authorName: input.authorName as string,
        authorEmail: input.authorEmail as string | undefined,
        messageSubject: input.messageSubject as string,
        message: input.message as string | undefined,
        authoredAt: input.authoredAt as number,
        additions: input.additions as number,
        deletions: input.deletions as number,
        filesChanged: input.filesChanged as number,
        files: input.files as string[] | undefined,
        category: input.category as CommitCategory | undefined,
        explanation: input.explanation as string,
      });
    }

    let prsSynced = 0;
    for (const input of prs) {
      const number = input.number as number;
      const row = {
        userId,
        projectId,
        number,
        title: input.title as string,
        state: input.state as PrState,
        author: input.author as string,
        createdAt: input.createdAt as number,
        mergedAt: input.mergedAt as number | undefined,
        closedAt: input.closedAt as number | undefined,
        additions: input.additions as number,
        deletions: input.deletions as number,
        changedFiles: input.changedFiles as number,
        explanation: input.explanation as string,
      };
      const existing = existingPrs.get(number);
      if (existing === undefined) {
        existingPrs.set(number, row as Doc<"pullRequests">);
        prsSynced++;
        await ctx.db.insert("pullRequests", row);
      } else {
        existingPrs.set(number, existing);
        prsSynced++;
        await ctx.db.patch(existing._id, row);
      }
    }

    await regenerateDigests(ctx, userId, projectId, now);
    await ctx.db.patch(projectId, { lastSyncedAt: now });

    return { projectId, commitsSynced, prsSynced };
  },
});

/* ------------------------------------------------------------------ */
/* Weekly digests (rebuilt from stored data, trailing 8 weeks)          */
/* ------------------------------------------------------------------ */

async function regenerateDigests(
  ctx: MutationCtx,
  userId: Id<"users">,
  projectId: Id<"projects">,
  now: number,
): Promise<void> {
  const thisWeek = startOfWeekUtc(now);
  for (let w = 0; w < 8; w++) {
    const ws = thisWeek - w * WEEK_MS;
    const we = ws + WEEK_MS;

    const weekCommits = await ctx.db
      .query("commits")
      .withIndex("by_project_time", (q) =>
        q.eq("projectId", projectId).gte("authoredAt", ws).lt("authoredAt", we),
      )
      .collect();

    const weekPrs = await ctx.db
      .query("pullRequests")
      .withIndex("by_project_time", (q) =>
        q.eq("projectId", projectId).gte("createdAt", ws).lt("createdAt", we),
      )
      .collect();

    // Remove any stale digest for this week, then rebuild.
    const existing = await ctx.db
      .query("weeklySummaries")
      .withIndex("by_project_week", (q) =>
        q.eq("projectId", projectId).eq("weekStart", ws),
      )
      .first();
    if (existing !== null) await ctx.db.delete(existing._id);

    const mergedPrs = weekPrs.filter((p) => p.state === "merged");
    const openPrs = weekPrs.filter((p) => p.state === "open");
    if (weekCommits.length === 0 && mergedPrs.length === 0) continue;

    const contributors = new Set(weekCommits.map((c) => c.authorName)).size;
    const activeDays = new Set(
      weekCommits.map((c) => new Date(c.authoredAt).toDateString()),
    ).size;
    const additions = weekCommits.reduce((n, c) => n + c.additions, 0);
    const deletions = weekCommits.reduce((n, c) => n + c.deletions, 0);

    const categoryCounts = new Map<CommitCategory, number>();
    for (const c of weekCommits) {
      const cat = (c.category ?? "other") as CommitCategory;
      categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
    }
    let dominant: CommitCategory | null = null;
    let max = 0;
    for (const [cat, n] of categoryCounts) {
      if (n > max) {
        max = n;
        dominant = cat;
      }
    }

    const { headline, content } = digestNarration({
      commits: weekCommits.length,
      prsMerged: mergedPrs.length,
      openPrs: openPrs.length,
      additions,
      deletions,
      activeDays,
      contributors,
      dominant,
    });

    await ctx.db.insert("weeklySummaries", {
      userId,
      projectId,
      weekStart: ws,
      headline,
      content,
      stats: {
        commits: weekCommits.length,
        prsMerged: mergedPrs.length,
        additions,
        deletions,
        activeDays,
        contributors,
      },
    });
  }
}

function digestNarration(opts: {
  commits: number;
  prsMerged: number;
  openPrs: number;
  additions: number;
  deletions: number;
  activeDays: number;
  contributors: number;
  dominant: CommitCategory | null;
}): { headline: string; content: string } {
  const plural = (n: number, word: string) =>
    `${n} ${word}${n === 1 ? "" : "s"}`;

  let headline: string;
  if (opts.commits === 0) {
    headline =
      opts.prsMerged > 0
        ? `${plural(opts.prsMerged, "pull request")} merged — no direct commits this week.`
        : "A quiet week — no commits or merges recorded.";
  } else {
    headline = `${plural(opts.commits, "commit")} from ${
      opts.contributors
    } contributor${opts.contributors === 1 ? "" : "s"} — ${themePhrase(
      opts.dominant,
    )}.`;
  }

  const net = opts.additions - opts.deletions;
  const linePart =
    opts.commits > 0
      ? `${net >= 0 ? "+" : "−"}${Math.abs(net).toLocaleString()} lines net across those commits`
      : `${net >= 0 ? "+" : "−"}${Math.abs(net).toLocaleString()} lines net`;
  const reviewPart =
    opts.openPrs > 0
      ? `${plural(opts.openPrs, "pull request")} still open for review.`
      : "No pull requests are waiting on review.";

  const content = `Work happened across ${opts.activeDays} active day${
    opts.activeDays === 1 ? "" : "s"
  }. ${linePart}. ${reviewPart}`;

  return { headline, content };
}

/* ------------------------------------------------------------------ */
/* Disconnect                                                          */
/* ------------------------------------------------------------------ */

/** Remove a repository and all of its synced data for the signed-in user. */
export const disconnectRepo = mutation({
  args: { projectId: v.id("projects") },
  handler: async (ctx, { projectId }) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("You must be signed in.");
    const project = await ctx.db.get(projectId);
    if (project === null || project.userId !== userId) {
      throw new Error("Repository not found.");
    }

    const commits = await ctx.db
      .query("commits")
      .withIndex("by_project_time", (q) => q.eq("projectId", projectId))
      .collect();
    for (const row of commits) await ctx.db.delete(row._id);

    const prs = await ctx.db
      .query("pullRequests")
      .withIndex("by_project_time", (q) => q.eq("projectId", projectId))
      .collect();
    for (const row of prs) await ctx.db.delete(row._id);

    const summaries = await ctx.db
      .query("weeklySummaries")
      .withIndex("by_project_week", (q) => q.eq("projectId", projectId))
      .collect();
    for (const row of summaries) await ctx.db.delete(row._id);

    await ctx.db.delete(projectId);
    return { removed: projectId };
  },
});
