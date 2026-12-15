// Rekenregels voor taken en planning. Puur: getest in planning.test.ts en ook in de browser gebruikt.
// Datums zijn altijd "YYYY-MM-DD" (lokale kalenderdag), nooit tijdstippen.
import type { Tone } from "@/components/ui/status";

export type Priority = "laag" | "normaal" | "hoog";
export type TaskStatus = "open" | "klaar";
export type RunStatus = "open" | "wacht_op_klant" | "afgerond" | "gestopt";
export type Trigger = "handmatig" | "offerte" | "deal";

export type Task = {
  id: string;
  title: string;
  notes: string | null;
  company_id: string | null;
  company_name: string | null;
  deal_id: string | null;
  run_id: string | null;
  run_name: string | null;
  run_status: RunStatus | null;
  step_position: number | null;
  assignee_id: string | null;
  assignee_initials: string | null;
  planned_on: string | null;
  deadline: string | null;
  priority: Priority;
  status: TaskStatus;
  estimate_minutes: number | null;
  done_at: string | null;
  done_on: string | null;
  done_by: string | null;
  minutes_spent: number;
};

export type Run = {
  id: string;
  template_id: string;
  name: string;
  company_id: string;
  company_name: string;
  deal_id: string | null;
  status: RunStatus;
  started_at: string;
  deadline: string;
  hard_deadline: string | null;
  open_tasks: number;
  total_tasks: number;
};

export type PlanUser = { id: string; name: string; initials: string; email: string; hours: number[] };
export type DayOff = { id: string; user_id: string; date: string; note: string | null };

export type Step = {
  id?: string;
  position: number;
  title: string;
  days_after_start: number;
  estimate_minutes: number | null;
  assign_to: string;
};

export type Template = {
  id: string;
  name: string;
  trigger: Trigger;
  internal_days: number;
  step_deadlines: boolean;
  active: boolean;
  steps: Step[];
};

export const RUN_STATUS: Record<RunStatus, { label: string; tone: Tone }> = {
  open: { label: "Loopt", tone: "neutral" },
  wacht_op_klant: { label: "Wacht op klant", tone: "warn" },
  afgerond: { label: "Afgerond", tone: "good" },
  gestopt: { label: "Gestopt", tone: "neutral" },
};

export const TRIGGERS: Record<Trigger, string> = {
  handmatig: "Alleen met de hand",
  offerte: "Voorstellen bij Offerte",
  deal: "Voorstellen bij Deal",
};

// ---------------------------------------------------------------- datums

const pad = (n: number) => String(n).padStart(2, "0");

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(iso: string, n: number): string {
  const d = parseDay(iso);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000);
}

/** Maandag van de week van iso. */
export function weekStart(iso: string): string {
  const dow = (parseDay(iso).getDay() + 6) % 7; // ma = 0
  return addDays(iso, -dow);
}

/** Vijf werkdagen (ma t/m vr) vanaf maandag. */
export function workWeek(monday: string): string[] {
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
}

/** ISO-weeknummer. */
export function weekNumber(iso: string): number {
  const d = parseDay(iso);
  const thursday = new Date(d);
  thursday.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const firstThursday = new Date(thursday.getFullYear(), 0, 4, 12);
  return 1 + Math.round(((thursday.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
}

/** 0 = ma ... 4 = vr, -1 in het weekend. */
export function weekdayIndex(iso: string): number {
  const dow = (parseDay(iso).getDay() + 6) % 7;
  return dow < 5 ? dow : -1;
}

const DAY_NAMES = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"];
export const dayName = (iso: string) => DAY_NAMES[(parseDay(iso).getDay() + 6) % 7];

export function shortDate(iso: string): string {
  return parseDay(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
}

// ---------------------------------------------------------------- tijd

export function formatMinutes(min: number | null | undefined): string {
  const m = Math.max(0, Math.round(min ?? 0));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} u ${r} min` : `${h} u`;
}

/** "1,5" of "90" of "1u30" naar minuten. Leeg of onleesbaar: null. */
export function parseMinutes(input: string): number | null {
  const s = input.trim().toLowerCase().replace(",", ".");
  if (!s) return null;
  const hm = s.match(/^(\d+(?:\.\d+)?)\s*u(?:ur)?\s*(\d+)?\s*(?:m|min)?$/);
  if (hm) return Math.round(Number(hm[1]) * 60 + Number(hm[2] ?? 0));
  const m = s.match(/^(\d+)\s*(?:m|min)$/);
  if (m) return Number(m[1]);
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  // Kleine getallen met decimaal zijn uren ("1.5"), hele getallen minuten ("90").
  return s.includes(".") ? Math.round(n * 60) : Math.round(n);
}

// ---------------------------------------------------------------- planning

/** De dag waarop een taak meetelt: geplande dag, anders de deadline. */
export const taskDay = (t: Pick<Task, "planned_on" | "deadline">) => t.planned_on ?? t.deadline;

/** Capaciteit in minuten van een gebruiker op een dag (0 in het weekend en op vrije dagen). */
export function capacity(user: Pick<PlanUser, "id" | "hours">, day: string, daysOff: Pick<DayOff, "user_id" | "date">[]): number {
  const i = weekdayIndex(day);
  if (i < 0) return 0;
  if (daysOff.some((d) => d.user_id === user.id && d.date === day)) return 0;
  return Math.round((user.hours[i] ?? 0) * 60);
}

/**
 * Belasting in minuten op een dag: open taken van de gebruiker die die dag meetellen, plus wat die dag
 * al is afgevinkt (zodat "af" en "gepland" samen het dagbeeld geven). Te late open taken tellen op vandaag.
 */
export function dayLoad(tasks: Task[], userId: string, day: string, today: string) {
  let done = 0;
  let planned = 0;
  for (const t of tasks) {
    if (t.assignee_id !== userId) continue;
    const est = t.estimate_minutes ?? 0;
    if (t.status === "klaar") {
      if (t.done_on === day) done += t.minutes_spent || est;
      continue;
    }
    const d = taskDay(t);
    const counts = d === day || (day === today && d != null && d < today);
    if (counts) planned += est;
  }
  return { done, planned };
}

/** Taken voor "Vandaag": open taken op of voor vandaag, of zonder datum maar opgepakt; plus vandaag afgevinkt. */
export function todayTasks(tasks: Task[], userId: string, today: string): Task[] {
  return sortTasks(
    tasks.filter((t) => {
      if (t.assignee_id !== userId) return false;
      if (t.status === "klaar") return t.done_on === today;
      const d = taskDay(t);
      return d == null || d <= today;
    }),
  );
}

const PRIO: Record<Priority, number> = { hoog: 0, normaal: 1, laag: 2 };

/** Open boven klaar, hoog bovenaan, dan vroegste dag, dan workflowvolgorde. */
export function sortTasks<T extends Pick<Task, "status" | "priority" | "planned_on" | "deadline" | "step_position" | "title">>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    if (a.status !== b.status) return a.status === "open" ? -1 : 1;
    if (a.priority !== b.priority) return PRIO[a.priority] - PRIO[b.priority];
    const da = taskDay(a) ?? "9999";
    const db = taskDay(b) ?? "9999";
    if (da !== db) return da < db ? -1 : 1;
    return (a.step_position ?? 0) - (b.step_position ?? 0) || a.title.localeCompare(b.title);
  });
}

/** Label rechts naast een taak. */
export function taskLabel(t: Task, today: string): { text: string; tone: Tone } {
  if (t.status === "klaar") return { text: "Klaar", tone: "good" };
  if (t.run_status === "wacht_op_klant") return { text: "Wacht op klant", tone: "neutral" };
  if (t.deadline && t.deadline < today) return { text: "Te laat", tone: "bad" };
  if (t.deadline && daysBetween(today, t.deadline) <= 3)
    return { text: t.deadline === today ? "Deadline vandaag" : `Deadline ${shortDate(t.deadline)}`, tone: "warn" };
  if (t.planned_on === today) return { text: "Vandaag", tone: "primary" };
  if (t.deadline) return { text: shortDate(t.deadline), tone: "neutral" };
  return { text: "Geen datum", tone: "neutral" };
}

/** De statuszin onder de groet. */
export function statusSentence(open: number, minutes: number, cap: number, allDone: boolean, isFriday: boolean): string {
  if (allDone) return isFriday ? "Alles van vandaag is af. Fijn weekend." : "Alles van vandaag is af.";
  if (open === 0) return cap > 0 ? "Niets gepland voor vandaag. Pak iets uit de pool." : "Niets gepland voor vandaag.";
  const taken = open === 1 ? "1 taak" : `${open} taken`;
  const werk = minutes ? `, ongeveer ${formatMinutes(minutes)} werk` : "";
  if (cap === 0) return `Nog ${taken}${werk}.`;
  if (minutes > cap) return `Nog ${taken}${werk}. Dat is ${formatMinutes(minutes - cap)} meer dan je vandaag hebt.`;
  return `Nog ${taken}${werk}. Past in je dag.`;
}

/** Eén concreet advies voor de week, of null als alles past. */
export function weekAdvice(days: { day: string; planned: number; cap: number }[], today: string): string | null {
  const over = days.filter((d) => d.day >= today && d.planned > d.cap && d.cap > 0);
  const noCap = days.filter((d) => d.day >= today && d.planned > 0 && d.cap === 0);
  if (over.length) {
    const worst = over.reduce((a, b) => (b.planned - b.cap > a.planned - a.cap ? b : a));
    const name = dayName(worst.day);
    return `${name[0].toUpperCase()}${name.slice(1)} zit ${formatMinutes(worst.planned - worst.cap)} boven je uren. Schuif iets door of geef het terug aan de pool.`;
  }
  if (noCap.length) {
    const name = dayName(noCap[0].day);
    return `Er staat werk op ${name}, maar dan heb je geen uren. Verplaats het naar een dag met ruimte.`;
  }
  return null;
}

/** Poolwerk dat nog in je dag past, kleinste eerst bij gelijke deadline. */
export function fitsInDay(tasks: Task[], free: number): Task[] {
  return tasks
    .filter((t) => t.status === "open" && t.assignee_id == null && t.run_status !== "wacht_op_klant")
    .filter((t) => (t.estimate_minutes ?? 0) <= free)
    .sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || (a.estimate_minutes ?? 0) - (b.estimate_minutes ?? 0));
}

// ---------------------------------------------------------------- workflows

/**
 * Deadline per stap: start + dagen na start, nooit later dan de deadline van de run.
 * Met stapdeadlines uit krijgt elke stap de deadline van de run.
 */
export function stepDeadline(start: string, runDeadline: string, step: Pick<Step, "days_after_start">, stepDeadlines: boolean): string {
  if (!stepDeadlines) return runDeadline;
  const d = addDays(start, step.days_after_start);
  return d > runDeadline ? runDeadline : d;
}

/** Uitvoerder van een stap: eigenaar van de klant, pool (null), of een vaste gebruiker. */
export function stepAssignee(assignTo: string, companyOwner: string | null): string | null {
  if (assignTo === "pool") return null;
  if (assignTo === "eigenaar") return companyOwner;
  return assignTo;
}

// ---------------------------------------------------------------- uren

export function csvEscape(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV met puntkomma (opent direct goed in Nederlandse Excel). */
export function toCsv(rows: (string | number | null)[][]): string {
  return rows.map((r) => r.map(csvEscape).join(";")).join("\r\n");
}
