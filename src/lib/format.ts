import { format, formatDistanceToNowStrict, isToday, isYesterday } from "date-fns";

const DAY_MS = 24 * 60 * 60 * 1000;

/** "2 hours ago", "3 days ago" */
export function timeAgo(ts: number): string {
  return formatDistanceToNowStrict(new Date(ts), { addSuffix: true });
}

/** "Today", "Yesterday", or "Monday, Aug 4" for feed grouping. */
export function dayLabel(ts: number): string {
  const d = new Date(ts);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "EEEE, MMM d");
}

/** "Aug 4" */
export function shortDate(ts: number): string {
  return format(new Date(ts), "MMM d");
}

/** "Aug 4 – Aug 10" for a week starting at `weekStart` (Monday 00:00). */
export function weekRange(weekStart: number): string {
  return `${format(new Date(weekStart), "MMM d")} – ${format(
    new Date(weekStart + 6 * DAY_MS),
    "MMM d",
  )}`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

/** "+1,284 −342" */
export function diffLabel(additions: number, deletions: number): string {
  return `+${formatNumber(additions)} −${formatNumber(deletions)}`;
}

/** "42 commits" with singular/plural handling. */
export function pluralize(count: number, word: string): string {
  return `${formatNumber(count)} ${word}${count === 1 ? "" : "s"}`;
}
