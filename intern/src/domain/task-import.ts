// Een geplakte lijst omzetten naar taakvoorstellen. Puur en getest (task-import.test.ts).
// De AI levert ruwe voorstellen (namen en initialen); normalizeItems koppelt die aan echte ids.
// Zonder AI-sleutel doet parseByRules het met vaste regels.
import { addDays, parseMinutes, weekdayIndex, type Priority } from "./planning";

export type ImportItem = {
  title: string;
  company_id: string | null;
  /** null = pool */
  assignee_id: string | null;
  deadline: string | null;
  planned_on: string | null;
  priority: Priority;
  estimate_minutes: number | null;
};

export type RawItem = {
  title: string;
  company?: string | null;
  assignee?: string | null; // initialen, "POOL" of leeg
  deadline?: string | null;
  planned_on?: string | null;
  priority?: string | null;
  estimate_minutes?: number | null;
};

type Ctx = {
  today: string;
  me: string;
  users: { id: string; initials: string; name: string }[];
  companies: { id: string; name: string }[];
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeItems(raw: RawItem[], ctx: Ctx): ImportItem[] {
  return raw
    .filter((r) => r && typeof r.title === "string" && r.title.trim())
    .slice(0, 100)
    .map((r) => {
      const who = (r.assignee ?? "").trim().toUpperCase();
      const user =
        ctx.users.find((u) => u.initials.toUpperCase() === who) ??
        ctx.users.find((u) => who && u.name.toUpperCase() === who);
      const company = r.company
        ? ctx.companies.find((c) => c.name.toLowerCase() === r.company!.trim().toLowerCase())
        : undefined;
      const date = (v: string | null | undefined) => (v && ISO.test(v) && v >= addDays(ctx.today, -1) ? v : null);
      const prio = (r.priority ?? "").toLowerCase();
      return {
        title: r.title.trim().slice(0, 300),
        company_id: company?.id ?? null,
        assignee_id: who === "POOL" ? null : (user?.id ?? ctx.me),
        deadline: date(r.deadline),
        planned_on: date(r.planned_on),
        priority: (prio === "hoog" || prio === "laag" ? prio : "normaal") as Priority,
        estimate_minutes:
          typeof r.estimate_minutes === "number" && r.estimate_minutes > 0 && r.estimate_minutes <= 6000
            ? Math.round(r.estimate_minutes)
            : null,
      };
    });
}

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const MONTH_ALIASES: Record<string, number> = { maa: 2, mar: 2, may: 4, oct: 9 };
const WEEKDAYS: [RegExp, number][] = [
  [/^(ma|maandag)$/, 0],
  [/^(di|dinsdag)$/, 1],
  [/^(wo|woensdag)$/, 2],
  [/^(do|donderdag)$/, 3],
  [/^(vr|vrijdag)$/, 4],
];

/** Eerstvolgende dag met deze weekdagindex (vandaag telt mee). */
function nextWeekday(today: string, idx: number): string {
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    if (weekdayIndex(d) === idx) return d;
  }
  return today;
}

function dateFromDayMonth(today: string, day: number, month: number, year?: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let y = year ?? Number(today.slice(0, 4));
  if (y < 100) y += 2000;
  const iso = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  // Zonder jaartal: een datum die al voorbij is, valt volgend jaar.
  if (!year && iso < today) return `${y + 1}${iso.slice(4)}`;
  return iso;
}

/** Eén regel per taak; datum, initialen, prioriteit en tijd worden uit de tekst gehaald. */
export function parseByRules(text: string, ctx: Ctx): ImportItem[] {
  const raws: RawItem[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.replace(/^\s*(?:[-*•–]|\d+[.)]|\[\s?[xX ]?\])\s*/, "").trim();
    if (!line) continue;
    let deadline: string | null = null;
    let assignee: string | null = null;
    let priority = "normaal";
    let estimate: number | null = null;
    const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean) => {
      const m = line.match(re);
      if (m && fn(m)) line = line.replace(m[0], " ").replace(/\s+/g, " ").trim();
    };

    take(/(?:^|\s)!+(?=\s|$)|\b(?:hoog|urgent|spoed)\b/i, () => ((priority = "hoog"), true));
    take(/\b(\d+(?:[.,]\d+)?\s*(?:u|uur|min|minuten))\b/i, (m) => {
      estimate = parseMinutes(m[1].replace(/uur$/i, "u").replace(/minuten$/i, "min"));
      return estimate != null;
    });
    take(/\b(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?\b/, (m) => {
      deadline = dateFromDayMonth(ctx.today, Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined);
      return deadline != null;
    });
    if (!deadline)
      take(/\b(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?\b/i, (m) => {
        const key = m[2].toLowerCase();
        const mi = MONTHS.indexOf(key) >= 0 ? MONTHS.indexOf(key) : MONTH_ALIASES[key];
        if (mi == null) return false;
        deadline = dateFromDayMonth(ctx.today, Number(m[1]), mi + 1, m[3] ? Number(m[3]) : undefined);
        return deadline != null;
      });
    if (!deadline)
      take(/\b(vandaag|morgen|overmorgen|volgende week)\b/i, (m) => {
        const k = m[1].toLowerCase();
        deadline =
          k === "vandaag"
            ? ctx.today
            : k === "morgen"
              ? addDays(ctx.today, 1)
              : k === "overmorgen"
                ? addDays(ctx.today, 2)
                : addDays(nextWeekday(addDays(ctx.today, 1), 0), 0);
        return true;
      });
    if (!deadline)
      take(/\b(?:op\s+|uiterlijk\s+)?(ma|di|wo|do|vr|maandag|dinsdag|woensdag|donderdag|vrijdag)\b/i, (m) => {
        const w = WEEKDAYS.find(([re]) => re.test(m[1].toLowerCase()));
        if (!w) return false;
        deadline = nextWeekday(ctx.today, w[1]);
        return true;
      });
    const initials = ctx.users.map((u) => u.initials).join("|");
    if (initials)
      take(new RegExp(`(?:^|\\s)@?(${initials}|pool)(?=\\s|$|[:,])`, "i"), (m) => ((assignee = m[1].toUpperCase()), true));
    line = line.replace(/^[:,\s-]+|[:,\s-]+$/g, "");
    const company = ctx.companies.find((c) => line.toLowerCase().includes(c.name.toLowerCase()))?.name ?? null;
    raws.push({ title: line, company, assignee, deadline, priority, estimate_minutes: estimate });
  }
  return normalizeItems(raws, ctx);
}

/** Opdracht voor Claude. */
export function buildPrompt(text: string, ctx: Ctx, meInitials: string): string {
  return [
    `Zet deze lijst om naar taken voor de interne CRM van Qlopt. Vandaag is ${ctx.today} (${new Date(`${ctx.today}T12:00:00`).toLocaleDateString("nl-NL", { weekday: "long" })}).`,
    `Medewerkers: ${ctx.users.map((u) => `${u.initials} = ${u.name}`).join(", ")}. De lijst is van ${meInitials}.`,
    `Bekende klanten: ${ctx.companies.map((c) => c.name).join("; ") || "geen"}.`,
    "",
    "Regels:",
    "- Elke regel of bullet is één taak. Voeg niets toe en laat niets weg; kopjes zonder actie sla je over.",
    "- title: korte, actieve omschrijving in het Nederlands, zonder datum, persoon of prioriteit erin.",
    "- deadline: YYYY-MM-DD als er een datum of dag staat (\"vrijdag\" = eerstvolgende vrijdag, \"volgende week\" = maandag volgende week, \"eind van de maand\" = laatste werkdag). Anders leeg.",
    "- planned_on: alleen als er staat wanneer iemand het doet (\"morgen oppakken\"), anders leeg.",
    "- assignee: initialen uit de lijst als iemand genoemd wordt, \"POOL\" als het voor iedereen is, anders leeg.",
    "- company: exact de naam uit de lijst bekende klanten als die bedoeld wordt, anders leeg. Verzin geen klanten.",
    "- priority: hoog bij spoed, !, belangrijk; laag als het expliciet niet dringend is; anders normaal.",
    "- estimate_minutes: alleen als er een duur staat.",
    "",
    "Lijst:",
    text,
  ].join("\n");
}

export const IMPORT_SCHEMA = {
  type: "object",
  properties: {
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          company: { type: "string" },
          assignee: { type: "string" },
          deadline: { type: "string" },
          planned_on: { type: "string" },
          priority: { type: "string", enum: ["laag", "normaal", "hoog"] },
          estimate_minutes: { type: "number" },
        },
        required: ["title"],
      },
    },
  },
  required: ["tasks"],
};
