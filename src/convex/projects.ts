import { getAuthUserId } from "@convex-dev/auth/server";
import { internalQuery, query } from "./_generated/server";

/**
 * List the signed-in user's connected repositories, each with lightweight
 * summary stats (commit count, merged PRs, last activity, latest weekly
 * digest headline) so list views don't need extra round trips.
 */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return [];
    }

    const projects = await ctx.db
      .query("projects")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const rows = await Promise.all(
      projects.map(async (project) => {
        const commits = await ctx.db
          .query("commits")
          .withIndex("by_project_time", (q) =>
            q.eq("projectId", project._id),
          )
          .order("desc")
          .take(1_000);

        const prs = await ctx.db
          .query("pullRequests")
          .withIndex("by_project_time", (q) =>
            q.eq("projectId", project._id),
          )
          .order("desc")
          .take(1_000);

        const latestSummary = await ctx.db
          .query("weeklySummaries")
          .withIndex("by_project_week", (q) =>
            q.eq("projectId", project._id),
          )
          .order("desc")
          .first();

        const mergedPrs = prs.filter((p) => p.state === "merged").length;

        return {
          ...project,
          commitCount: commits.length,
          prMergedCount: mergedPrs,
          additions: commits.reduce((n, c) => n + c.additions, 0),
          deletions: commits.reduce((n, c) => n + c.deletions, 0),
          lastActivityAt: commits.length > 0 ? commits[0].authoredAt : undefined,
          latestSummary: latestSummary
            ? { headline: latestSummary.headline, weekStart: latestSummary.weekStart }
            : null,
        };
      }),
    );

    return rows.sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0));
  },
});

/**
 * Lightweight project rows (no stats) for backend orchestration — e.g. the
 * auto-sync action loops over these to refresh every connected repository.
 */
export const listForSync = internalQuery({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    return ctx.db
      .query("projects")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
  },
});
