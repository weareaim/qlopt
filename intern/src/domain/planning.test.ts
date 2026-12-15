import { describe, expect, it } from "vitest";
import {
  addDays,
  capacity,
  dayLoad,
  fitsInDay,
  formatMinutes,
  parseMinutes,
  sortTasks,
  statusSentence,
  stepAssignee,
  stepDeadline,
  taskLabel,
  todayTasks,
  toCsv,
  weekAdvice,
  weekNumber,
  weekStart,
  weekdayIndex,
  workWeek,
  type Task,
} from "./planning";

const T = (p: Partial<Task>): Task => ({
  id: p.id ?? Math.random().toString(36).slice(2),
  title: "Taak",
  notes: null,
  company_id: null,
  company_name: null,
  deal_id: null,
  run_id: null,
  run_name: null,
  run_status: null,
  step_position: null,
  assignee_id: "u1",
  assignee_initials: "MD",
  planned_on: null,
  deadline: null,
  priority: "normaal",
  status: "open",
  estimate_minutes: null,
  done_at: null,
  done_on: null,
  done_by: null,
  minutes_spent: 0,
  ...p,
});

describe("datums", () => {
  it("week begint op maandag en heeft vijf werkdagen", () => {
    expect(weekStart("2026-12-17")).toBe("2026-12-14"); // donderdag
    expect(weekStart("2026-12-20")).toBe("2026-12-14"); // zondag
    expect(workWeek("2026-12-14")).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("weeknummer volgens ISO", () => {
    expect(weekNumber("2026-12-15")).toBe(51);
    expect(weekNumber("2027-01-01")).toBe(53);
    expect(weekNumber("2027-01-04")).toBe(1);
  });
  it("weekdagindex, weekend -1", () => {
    expect(weekdayIndex("2026-12-14")).toBe(0);
    expect(weekdayIndex("2026-12-18")).toBe(4);
    expect(weekdayIndex("2026-12-19")).toBe(-1);
  });
});

describe("minuten", () => {
  it("leest uren en minuten", () => {
    expect(parseMinutes("90")).toBe(90);
    expect(parseMinutes("1,5")).toBe(90);
    expect(parseMinutes("2u")).toBe(120);
    expect(parseMinutes("1u30")).toBe(90);
    expect(parseMinutes("45 min")).toBe(45);
    expect(parseMinutes("")).toBeNull();
    expect(parseMinutes("abc")).toBeNull();
  });
  it("schrijft leesbaar", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(120)).toBe("2 u");
    expect(formatMinutes(205)).toBe("3 u 25 min");
  });
});

describe("capaciteit en belasting", () => {
  const user = { id: "u1", hours: [0, 0, 0, 0, 8] };
  it("rooster, weekend en vrije dag", () => {
    expect(capacity(user, "2026-12-18", [])).toBe(480);
    expect(capacity(user, "2026-12-17", [])).toBe(0);
    expect(capacity(user, "2026-12-19", [])).toBe(0);
    expect(capacity(user, "2026-12-18", [{ user_id: "u1", date: "2026-12-18" }])).toBe(0);
  });
  it("telt gepland, te laat op vandaag en afgevinkt", () => {
    const tasks = [
      T({ planned_on: "2026-12-18", estimate_minutes: 60 }),
      T({ deadline: "2026-12-18", estimate_minutes: 30 }),
      T({ deadline: "2026-12-10", estimate_minutes: 15 }), // te laat
      T({ status: "klaar", done_on: "2026-12-18", estimate_minutes: 40, minutes_spent: 50 }),
      T({ planned_on: "2026-12-18", estimate_minutes: 999, assignee_id: "u2" }),
    ];
    expect(dayLoad(tasks, "u1", "2026-12-18", "2026-12-18")).toEqual({ done: 50, planned: 105 });
    expect(dayLoad(tasks, "u1", "2026-12-18", "2026-12-15")).toEqual({ done: 50, planned: 90 });
  });
  it("vandaag: open op of voor vandaag, zonder datum, en vandaag klaar", () => {
    const tasks = [
      T({ id: "a", deadline: "2026-12-20" }),
      T({ id: "b", planned_on: "2026-12-15" }),
      T({ id: "c" }),
      T({ id: "d", status: "klaar", done_on: "2026-12-15" }),
      T({ id: "e", status: "klaar", done_on: "2026-12-14" }),
    ];
    expect(todayTasks(tasks, "u1", "2026-12-15").map((t) => t.id)).toEqual(["b", "c", "d"]);
  });
});

describe("volgorde en labels", () => {
  it("hoog bovenaan, klaar onderaan", () => {
    const s = sortTasks([
      T({ id: "klaar", status: "klaar", priority: "hoog" }),
      T({ id: "laat", deadline: "2026-12-20" }),
      T({ id: "vroeg", deadline: "2026-12-16" }),
      T({ id: "hoog", priority: "hoog", deadline: "2027-01-10" }),
    ]);
    expect(s.map((t) => t.id)).toEqual(["hoog", "vroeg", "laat", "klaar"]);
  });
  it("labels", () => {
    const today = "2026-12-15";
    expect(taskLabel(T({ deadline: "2026-12-14" }), today)).toEqual({ text: "Te laat", tone: "bad" });
    expect(taskLabel(T({ deadline: "2026-12-15" }), today).text).toBe("Deadline vandaag");
    expect(taskLabel(T({ deadline: "2026-12-17" }), today).tone).toBe("warn");
    expect(taskLabel(T({ planned_on: today, deadline: "2027-01-01" }), today).text).toBe("Vandaag");
    expect(taskLabel(T({ run_status: "wacht_op_klant", deadline: "2026-12-01" }), today).text).toBe("Wacht op klant");
    expect(taskLabel(T({ status: "klaar" }), today).text).toBe("Klaar");
  });
});

describe("zinnen", () => {
  it("statuszin", () => {
    expect(statusSentence(4, 205, 480, false, false)).toBe("Nog 4 taken, ongeveer 3 u 25 min werk. Past in je dag.");
    expect(statusSentence(1, 600, 480, false, false)).toBe("Nog 1 taak, ongeveer 10 u werk. Dat is 2 u meer dan je vandaag hebt.");
    expect(statusSentence(0, 0, 0, true, true)).toBe("Alles van vandaag is af. Fijn weekend.");
    expect(statusSentence(2, 0, 0, false, false)).toBe("Nog 2 taken.");
  });
  it("weekadvies noemt de drukste dag", () => {
    const days = [
      { day: "2026-12-17", planned: 60, cap: 0 },
      { day: "2026-12-18", planned: 570, cap: 480 },
    ];
    expect(weekAdvice(days, "2026-12-15")).toBe(
      "Vrijdag zit 1 u 30 min boven je uren. Schuif iets door of geef het terug aan de pool.",
    );
    expect(weekAdvice([days[0]], "2026-12-15")).toMatch(/^Er staat werk op donderdag/);
    expect(weekAdvice([{ day: "2026-12-18", planned: 60, cap: 480 }], "2026-12-15")).toBeNull();
  });
  it("past nog in je dag: alleen pool, niet wachtend, niet te groot", () => {
    const tasks = [
      T({ id: "pool", assignee_id: null, estimate_minutes: 30, deadline: "2026-12-20" }),
      T({ id: "groot", assignee_id: null, estimate_minutes: 600 }),
      T({ id: "wacht", assignee_id: null, estimate_minutes: 10, run_status: "wacht_op_klant" }),
      T({ id: "eigen", estimate_minutes: 10 }),
      T({ id: "vroeg", assignee_id: null, estimate_minutes: 60, deadline: "2026-12-16" }),
    ];
    expect(fitsInDay(tasks, 120).map((t) => t.id)).toEqual(["vroeg", "pool"]);
  });
});

describe("workflows", () => {
  it("stapdeadline, begrensd door de run, of uit", () => {
    expect(stepDeadline("2026-12-15", "2027-01-14", { days_after_start: 10 }, true)).toBe("2026-12-25");
    expect(stepDeadline("2026-12-15", "2026-12-20", { days_after_start: 10 }, true)).toBe("2026-12-20");
    expect(stepDeadline("2026-12-15", "2027-01-14", { days_after_start: 10 }, false)).toBe("2027-01-14");
  });
  it("uitvoerder van een stap", () => {
    expect(stepAssignee("eigenaar", "u1")).toBe("u1");
    expect(stepAssignee("eigenaar", null)).toBeNull();
    expect(stepAssignee("pool", "u1")).toBeNull();
    expect(stepAssignee("u2", "u1")).toBe("u2");
  });
});

describe("csv", () => {
  it("puntkomma en quotes", () => {
    expect(toCsv([["a", 1], ['b;"c"', null]])).toBe('a;1\r\n"b;""c""";');
  });
});
