import { format, formatDistanceStrict, parseISO } from "date-fns";

const DAY = 86_400_000;

/** Local calendar date as YYYY-MM-DD (not UTC, so it is right just after midnight). */
export function localDate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): string {
  return localDate();
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  return format(parseISO(value), "d MMM yyyy");
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "-";
  return format(parseISO(value), "d MMM");
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  return format(parseISO(value), "d MMM yyyy, HH:mm");
}

export function formatTime(value: string | null | undefined): string {
  if (!value) return "-";
  return format(parseISO(value), "HH:mm");
}

export function daysFromToday(date: string): number {
  return Math.round((Date.parse(date) - Date.parse(today())) / DAY);
}

/** "today", "tomorrow", "in 5 days", "3 days overdue" */
export function dueLabel(date: string | null | undefined): string {
  if (!date) return "No date";
  const d = daysFromToday(date);
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  if (d > 1) return `Due in ${d} days`;
  return `${-d} ${d === -1 ? "day" : "days"} overdue`;
}

export function ago(value: string): string {
  if (Date.now() - Date.parse(value) < 60_000) return "just now";
  return `${formatDistanceStrict(parseISO(value), new Date())} ago`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}
