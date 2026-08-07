import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { Infer, v } from "convex/values";

// default user roles. can add / remove based on the project as needed
export const ROLES = {
  ADMIN: "admin",
  USER: "user",
  MEMBER: "member",
} as const;

export const roleValidator = v.union(
  v.literal(ROLES.ADMIN),
  v.literal(ROLES.USER),
  v.literal(ROLES.MEMBER),
);
export type Role = Infer<typeof roleValidator>;

export const prStateValidator = v.union(
  v.literal("open"),
  v.literal("merged"),
  v.literal("closed"),
);

export const commitCategoryValidator = v.union(
  v.literal("feature"),
  v.literal("fix"),
  v.literal("refactor"),
  v.literal("chore"),
  v.literal("docs"),
  v.literal("test"),
  v.literal("perf"),
  v.literal("build"),
  v.literal("other"),
);

const schema = defineSchema(
  {
    // default auth tables using convex auth.
    ...authTables, // do not remove or modify

    // the users table is the default users table that is brought in by the authTables
    users: defineTable({
      name: v.optional(v.string()), // name of the user. do not remove
      image: v.optional(v.string()), // image of the user. do not remove
      email: v.optional(v.string()), // email of the user. do not remove
      emailVerificationTime: v.optional(v.number()), // email verification time. do not remove
      isAnonymous: v.optional(v.boolean()), // is the user anonymous. do not remove

      role: v.optional(roleValidator), // role of the user. do not remove
    }).index("email", ["email"]), // index for the email. do not remove or modify

    // ------------------------------------------------------------------
    // Dev Transparency AI — core entities (v1: explain GitHub activity)
    // ------------------------------------------------------------------

    // A GitHub repository the user has connected (or a demo workspace repo).
    projects: defineTable({
      userId: v.id("users"),
      owner: v.string(), // e.g. "meridian"
      name: v.string(), // e.g. "meridian-web"
      githubId: v.optional(v.number()), // GitHub repo id, for live sync
      description: v.optional(v.string()),
      defaultBranch: v.optional(v.string()),
      language: v.optional(v.string()),
      url: v.optional(v.string()),
      isDemo: v.optional(v.boolean()), // seeded sample workspace
      lastSyncedAt: v.optional(v.number()),
    }).index("by_user", ["userId"]),

    // Every commit observed for a project, with a plain-English explanation
    // (the narration step — LLMs explain, they never score).
    commits: defineTable({
      userId: v.id("users"),
      projectId: v.id("projects"),
      sha: v.string(),
      authorName: v.string(),
      authorEmail: v.optional(v.string()),
      messageSubject: v.string(), // subject line of the commit message
      message: v.optional(v.string()), // full commit message
      authoredAt: v.number(),
      additions: v.number(),
      deletions: v.number(),
      filesChanged: v.number(),
      files: v.optional(v.array(v.string())),
      category: v.optional(commitCategoryValidator),
      explanation: v.string(), // plain-English narration of this commit
    })
      .index("by_project_time", ["projectId", "authoredAt"])
      .index("by_user_time", ["userId", "authoredAt"]),

    // Pull requests observed for a project, with a plain-English explanation.
    pullRequests: defineTable({
      userId: v.id("users"),
      projectId: v.id("projects"),
      number: v.number(),
      title: v.string(),
      state: prStateValidator,
      author: v.string(),
      createdAt: v.number(),
      mergedAt: v.optional(v.number()),
      closedAt: v.optional(v.number()),
      additions: v.number(),
      deletions: v.number(),
      changedFiles: v.number(),
      explanation: v.string(), // plain-English narration of this PR
    })
      .index("by_project_time", ["projectId", "createdAt"])
      .index("by_user_time", ["userId", "createdAt"]),

    // Weekly plain-English digests per project. The v1 "explain" output.
    weeklySummaries: defineTable({
      userId: v.id("users"),
      projectId: v.id("projects"),
      weekStart: v.number(), // Monday 00:00 UTC of the covered week
      headline: v.string(),
      content: v.string(), // narrative in plain English
      stats: v.object({
        commits: v.number(),
        prsMerged: v.number(),
        additions: v.number(),
        deletions: v.number(),
        activeDays: v.number(),
        contributors: v.number(),
      }),
    })
      .index("by_project_week", ["projectId", "weekStart"])
      .index("by_user_week", ["userId", "weekStart"]),

    // tableName: defineTable({
    //   ...
    //   // table fields
    // }).index("by_field", ["field"])
  },
  {
    schemaValidation: false,
  },
);

export default schema;
