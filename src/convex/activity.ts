import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";
import { v } from "convex/values";

/**
 * Most recent commits across the signed-in user's repositories, newest
 * first. Each commit carries a plain-English explanation (the narration
 * layer — LLMs explain, they never score).
 */
export const recentCommits = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 120 }) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return [];
    }
    return await ctx.db
      .query("commits")
      .withIndex("by_user_time", (q) => q.eq("userId", userId))
      .order("desc")
      .take(Math.min(limit, 500));
  },
});

/**
 * Most recent pull requests across the signed-in user's repositories,
 * newest first, each with a plain-English explanation.
 */
export const pullRequests = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 60 }) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return [];
    }
    return await ctx.db
      .query("pullRequests")
      .withIndex("by_user_time", (q) => q.eq("userId", userId))
      .order("desc")
      .take(Math.min(limit, 300));
  },
});

/**
 * Weekly plain-English digests across the signed-in user's repositories,
 * newest first. This is the core v1 output: "what happened this week."
 */
export const summaries = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 24 }) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return [];
    }
    return await ctx.db
      .query("weeklySummaries")
      .withIndex("by_user_week", (q) => q.eq("userId", userId))
      .order("desc")
      .take(Math.min(limit, 100));
  },
});
