import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";

/**
 * Demo workspace data for Dev Transparency AI.
 *
 * v1 ships with a clearly-labeled sample workspace (two repositories with
 * eight weeks of realistic activity) so the product — explaining GitHub
 * activity in plain English — can be explored before real GitHub
 * credentials are connected. Everything here is deterministic: the same
 * workspace is produced on every seed, relative to the current week.
 */

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function startOfWeekUtc(ts: number): number {
  const d = new Date(ts);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day);
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime();
}

/** Deterministic 7-hex short SHA, derived from the commit subject. */
function shortSha(subject: string): string {
  let h = 5381;
  for (let i = 0; i < subject.length; i++) {
    h = (h * 33) ^ subject.charCodeAt(i);
  }
  return (h >>> 0).toString(16).padStart(7, "0");
}

type CommitSeed = {
  week: number; // 0 = current week
  day: number; // 0 = Monday
  hour: number;
  author: string;
  subject: string;
  category: "feature" | "fix" | "refactor" | "chore" | "docs" | "test" | "perf" | "build" | "other";
  files: string[];
  add: number;
  del: number;
  explanation: string;
};

type PrSeed = {
  week: number;
  day: number;
  hour: number;
  author: string;
  title: string;
  files: string[];
  add: number;
  del: number;
  explanation: string;
  state: "open" | "merged";
  number: number;
};

type SummarySeed = {
  week: number;
  headline: string;
  content: string;
};

const WEB: { name: string; description: string; language: string } = {
  name: "meridian-web",
  description: "Client portal for the Meridian analytics product — React 19, TypeScript, Tailwind.",
  language: "TypeScript",
};

const API: { name: string; description: string; language: string } = {
  name: "meridian-api",
  description: "Backend service for Meridian — Express, Postgres, Redis-backed caching.",
  language: "TypeScript",
};

const webCommits: CommitSeed[] = [
  // ---- Week 8 (8 weeks ago) — foundation ----
  { week: 8, day: 0, hour: 10, author: "Daniel Kowalski", subject: "Scaffold client portal with Vite and Tailwind", category: "feature", files: ["package.json", "vite.config.ts", "src/main.tsx"], add: 318, del: 0, explanation: "Sets up the client portal from scratch — build tooling, the app entry point, and Tailwind — so the team starts on a clean foundation." },
  { week: 8, day: 1, hour: 11, author: "Maya Chen", subject: "Add CI workflow for lint, typecheck and build", category: "build", files: [".github/workflows/ci.yml"], add: 46, del: 0, explanation: "Adds a CI pipeline that lints, type-checks, and builds every push before it can reach main." },
  { week: 8, day: 2, hour: 14, author: "Priya Nair", subject: "Design tokens and dark theme foundation", category: "feature", files: ["src/styles/tokens.css", "src/index.css"], add: 142, del: 0, explanation: "Introduces the design system's color and spacing tokens and applies the dark theme app-wide." },
  { week: 8, day: 3, hour: 9, author: "Daniel Kowalski", subject: "Configure ESLint and Prettier", category: "chore", files: ["eslint.config.js", ".prettierrc"], add: 88, del: 12, explanation: "Locks in linting and formatting rules so the whole team writes consistent code." },

  // ---- Week 7 — auth ----
  { week: 7, day: 0, hour: 10, author: "Priya Nair", subject: "Routing shell with protected app routes", category: "feature", files: ["src/router.tsx", "src/pages/dashboard.tsx"], add: 156, del: 0, explanation: "Adds the routing skeleton, including routes that require sign-in before they can be viewed." },
  { week: 7, day: 1, hour: 13, author: "Priya Nair", subject: "Auth screens for sign-in and sign-up", category: "feature", files: ["src/features/auth/SignIn.tsx", "src/features/auth/SignUp.tsx"], add: 264, del: 18, explanation: "Builds the sign-in and sign-up screens with validation and inline error handling." },
  { week: 7, day: 2, hour: 15, author: "Omar Haddad", subject: "Session store and typed API client", category: "feature", files: ["src/lib/api.ts", "src/stores/session.ts"], add: 210, del: 24, explanation: "Adds the typed API client every feature will use, plus persistent session state." },
  { week: 7, day: 4, hour: 11, author: "Omar Haddad", subject: "Unit tests for session and validation logic", category: "test", files: ["src/stores/__tests__/session.test.ts"], add: 96, del: 6, explanation: "Covers session and validation logic with unit tests so regressions are caught early." },

  // ---- Week 6 — dashboard shell ----
  { week: 6, day: 0, hour: 9, author: "Daniel Kowalski", subject: "Dashboard layout with sidebar navigation", category: "feature", files: ["src/layouts/DashboardLayout.tsx"], add: 174, del: 10, explanation: "Lays out the main dashboard: persistent sidebar, header, and content area." },
  { week: 6, day: 1, hour: 12, author: "Priya Nair", subject: "Overview page with KPI stat blocks", category: "feature", files: ["src/pages/overview/Overview.tsx", "src/pages/overview/StatBlock.tsx"], add: 198, del: 14, explanation: "Adds the overview page with the headline metrics clients see first." },
  { week: 6, day: 2, hour: 14, author: "Daniel Kowalski", subject: "Activity feed with explained commit and PR entries", category: "feature", files: ["src/pages/activity/Feed.tsx", "src/pages/activity/EventCard.tsx"], add: 232, del: 20, explanation: "Builds the activity feed — the centerpiece of the product — where every commit and pull request is rendered as a plain-English explained event." },
  { week: 6, day: 3, hour: 16, author: "Priya Nair", subject: "Weekly commit chart with Recharts", category: "feature", files: ["src/pages/overview/CommitChart.tsx"], add: 120, del: 8, explanation: "Plots weekly commit volume so progress is visible at a glance." },

  // ---- Week 5 — export begins ----
  { week: 5, day: 0, hour: 10, author: "Priya Nair", subject: "Transactions export: modal and data model", category: "feature", files: ["src/features/export/ExportModal.tsx", "src/features/export/types.ts"], add: 206, del: 16, explanation: "Starts the CSV export feature — the modal and the export data model." },
  { week: 5, day: 1, hour: 13, author: "Priya Nair", subject: "Wire export modal to API endpoint", category: "feature", files: ["src/features/export/api.ts"], add: 96, del: 4, explanation: "Connects the export modal to the backend endpoint that will generate the file." },
  { week: 5, day: 2, hour: 15, author: "Omar Haddad", subject: "Extract billing service from dashboard", category: "refactor", files: ["src/services/billing.ts"], add: 150, del: 64, explanation: "Moves billing logic out of the dashboard into its own service so it can be tested and reused." },
  { week: 5, day: 4, hour: 11, author: "Daniel Kowalski", subject: "Document dashboard state machine", category: "docs", files: ["docs/state.md"], add: 72, del: 0, explanation: "Adds a short explainer of how the dashboard's loading, empty, and error states behave." },

  // ---- Week 4 — export ships ----
  { week: 4, day: 0, hour: 9, author: "Priya Nair", subject: "Complete CSV export flow with download", category: "feature", files: ["src/features/export/ExportModal.tsx", "src/features/export/download.ts"], add: 240, del: 22, explanation: "Finishes CSV export — users can now generate and download a file of their transactions." },
  { week: 4, day: 1, hour: 14, author: "Priya Nair", subject: "Handle empty datasets in export output", category: "fix", files: ["src/features/export/transform.ts"], add: 34, del: 10, explanation: "Fixes export producing a malformed file when there is no data to export." },
  { week: 4, day: 2, hour: 12, author: "Maya Chen", subject: "Notifications preferences screen", category: "feature", files: ["src/features/settings/Notifications.tsx"], add: 188, del: 12, explanation: "Adds the settings screen where users choose which notifications they receive." },
  { week: 4, day: 4, hour: 10, author: "Priya Nair", subject: "Test coverage for export transform", category: "test", files: ["src/features/export/__tests__/transform.test.ts"], add: 84, del: 2, explanation: "Adds tests for the export transform, including the empty-dataset edge case." },

  // ---- Week 3 — maintenance ----
  { week: 3, day: 0, hour: 10, author: "Daniel Kowalski", subject: "Split activity feed into focused components", category: "refactor", files: ["src/pages/activity/Feed.tsx", "src/pages/activity/EventRow.tsx"], add: 132, del: 98, explanation: "Breaks the activity feed into smaller, focused components to make it easier to maintain." },
  { week: 3, day: 1, hour: 15, author: "Daniel Kowalski", subject: "Virtualize long activity lists", category: "perf", files: ["src/pages/activity/VirtualFeed.tsx"], add: 96, del: 40, explanation: "Makes the feed handle long histories smoothly by only mounting visible rows." },
  { week: 3, day: 2, hour: 11, author: "Maya Chen", subject: "Write team onboarding README for the web app", category: "docs", files: ["README.md"], add: 58, del: 0, explanation: "Writes the onboarding README so new developers can get the app running in minutes." },
  { week: 3, day: 3, hour: 16, author: "Omar Haddad", subject: "Bump dependency patch versions", category: "chore", files: ["package.json", "bun.lock"], add: 22, del: 22, explanation: "Applies routine dependency updates; no behavior changes." },

  // ---- Week 2 — bug week ----
  { week: 2, day: 0, hour: 9, author: "Daniel Kowalski", subject: "Fix activity feed crash on empty state", category: "fix", files: ["src/pages/activity/Feed.tsx"], add: 26, del: 14, explanation: "Fixes a crash where the feed failed to render when a project had no activity yet." },
  { week: 2, day: 1, hour: 13, author: "Priya Nair", subject: "Correct timezone handling in weekly chart", category: "fix", files: ["src/lib/dates.ts"], add: 40, del: 30, explanation: "Fixes the weekly chart grouping commits into the wrong weeks because of a timezone bug." },
  { week: 2, day: 2, hour: 15, author: "Maya Chen", subject: "Release checklist view for the portal", category: "feature", files: ["src/pages/releases/ReleaseChecklist.tsx"], add: 152, del: 10, explanation: "Adds a release checklist so the team can track what needs to happen before shipping." },
  { week: 2, day: 4, hour: 11, author: "Priya Nair", subject: "Regression tests for timezone logic", category: "test", files: ["src/lib/__tests__/dates.test.ts"], add: 66, del: 4, explanation: "Locks in the timezone fix with regression tests." },

  // ---- Week 1 (current week) — polish ----
  { week: 1, day: 0, hour: 10, author: "Priya Nair", subject: "Export UX polish with progress state", category: "feature", files: ["src/features/export/ExportModal.tsx"], add: 96, del: 18, explanation: "Adds a progress indicator to CSV export so long downloads don't look stuck." },
  { week: 1, day: 1, hour: 12, author: "Priya Nair", subject: "Guard against double-submit on export", category: "fix", files: ["src/features/export/api.ts"], add: 22, del: 6, explanation: "Prevents the export button from firing twice when users click quickly." },
  { week: 1, day: 2, hour: 15, author: "Maya Chen", subject: "Write release notes for next deploy", category: "chore", files: ["CHANGELOG.md"], add: 44, del: 0, explanation: "Writes release notes summarizing the last few weeks of shipped work." },
];

const apiCommits: CommitSeed[] = [
  // ---- Week 8 — boot ----
  { week: 8, day: 0, hour: 9, author: "Maya Chen", subject: "Initialize API service with Express and TypeScript", category: "feature", files: ["src/server.ts", "package.json"], add: 96, del: 0, explanation: "Boots the API service with a typed Express setup and a health endpoint." },
  { week: 8, day: 2, hour: 14, author: "Omar Haddad", subject: "Set up Docker build for the API", category: "build", files: ["Dockerfile", "docker-compose.yml"], add: 62, del: 0, explanation: "Adds a containerized build so the API runs identically in every environment." },

  // ---- Week 7 — ingestion ----
  { week: 7, day: 0, hour: 10, author: "Maya Chen", subject: "Postgres schema migrations for core entities", category: "feature", files: ["db/migrations/001_initial.sql"], add: 210, del: 0, explanation: "Adds the initial database schema: users, projects, repositories, and commits." },
  { week: 7, day: 2, hour: 13, author: "Maya Chen", subject: "Repository ingestion from the GitHub API", category: "feature", files: ["src/services/github.ts"], add: 198, del: 16, explanation: "Builds the service that pulls a repository's commit history from the GitHub API." },
  { week: 7, day: 4, hour: 15, author: "Omar Haddad", subject: "Webhook endpoint for push events", category: "feature", files: ["src/routes/webhooks.ts"], add: 130, del: 10, explanation: "Adds the webhook endpoint so new pushes are captured as they happen, not on a timer." },

  // ---- Week 6 — API surface ----
  { week: 6, day: 0, hour: 9, author: "Omar Haddad", subject: "User and project REST routes", category: "feature", files: ["src/routes/projects.ts", "src/routes/users.ts"], add: 164, del: 12, explanation: "Exposes the API routes the web app uses to manage projects and users." },
  { week: 6, day: 2, hour: 14, author: "Maya Chen", subject: "OAuth token storage with encryption", category: "feature", files: ["src/services/secrets.ts"], add: 108, del: 8, explanation: "Stores GitHub tokens safely, encrypting them before they touch the database." },
  { week: 6, day: 4, hour: 11, author: "Omar Haddad", subject: "Integration tests for project routes", category: "test", files: ["test/integration/projects.test.ts"], add: 142, del: 6, explanation: "Adds integration tests covering the project routes end to end." },

  // ---- Week 5 — export + caching ----
  { week: 5, day: 0, hour: 10, author: "Omar Haddad", subject: "CSV export endpoint with streaming", category: "feature", files: ["src/routes/export.ts"], add: 176, del: 14, explanation: "Adds the streaming CSV export endpoint the web app's export modal calls." },
  { week: 5, day: 2, hour: 15, author: "Maya Chen", subject: "Cache repository stats in Redis", category: "perf", files: ["src/services/cache.ts"], add: 88, del: 20, explanation: "Caches computed repository stats so repeated dashboard loads stay fast." },
  { week: 5, day: 4, hour: 13, author: "Omar Haddad", subject: "Validate pagination inputs on list endpoints", category: "fix", files: ["src/lib/validate.ts"], add: 42, del: 26, explanation: "Hardens list endpoints against malformed pagination parameters." },

  // ---- Week 4 — notifications + sync ----
  { week: 4, day: 0, hour: 9, author: "Maya Chen", subject: "Notification delivery worker", category: "feature", files: ["src/workers/notifications.ts"], add: 148, del: 10, explanation: "Adds the background worker that sends notification emails based on activity rules." },
  { week: 4, day: 2, hour: 14, author: "Omar Haddad", subject: "Rate-limit GitHub API calls per token", category: "fix", files: ["src/services/github.ts"], add: 58, del: 22, explanation: "Adds per-token rate limiting so bulk syncs don't trip GitHub's API limits." },
  { week: 4, day: 4, hour: 16, author: "Maya Chen", subject: "Extract sync orchestration service", category: "refactor", files: ["src/services/sync.ts"], add: 124, del: 78, explanation: "Pulls sync orchestration out of the webhook handler so manual and automatic syncs share one path." },

  // ---- Week 3 — docs + logging ----
  { week: 3, day: 0, hour: 11, author: "Omar Haddad", subject: "Publish API reference for clients", category: "docs", files: ["docs/api.md"], add: 96, del: 0, explanation: "Publishes the API reference so integrators can use the endpoints without reading source." },
  { week: 3, day: 2, hour: 15, author: "Maya Chen", subject: "Add structured JSON logging", category: "chore", files: ["src/lib/logger.ts"], add: 74, del: 30, explanation: "Switches logs to structured JSON so they are queryable in production." },

  // ---- Week 2 — reliability ----
  { week: 2, day: 0, hour: 9, author: "Maya Chen", subject: "Fix webhook replay on duplicated deliveries", category: "fix", files: ["src/routes/webhooks.ts"], add: 48, del: 28, explanation: "Makes the webhook handler idempotent so duplicate deliveries don't double-count commits." },
  { week: 2, day: 2, hour: 13, author: "Omar Haddad", subject: "Correct timezone math in weekly aggregation", category: "fix", files: ["src/services/aggregate.ts"], add: 36, del: 24, explanation: "Fixes weekly stats grouping commits into the wrong weeks across timezones." },

  // ---- Week 1 (current week) ----
  { week: 1, day: 0, hour: 10, author: "Maya Chen", subject: "Include repository name in webhook payloads", category: "feature", files: ["src/services/github.ts"], add: 20, del: 6, explanation: "Enriches webhook payloads with the repository name so the UI can group activity by repo." },
  { week: 1, day: 1, hour: 14, author: "Omar Haddad", subject: "Stable ordering for activity listing", category: "fix", files: ["src/routes/activity.ts"], add: 18, del: 10, explanation: "Fixes activity listings occasionally returning events out of order." },
];

const webPrs: PrSeed[] = [
  { week: 8, day: 4, hour: 15, author: "Daniel Kowalski", number: 1, title: "Client portal foundation", state: "merged", files: ["src/**", "package.json"], add: 420, del: 8, explanation: "The portal's first pull request — build tooling, CI, and the design system — reviewed and merged." },
  { week: 7, day: 4, hour: 16, author: "Priya Nair", number: 2, title: "Authentication screens and session store", state: "merged", files: ["src/features/auth/**"], add: 520, del: 30, explanation: "Brings sign-in and sign-up to life. Two reviewers, minor feedback, merged Friday." },
  { week: 4, day: 4, hour: 16, author: "Priya Nair", number: 5, title: "Complete CSV export flow", state: "merged", files: ["src/features/export/**"], add: 540, del: 60, explanation: "The end-to-end export experience lands: modal, download, and empty-state handling." },
  { week: 3, day: 4, hour: 15, author: "Daniel Kowalski", number: 6, title: "Performance pass on activity feed", state: "merged", files: ["src/pages/activity/**"], add: 300, del: 180, explanation: "Virtualizes long feeds and splits the feed into focused components. Feels noticeably faster." },
  { week: 1, day: 2, hour: 13, author: "Priya Nair", number: 8, title: "Export UX polish", state: "open", files: ["src/features/export/**"], add: 180, del: 40, explanation: "Open for review: progress states, double-submit guard, and clearer empty states on export." },
];

const apiPrs: PrSeed[] = [
  { week: 6, day: 4, hour: 14, author: "Maya Chen", number: 3, title: "Webhook ingestion for push events", state: "merged", files: ["src/routes/webhooks.ts", "src/services/github.ts"], add: 460, del: 40, explanation: "The API can now receive GitHub push events in real time. Merged after the integration tests passed." },
  { week: 5, day: 4, hour: 15, author: "Omar Haddad", number: 4, title: "Streaming CSV export endpoint", state: "merged", files: ["src/routes/export.ts"], add: 380, del: 18, explanation: "Backend support for the export feature — streams rows so large exports stay memory-friendly." },
  { week: 2, day: 4, hour: 14, author: "Maya Chen", number: 7, title: "Idempotent webhook handling", state: "merged", files: ["src/routes/webhooks.ts"], add: 120, del: 60, explanation: "Makes webhook processing safe against GitHub's redelivery behavior. Reliability fix, merged same day." },
];

const webSummaries: SummarySeed[] = [
  { week: 8, headline: "Foundation work — the portal now has a home.", content: "The team stood up the client portal this week: build tooling, CI, and the design system are all in place. Nothing is user-facing yet, but the foundation is stable and the repository is set up for fast iteration." },
  { week: 7, headline: "Sign-in is live — the portal can authenticate users.", content: "Auth took center stage. Sign-in and sign-up screens, session persistence, and the typed API client are done and covered by unit tests. The app is now structurally ready for the product surface." },
  { week: 6, headline: "The dashboard takes shape: overview, sidebar, and activity feed.", content: "This week produced the main product surface — the dashboard shell, the overview page with headline metrics, and the activity feed that explains every commit and pull request. The weekly chart also landed, so progress is visible at a glance." },
  { week: 5, headline: "CSV export work begins; billing logic gets its own service.", content: "The team started the transactions export feature (modal and data model), extracted billing into its own service, and documented the dashboard's state machine. Steady progress with no surprises." },
  { week: 4, headline: "CSV export ships end to end, plus notification preferences.", content: "Users can now generate and download a CSV of their transactions — the feature is complete, including a fix for empty datasets. A notification preferences screen and export tests rounded out the week." },
  { week: 3, headline: "A quieter week: performance and maintenance.", content: "Activity slowed as expected. The feed was virtualized for long histories, dependencies were bumped, and an onboarding README was written. No feature work, but the app got faster and easier to maintain." },
  { week: 2, headline: "Bug week — two real issues fixed and locked in with tests.", content: "The team fixed a crash in the activity feed's empty state and a timezone bug that mis-grouped the weekly chart, then added regression tests for both. A release checklist view was added ahead of shipping." },
  { week: 1, headline: "Export UX polish and release prep.", content: "This week is focused on finishing touches: export now shows progress, double-submits are guarded, and release notes are being written for the upcoming deploy. The milestone is expected to wrap cleanly." },
];

const apiSummaries: SummarySeed[] = [
  { week: 8, headline: "The API boots — typed Express service with a containerized build.", content: "The backend service was initialized this week with a typed Express setup, a health endpoint, and a Docker build so it runs identically everywhere. Early, but solid groundwork." },
  { week: 7, headline: "Database schema and GitHub ingestion arrive.", content: "The core schema — users, projects, repositories, and commits — landed alongside the service that pulls commit history from the GitHub API, plus a webhook endpoint for push events. Ingestion is now live." },
  { week: 6, headline: "REST routes, encrypted token storage, and integration tests.", content: "Project and user routes went live, GitHub tokens are now encrypted before storage, and the first integration tests are in place. The API is becoming trustworthy enough to depend on." },
  { week: 5, headline: "Streaming CSV export and caching.", content: "The streaming export endpoint the web app needs is done, repository stats are cached for fast dashboards, and list endpoints were hardened against malformed pagination input." },
  { week: 4, headline: "Notifications worker and API rate-limit protection.", content: "A background worker now sends notification emails, and GitHub API calls are rate-limited per token so bulk syncs stay within limits. Sync logic was extracted into a single orchestration service." },
  { week: 3, headline: "Documentation and observability.", content: "A client-facing API reference was published and logging moved to structured JSON. A maintenance-focused week with no user-facing changes." },
  { week: 2, headline: "Webhook reliability fixes.", content: "The webhook handler is now idempotent — duplicate deliveries no longer double-count commits — and weekly aggregation was corrected for timezones. Reliability work that prevents confusing output downstream." },
  { week: 1, headline: "Payload enrichment and ordering fixes.", content: "Webhook payloads now carry the repository name so the UI can group activity, and activity listings are consistently ordered. Small, targeted changes." },
];

function weekStart(now: number, weeksBack: number): number {
  // week: 1 is the current week (Monday 00:00 UTC), week: 8 is 7 weeks ago
  // — exactly eight consecutive weeks of activity ending today.
  return startOfWeekUtc(now) - (weeksBack - 1) * WEEK_MS;
}

function eventTime(weekStartMs: number, day: number, hour: number, minute: number): number {
  return weekStartMs + day * DAY_MS + hour * 3600_000 + minute * 60_000;
}

function buildCommitRows(
  projectId: Id<"projects">,
  userId: Id<"users">,
  seeds: CommitSeed[],
  now: number,
) {
  return seeds.map((c) => {
    const ws = weekStart(now, c.week);
    const authoredAt = eventTime(ws, c.day, c.hour, (c.week * 13 + c.day * 7) % 60);
    return {
      userId,
      projectId,
      sha: shortSha(`${projectId}-${c.subject}`),
      authorName: c.author,
      messageSubject: c.subject,
      authoredAt,
      additions: c.add,
      deletions: c.del,
      filesChanged: c.files.length,
      files: c.files,
      category: c.category,
      explanation: c.explanation,
    };
  });
}

function buildPrRows(
  projectId: Id<"projects">,
  userId: Id<"users">,
  seeds: PrSeed[],
  now: number,
) {
  return seeds.map((p) => {
    const ws = weekStart(now, p.week);
    const createdAt = eventTime(ws, p.day, p.hour, (p.number * 17) % 60);
    return {
      userId,
      projectId,
      number: p.number,
      title: p.title,
      state: p.state,
      author: p.author,
      createdAt,
      mergedAt: p.state === "merged" ? createdAt + 3 * 3600_000 : undefined,
      additions: p.add,
      deletions: p.del,
      changedFiles: p.files.length,
      explanation: p.explanation,
    };
  });
}

function buildSummaryRows(
  projectId: Id<"projects">,
  userId: Id<"users">,
  seeds: SummarySeed[],
  commitRows: ReturnType<typeof buildCommitRows>,
  prRows: ReturnType<typeof buildPrRows>,
  now: number,
) {
  return seeds.map((s) => {
    const ws = weekStart(now, s.week);
    const weekCommits = commitRows.filter(
      (c) => c.authoredAt >= ws && c.authoredAt < ws + WEEK_MS,
    );
    const weekPrs = prRows.filter(
      (p) => p.mergedAt !== undefined && p.mergedAt >= ws && p.mergedAt < ws + WEEK_MS,
    );
    const days = new Set(weekCommits.map((c) => new Date(c.authoredAt).getUTCDay()));
    const contributors = new Set(weekCommits.map((c) => c.authorName)).size;
    return {
      userId,
      projectId,
      weekStart: ws,
      headline: s.headline,
      content: s.content,
      stats: {
        commits: weekCommits.length,
        prsMerged: weekPrs.length,
        additions: weekCommits.reduce((n, c) => n + c.additions, 0),
        deletions: weekCommits.reduce((n, c) => n + c.deletions, 0),
        activeDays: days.size,
        contributors,
      },
    };
  });
}

async function seedWorkspace(ctx: MutationCtx, userId: Id<"users">) {
  const now = Date.now();

  const webProjectId = await ctx.db.insert("projects", {
    userId,
    owner: "meridian",
    name: WEB.name,
    description: WEB.description,
    defaultBranch: "main",
    language: WEB.language,
    url: "https://github.com/meridian/meridian-web",
    isDemo: true,
    lastSyncedAt: now,
  });

  const apiProjectId = await ctx.db.insert("projects", {
    userId,
    owner: "meridian",
    name: API.name,
    description: API.description,
    defaultBranch: "main",
    language: API.language,
    url: "https://github.com/meridian/meridian-api",
    isDemo: true,
    lastSyncedAt: now,
  });

  const webCommitsRows = buildCommitRows(webProjectId, userId, webCommits, now);
  const apiCommitsRows = buildCommitRows(apiProjectId, userId, apiCommits, now);
  const webPrRows = buildPrRows(webProjectId, userId, webPrs, now);
  const apiPrRows = buildPrRows(apiProjectId, userId, apiPrs, now);

  for (const row of webCommitsRows) await ctx.db.insert("commits", row);
  for (const row of apiCommitsRows) await ctx.db.insert("commits", row);
  for (const row of webPrRows) await ctx.db.insert("pullRequests", row);
  for (const row of apiPrRows) await ctx.db.insert("pullRequests", row);

  const webSummaryRows = buildSummaryRows(
    webProjectId, userId, webSummaries, webCommitsRows, webPrRows, now,
  );
  const apiSummaryRows = buildSummaryRows(
    apiProjectId, userId, apiSummaries, apiCommitsRows, apiPrRows, now,
  );
  for (const row of webSummaryRows) await ctx.db.insert("weeklySummaries", row);
  for (const row of apiSummaryRows) await ctx.db.insert("weeklySummaries", row);

  return { seeded: true, projects: [webProjectId, apiProjectId] };
}

/**
 * Seed (once) the demo workspace for the signed-in user: two repositories
 * with eight weeks of activity and plain-English weekly summaries.
 */
export const ensureDemoData = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return { seeded: false, reason: "unauthenticated" };
    }
    const existing = await ctx.db
      .query("projects")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (existing !== null) {
      return { seeded: false, reason: "already_seeded" };
    }
    return await seedWorkspace(ctx, userId);
  },
});

/** Remove all demo workspace data for the signed-in user. */
export const removeDemoData = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return { removed: false };
    }
    const projects = await ctx.db
      .query("projects")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    for (const project of projects) {
      const commits = await ctx.db
        .query("commits")
        .withIndex("by_project_time", (q) => q.eq("projectId", project._id))
        .collect();
      for (const row of commits) await ctx.db.delete(row._id);
      const prs = await ctx.db
        .query("pullRequests")
        .withIndex("by_project_time", (q) => q.eq("projectId", project._id))
        .collect();
      for (const row of prs) await ctx.db.delete(row._id);
      const summaries = await ctx.db
        .query("weeklySummaries")
        .withIndex("by_project_week", (q) => q.eq("projectId", project._id))
        .collect();
      for (const row of summaries) await ctx.db.delete(row._id);
      await ctx.db.delete(project._id);
    }
    return { removed: true };
  },
});
