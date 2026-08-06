import type { Doc } from "@/convex/_generated/dataModel";
import { pluralize, shortDate } from "@/lib/format";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS = 8;

/** Monday 00:00 UTC of the week containing `ts` — matches the seed data. */
export function startOfWeekUtc(ts: number): number {
  const d = new Date(ts);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime();
}

export type DelayRisk = "on_pace" | "watching" | "at_risk";
export type FlagSeverity = "info" | "warning" | "alert";

export interface InsightFlag {
  severity: FlagSeverity;
  title: string;
  detail: string;
}

export interface ProjectInsights {
  healthScore: number;
  healthLabel: "Healthy" | "Steady" | "At risk";
  delayRisk: DelayRisk;
  delayLabel: "On pace" | "Watching" | "At risk";
  delayDetail: string;
  /** Commits per week, oldest → newest (8 weeks ending this week). */
  weekCounts: number[];
  weekStarts: number[];
  flags: InsightFlag[];
  /** One plain-English verdict for the whole repository. */
  verdict: string;
}

/**
 * Compute deterministic, explainable signals for a repository from its raw
 * activity — a web-app stand-in for the Health / Forecast / Anomaly agents.
 * Everything here is a transparent arithmetic rule; nothing is opaque, and
 * the plain-English output is generated after the numbers, never instead of
 * them.
 */
export function computeProjectInsights({
  commits,
  prs,
  now = Date.now(),
}: {
  commits: Doc<"commits">[];
  prs: Doc<"pullRequests">[];
  now?: number;
}): ProjectInsights {
  const thisWeek = startOfWeekUtc(now);
  const weekStarts = Array.from(
    { length: WEEKS },
    (_, i) => thisWeek - (WEEKS - 1 - i) * WEEK_MS,
  );

  const weekCounts = weekStarts.map(
    (ws) =>
      commits.filter((c) => c.authoredAt >= ws && c.authoredAt < ws + WEEK_MS)
        .length,
  );
  const weekMerged = weekStarts.map(
    (ws) =>
      prs.filter(
        (p) => p.mergedAt !== undefined && p.mergedAt >= ws && p.mergedAt < ws + WEEK_MS,
      ).length,
  );

  // --- momentum: recent two weeks vs. the six-week baseline before them ---
  const activeWeeks = weekCounts.filter((n) => n > 0).length;
  const last2 = weekCounts[WEEKS - 2] + weekCounts[WEEKS - 1];
  const baselineAvg =
    weekCounts.slice(0, WEEKS - 2).reduce((a, b) => a + b, 0) / (WEEKS - 2);
  const velocityRatio = baselineAvg > 0 ? last2 / (baselineAvg * 2) : 1;
  const mergedLast4 = weekMerged.slice(WEEKS - 4).reduce((a, b) => a + b, 0);

  const lastCommitAt = commits.reduce((max, c) => Math.max(max, c.authoredAt), 0);
  const daysSinceLast = lastCommitAt > 0 ? (now - lastCommitAt) / DAY_MS : Infinity;

  // --- health score: consistency + momentum + throughput + recency (0–100) ---
  const consistency = (activeWeeks / WEEKS) * 40;
  const momentum = Math.min(1, velocityRatio) * 30;
  const throughput = Math.min(1, mergedLast4 / 2) * 20;
  const recency = daysSinceLast <= 7 ? 10 : daysSinceLast <= 14 ? 5 : 0;
  const healthScore = Math.round(
    Math.min(100, consistency + momentum + throughput + recency),
  );

  const healthLabel: ProjectInsights["healthLabel"] =
    healthScore >= 75 ? "Healthy" : healthScore >= 55 ? "Steady" : "At risk";

  // --- delay risk from the velocity trend ---
  let delayRisk: DelayRisk = "on_pace";
  if (velocityRatio < 0.5) delayRisk = "at_risk";
  else if (velocityRatio < 0.8) delayRisk = "watching";
  const delayLabel: ProjectInsights["delayLabel"] =
    delayRisk === "on_pace" ? "On pace" : delayRisk === "watching" ? "Watching" : "At risk";

  const delayDetail = (() => {
    const recent = `The last two weeks saw ${pluralize(last2, "commit")}`;
    if (delayRisk === "on_pace") {
      return `${recent}, matching the baseline of ${baselineAvg.toFixed(1)} per week — delivery is tracking its expected pace.`;
    }
    if (delayRisk === "watching") {
      return `${recent}, roughly ${Math.round((1 - velocityRatio) * 100)}% below the baseline of ${baselineAvg.toFixed(1)} per week. Not alarming on its own, but worth watching if the trend continues.`;
    }
    return `${recent} against a baseline of ${baselineAvg.toFixed(1)} per week — output has dropped sharply and schedule risk is elevated.`;
  })();

  // --- anomaly flags ---
  const flags: InsightFlag[] = [];
  const openPrs = prs.filter((p) => p.state === "open");
  const hasMerged = prs.some((p) => p.state === "merged");

  // A pull request sitting in review is visible, un-landed work.
  if (openPrs.length > 0) {
    const oldest = [...openPrs].sort((a, b) => a.createdAt - b.createdAt)[0];
    const daysOpen = Math.max(1, Math.round((now - oldest.createdAt) / DAY_MS));
    flags.push({
      severity: openPrs.length > 1 ? "warning" : "info",
      title:
        openPrs.length === 1
          ? "A pull request is awaiting review"
          : `${openPrs.length} pull requests are awaiting review`,
      detail: `#${oldest.number} “${oldest.title}” has been open for ${daysOpen} day${daysOpen === 1 ? "" : "s"} — work that has not landed yet.`,
    });
  }

  // Merge pace is the real throughput signal; commits without merges don't ship.
  if (weekMerged[WEEKS - 1] === 0 && hasMerged) {
    flags.push({
      severity: openPrs.length > 0 ? "info" : "warning",
      title: "No pull requests merged this week",
      detail:
        openPrs.length > 0
          ? "Nothing has merged this week while a pull request sits in review."
          : "The team committed code but nothing was merged — review may be the bottleneck.",
    });
  }

  // A full week with no commits breaks the pattern (skip the current week).
  for (let i = 0; i < WEEKS - 1; i++) {
    if (weekCounts[i] === 0) {
      flags.push({
        severity: "warning",
        title: "A week with no commits",
        detail: `The week of ${shortDate(weekStarts[i])} saw zero commits — a full week without activity.`,
      });
      break;
    }
  }

  // An unusual spike in commit volume.
  const avgWeek = weekCounts.reduce((a, b) => a + b, 0) / WEEKS;
  for (let i = 0; i < WEEKS; i++) {
    if (avgWeek > 0 && weekCounts[i] >= 6 && weekCounts[i] >= avgWeek * 1.6) {
      flags.push({
        severity: "info",
        title: "A spike in commit volume",
        detail: `${pluralize(weekCounts[i], "commit")} in the week of ${shortDate(weekStarts[i])} — roughly ${Math.round(weekCounts[i] / avgWeek)}× the usual pace.`,
      });
      break;
    }
  }

  // The single largest change in the last four weeks.
  const monthCutoff = thisWeek - 4 * WEEK_MS;
  const bigChanges = [
    ...commits
      .filter((c) => c.authoredAt >= monthCutoff && c.additions + c.deletions >= 250)
      .map((c) => ({
        at: c.authoredAt,
        add: c.additions,
        del: c.deletions,
        label: `commit “${c.messageSubject}”`,
      })),
    ...prs
      .filter((p) => p.createdAt >= monthCutoff && p.additions + p.deletions >= 350)
      .map((p) => ({
        at: p.createdAt,
        add: p.additions,
        del: p.deletions,
        label: `pull request #${p.number} “${p.title}”`,
      })),
  ].sort((a, b) => b.at - a.at)[0];
  if (bigChanges) {
    flags.push({
      severity: "info",
      title: "A large change landed this month",
      detail: `The ${bigChanges.label} added ${bigChanges.add} lines and removed ${bigChanges.del} — the biggest single change in the last four weeks.`,
    });
  }

  const verdict = (() => {
    const base = `${healthLabel.toLowerCase()} and ${
      delayRisk === "on_pace"
        ? "on pace"
        : delayRisk === "watching"
          ? "under watch"
          : "at risk"
    }`;
    if (flags.length === 0) {
      return `The repository is ${base} — activity matches its usual pattern and nothing needs attention.`;
    }
    return `The repository is ${base}; ${flags[0].title.toLowerCase()}.`;
  })();

  return {
    healthScore,
    healthLabel,
    delayRisk,
    delayLabel,
    delayDetail,
    weekCounts,
    weekStarts,
    flags,
    verdict,
  };
}
