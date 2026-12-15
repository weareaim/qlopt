// Server functions voor taken, workflows, rooster en uren. Zie api.ts voor de opzet.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { DayOff, PlanUser, Run, Task, Template } from "@/domain/planning";

type Sql = Awaited<ReturnType<typeof sql>>;

async function requireUser() {
  const { getCookie } = await import("@tanstack/react-start/server");
  const { SESSION_COOKIE, userForToken } = await import("@/server/auth");
  const user = await userForToken(getCookie(SESSION_COOKIE));
  if (!user) throw new Error("Je sessie is verlopen. Log opnieuw in.");
  return user;
}

async function sql() {
  return (await import("@/server/db")).db();
}

const id = z.uuid();
const day = z.iso.date();
const optDay = day.nullish().transform((v) => v ?? null);
const optId = id.nullish().transform((v) => v ?? null);
const minutes = z.number().int().min(0).max(6000).nullish().transform((v) => v ?? null);
const priority = z.enum(["laag", "normaal", "hoog"]);

// Kalenderdag in Nederland, ook als de server in UTC draait.
const TZ = "Europe/Amsterdam";

const TASK_COLUMNS = (db: Sql) => db`
  t.id, t.title, t.notes, t.company_id, c.name as company_name, t.deal_id, t.run_id, r.name as run_name,
  r.status as run_status, t.step_position, t.assignee_id, u.initials as assignee_initials,
  t.planned_on::text, t.deadline::text, t.priority, t.status, t.estimate_minutes, t.done_at,
  (t.done_at at time zone ${TZ})::date::text as done_on, t.done_by,
  coalesce((select sum(e.minutes) from time_entries e where e.task_id = t.id), 0)::int as minutes_spent`;

const TASK_FROM = (db: Sql) => db`tasks t left join companies c on c.id = t.company_id
  left join workflow_runs r on r.id = t.run_id left join users u on u.id = t.assignee_id`;

async function log(db: Sql, companyId: string | null, userId: string, text: string) {
  if (companyId)
    await db`insert into timeline (company_id, user_id, kind, text) values (${companyId}, ${userId}, 'gebeurtenis', ${text})`;
}

async function taskRow(db: Sql, taskId: string) {
  const [t] = await db`select id, title, company_id, run_id, assignee_id, status from tasks where id = ${taskId}`;
  if (!t) throw new Error("Taak niet gevonden.");
  return t as { id: string; title: string; company_id: string | null; run_id: string | null; assignee_id: string | null; status: string };
}

async function initialsOf(db: Sql, userId: string | null) {
  if (!userId) return "de pool";
  const [u] = await db`select initials from users where id = ${userId}`;
  return (u?.initials as string) ?? "?";
}

/** Run afronden als alle taken klaar zijn, of heropenen als er weer iets open staat. */
async function syncRun(db: Sql, runId: string | null) {
  if (!runId) return;
  await db`update workflow_runs r set
      status = case when not exists (select 1 from tasks where run_id = r.id and status = 'open') then 'afgerond'
                    when r.status = 'afgerond' then 'open' else r.status end,
      finished_at = case when not exists (select 1 from tasks where run_id = r.id and status = 'open') then coalesce(r.finished_at, now()) else null end
    where r.id = ${runId} and r.status <> 'gestopt'`;
}

// ---------------------------------------------------------------- lezen

/** Alles voor Mijn planning en Teamweek: gebruikers, vrije dagen, open taken en wat in de periode af is. */
export const getPlanning = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ from: day, to: day }).parse(d))
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    const users = await db`select id, name, initials, email, hours::float8[] as hours from users where active order by initials`;
    const daysOff = await db`select id, user_id, date::text, note from days_off where date between ${data.from} and ${data.to}`;
    const tasks = await db`select ${TASK_COLUMNS(db)} from ${TASK_FROM(db)}
      where t.status = 'open' or (t.done_at at time zone ${TZ})::date between ${data.from} and ${data.to}`;
    const hardDeadlines = await db`select r.id, r.name, r.hard_deadline::text, c.name as company_name, c.owner_id
      from workflow_runs r join companies c on c.id = r.company_id
      where r.status in ('open', 'wacht_op_klant') and r.hard_deadline is not null order by r.hard_deadline limit 20`;
    return {
      users: users as unknown as PlanUser[],
      daysOff: daysOff as unknown as DayOff[],
      tasks: tasks as unknown as Task[],
      hardDeadlines: hardDeadlines as unknown as {
        id: string;
        name: string;
        hard_deadline: string;
        company_name: string;
        owner_id: string | null;
      }[],
    };
  });

/** Taken en workflows van één klant. */
export const getCompanyWork = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ companyId: id }).parse(d))
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    const tasks = await db`select ${TASK_COLUMNS(db)} from ${TASK_FROM(db)} where t.company_id = ${data.companyId}
      and (t.status = 'open' or t.done_at > now() - interval '60 days')`;
    const runs = await db`select r.id, r.template_id, r.name, r.company_id, c.name as company_name, r.deal_id, r.status,
        r.started_at, r.deadline::text, r.hard_deadline::text,
        (select count(*)::int from tasks where run_id = r.id and status = 'open') as open_tasks,
        (select count(*)::int from tasks where run_id = r.id) as total_tasks
      from workflow_runs r join companies c on c.id = r.company_id
      where r.company_id = ${data.companyId} order by r.started_at desc`;
    return { tasks: tasks as unknown as Task[], runs: runs as unknown as Run[] };
  });

// ---------------------------------------------------------------- taken

const taskInput = z.object({
  id: id.optional(),
  title: z.string().trim().min(1, "Vul in wat er moet gebeuren.").max(300),
  notes: z.string().max(5000).nullish().transform((v) => v?.trim() || null),
  company_id: optId,
  deal_id: optId,
  assignee_id: optId,
  planned_on: optDay,
  deadline: optDay,
  priority: priority.default("normaal"),
  estimate_minutes: minutes,
});

export const saveTask = createServerFn({ method: "POST" })
  .validator((d: unknown) => taskInput.parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const { id: taskId, ...fields } = data;
    if (taskId) {
      const old = await taskRow(db, taskId);
      await db`update tasks set ${db(fields)}, updated_at = now(),
        picked_up_at = ${old.assignee_id !== fields.assignee_id && fields.assignee_id ? db`now()` : db`picked_up_at`}
        where id = ${taskId}`;
      if (old.assignee_id !== fields.assignee_id)
        await log(db, fields.company_id, me.id, `${fields.title}: naar ${await initialsOf(db, fields.assignee_id)}`);
      return { id: taskId };
    }
    const [row] = await db`insert into tasks ${db({ ...fields, created_by: me.id })} returning id`;
    await log(db, fields.company_id, me.id, `Taak: ${fields.title} (${await initialsOf(db, fields.assignee_id)})`);
    return { id: row.id as string };
  });

/** Pak op (jezelf), geef terug aan de pool (null) of wijs toe; optioneel een dag. */
export const assignTask = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z.object({ id, assignee_id: optId, planned_on: day.nullish(), keepDay: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const t = await taskRow(db, data.id);
    const plannedOn = data.keepDay ? undefined : (data.planned_on ?? null);
    await db`update tasks set assignee_id = ${data.assignee_id},
        picked_up_at = ${data.assignee_id ? db`now()` : null},
        planned_on = ${plannedOn === undefined ? db`planned_on` : plannedOn},
        updated_at = now()
      where id = ${data.id}`;
    if (t.assignee_id !== data.assignee_id) {
      const who = await initialsOf(db, data.assignee_id);
      const text =
        data.assignee_id === me.id ? `${t.title}: opgepakt` : data.assignee_id ? `${t.title}: naar ${who}` : `${t.title}: terug naar de pool`;
      await log(db, t.company_id, me.id, text);
    }
    return { ok: true };
  });

export const completeTask = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id, done: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const t = await taskRow(db, data.id);
    return db.begin(async (tx) => {
      if (data.done)
        await tx`update tasks set status = 'klaar', done_at = now(), done_by = ${me.id},
          assignee_id = coalesce(assignee_id, ${me.id}), updated_at = now() where id = ${data.id}`;
      else
        await tx`update tasks set status = 'open', done_at = null, done_by = null, updated_at = now() where id = ${data.id}`;
      await syncRun(tx as unknown as Sql, t.run_id);
      if (data.done) await log(tx as unknown as Sql, t.company_id, me.id, `Afgerond: ${t.title}`);
      return { ok: true };
    });
  });

export const deleteTask = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const t = await taskRow(db, data.id);
    await db`delete from tasks where id = ${data.id}`;
    await syncRun(db, t.run_id);
    await log(db, t.company_id, me.id, `Taak verwijderd: ${t.title}`);
    return { ok: true };
  });

// ---------------------------------------------------------------- uren

export const addTime = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        task_id: optId,
        company_id: optId,
        minutes: z.number().int().min(1, "Vul minstens 1 minuut in.").max(1440),
        date: day.optional(),
        note: z.string().max(1000).nullish().transform((v) => v?.trim() || null),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    let companyId = data.company_id;
    if (data.task_id && !companyId) companyId = (await taskRow(db, data.task_id)).company_id;
    await db`insert into time_entries (task_id, company_id, user_id, date, minutes, note)
      values (${data.task_id}, ${companyId}, ${me.id},
        ${data.date ?? db`(now() at time zone ${TZ})::date`}, ${data.minutes}, ${data.note})`;
    return { ok: true };
  });

export const getHours = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ from: day, to: day }).parse(d))
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    const rows = await db`select e.id, e.date::text, e.minutes, e.note, e.user_id, u.initials, u.name as user_name,
        e.company_id, c.name as company_name, t.title as task_title
      from time_entries e join users u on u.id = e.user_id left join companies c on c.id = e.company_id
      left join tasks t on t.id = e.task_id
      where e.date between ${data.from} and ${data.to} order by e.date, u.initials`;
    return rows as unknown as {
      id: string;
      date: string;
      minutes: number;
      note: string | null;
      user_id: string;
      initials: string;
      user_name: string;
      company_id: string | null;
      company_name: string | null;
      task_title: string | null;
    }[];
  });

export const deleteTime = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    await db`delete from time_entries where id = ${data.id} and user_id = ${me.id}`;
    return { ok: true };
  });

// ---------------------------------------------------------------- workflows

export const listTemplates = createServerFn({ method: "GET" }).handler(async () => {
  await requireUser();
  const db = await sql();
  const templates = await db`select id, name, trigger, internal_days, step_deadlines, active from workflow_templates
    order by active desc, name`;
  const steps = await db`select id, template_id, position, title, days_after_start, estimate_minutes, assign_to
    from workflow_steps order by template_id, position`;
  return templates.map((t) => ({
    ...t,
    steps: steps.filter((s) => s.template_id === t.id),
  })) as unknown as Template[];
});

const stepInput = z.object({
  title: z.string().trim().min(1, "Elke stap heeft een naam.").max(300),
  days_after_start: z.number().int().min(0).max(365),
  estimate_minutes: minutes,
  assign_to: z.union([z.enum(["eigenaar", "pool"]), id]),
});

export const saveTemplate = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        id: id.optional(),
        name: z.string().trim().min(1, "Geef de workflow een naam.").max(120),
        trigger: z.enum(["handmatig", "offerte", "deal"]),
        internal_days: z.number().int().min(1).max(365),
        step_deadlines: z.boolean(),
        active: z.boolean(),
        steps: z.array(stepInput).min(1, "Een workflow heeft minstens één stap.").max(50),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    const { id: templateId, steps, ...fields } = data;
    return db.begin(async (tx) => {
      let tid = templateId;
      if (tid) await tx`update workflow_templates set ${tx(fields)} where id = ${tid}`;
      else tid = (await tx`insert into workflow_templates ${tx(fields)} returning id`)[0].id as string;
      // Lopende runs hebben hun eigen taken; stappen vervangen raakt die niet.
      await tx`delete from workflow_steps where template_id = ${tid}`;
      for (const [i, s] of steps.entries())
        await tx`insert into workflow_steps ${tx({ ...s, template_id: tid, position: i + 1 })}`;
      return { id: tid };
    });
  });

/** Start een workflow: run plus een taak per stap. */
export const startWorkflow = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({ template_id: id, company_id: id, deal_id: optId, deadline: day.optional(), hard_deadline: optDay })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const { stepDeadline, stepAssignee, addDays } = await import("@/domain/planning");
    return db.begin(async (tx) => {
      const [tpl] = await tx`select * from workflow_templates where id = ${data.template_id}`;
      if (!tpl) throw new Error("Workflow niet gevonden.");
      const [company] = await tx`select id, owner_id from companies where id = ${data.company_id}`;
      if (!company) throw new Error("Klant niet gevonden.");
      const [{ today }] = await tx`select (now() at time zone ${TZ})::date::text as today`;
      const deadline = data.deadline ?? addDays(today as string, tpl.internal_days as number);
      if (deadline < (today as string)) throw new Error("De deadline ligt in het verleden.");
      const steps = await tx`select * from workflow_steps where template_id = ${tpl.id} order by position`;
      const [run] = await tx`insert into workflow_runs (template_id, name, company_id, deal_id, started_by, deadline, hard_deadline)
        values (${tpl.id}, ${tpl.name}, ${company.id}, ${data.deal_id}, ${me.id}, ${deadline}, ${data.hard_deadline})
        returning id`;
      for (const s of steps) {
        await tx`insert into tasks ${tx({
          title: s.title as string,
          company_id: company.id as string,
          deal_id: data.deal_id,
          run_id: run.id as string,
          step_position: s.position as number,
          assignee_id: stepAssignee(s.assign_to as string, (company.owner_id as string | null) ?? null),
          deadline: stepDeadline(today as string, deadline, s as unknown as { days_after_start: number }, tpl.step_deadlines as boolean),
          estimate_minutes: (s.estimate_minutes as number | null) ?? null,
          created_by: me.id,
        })}`;
      }
      await log(tx as unknown as Sql, company.id as string, me.id, `Workflow gestart: ${tpl.name} (deadline ${deadline.split("-").reverse().join("-")})`);
      return { id: run.id as string };
    });
  });

export const setRunStatus = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id, status: z.enum(["open", "wacht_op_klant", "gestopt"]) }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const [run] = await db`update workflow_runs set status = ${data.status},
        finished_at = ${data.status === "gestopt" ? db`now()` : null}
      where id = ${data.id} returning company_id, name`;
    if (!run) throw new Error("Workflow niet gevonden.");
    const label = { open: "loopt weer", wacht_op_klant: "wacht op klant", gestopt: "gestopt" }[data.status];
    await log(db, run.company_id as string, me.id, `${run.name}: ${label}`);
    if (data.status === "open") await syncRun(db, data.id);
    return { ok: true };
  });

/** Workflows die de funnel voorstelt bij een nieuwe status, als ze voor deze kans nog niet lopen. */
export const suggestWorkflows = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ deal_id: id, stage: z.string() }).parse(d))
  .handler(async ({ data }) => {
    await requireUser();
    if (data.stage !== "offerte" && data.stage !== "deal") return [];
    const db = await sql();
    return (await db`select t.id, t.name, t.internal_days from workflow_templates t
      where t.active and t.trigger = ${data.stage}
        and not exists (select 1 from workflow_runs r where r.template_id = t.id and r.deal_id = ${data.deal_id}
          and r.status <> 'gestopt')
      order by t.name`) as unknown as { id: string; name: string; internal_days: number }[];
  });

// ---------------------------------------------------------------- rooster

export const saveHours = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z.object({ user_id: id, hours: z.array(z.number().min(0).max(24)).length(5) }).parse(d),
  )
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    await db`update users set hours = ${data.hours}::numeric[] where id = ${data.user_id}`;
    return { ok: true };
  });

export const addDayOff = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({ user_id: id, from: day, to: day, note: z.string().max(200).nullish() })
      .refine((v) => v.to >= v.from, "De einddatum ligt voor de begindatum.")
      .parse(d),
  )
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    await db`insert into days_off (user_id, date, note)
      select ${data.user_id}, d::date, ${data.note?.trim() || null}
      from generate_series(${data.from}::date, ${data.to}::date, interval '1 day') d
      where extract(isodow from d) < 6
      on conflict (user_id, date) do update set note = excluded.note`;
    return { ok: true };
  });

export const listDaysOff = createServerFn({ method: "GET" }).handler(async () => {
  await requireUser();
  const db = await sql();
  return (await db`select id, user_id, date::text, note from days_off where date >= current_date - 7
    order by date`) as unknown as DayOff[];
});

export const deleteDayOff = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    await db`delete from days_off where id = ${data.id}`;
    return { ok: true };
  });

// ---------------------------------------------------------------- lijst omzetten naar taken

/** Een geplakte lijst omzetten naar taakvoorstellen: met Claude als dat kan, anders met vaste regels. */
export const parseTaskList = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ text: z.string().trim().min(1, "Plak eerst een lijst.").max(20000) }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const { normalizeItems, parseByRules, buildPrompt, IMPORT_SCHEMA } = await import("@/domain/task-import");
    const { aiKey, callTool } = await import("@/server/ai");
    const [{ today }] = await db`select (now() at time zone ${TZ})::date::text as today`;
    const users = (await db`select id, initials, name from users where active`) as unknown as { id: string; initials: string; name: string }[];
    const companies = (await db`select id, name from companies where archived_at is null order by name limit 500`) as unknown as { id: string; name: string }[];
    const ctx = { today: today as string, me: me.id, users, companies };
    if (aiKey()) {
      try {
        const out = await callTool(
          buildPrompt(data.text, ctx, me.initials),
          "taken",
          "De taken uit de lijst, in dezelfde volgorde.",
          IMPORT_SCHEMA,
        );
        const raw = Array.isArray(out.tasks) ? out.tasks : [];
        return { source: "ai" as const, items: normalizeItems(raw as never, ctx) };
      } catch (e) {
        console.warn("[ai] lijst via regels:", e instanceof Error ? e.message : e);
        return { source: "regels" as const, items: parseByRules(data.text, ctx), warning: e instanceof Error ? e.message : null };
      }
    }
    return { source: "regels" as const, items: parseByRules(data.text, ctx) };
  });
