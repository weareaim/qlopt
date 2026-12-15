// Server functions die de browser aanroept (TanStack Start RPC). De handlers draaien alleen op de server;
// servermodules worden binnen de handler geïmporteerd, zodat ze nooit in de clientbundel komen.
// Wie je bent komt uit de httpOnly-sessiecookie, nooit uit de aanvraag.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Company, CompanyRow, Contact, Deal, Stage, TimelineItem, User } from "@/domain/crm";

async function currentUser() {
  const { getCookie } = await import("@tanstack/react-start/server");
  const { SESSION_COOKIE, userForToken } = await import("@/server/auth");
  return userForToken(getCookie(SESSION_COOKIE));
}

async function requireUser() {
  const user = await currentUser();
  if (!user) throw new Error("Je sessie is verlopen. Log opnieuw in.");
  return user;
}

async function sql() {
  return (await import("@/server/db")).db();
}

const text = (max = 500) =>
  z
    .string()
    .max(max)
    .transform((s) => s.trim())
    .nullish()
    .transform((s) => (s ? s : null));
const id = z.uuid();
const stage = z.enum(["kans", "offerte", "deal", "afgewezen"]);
const amount = z.number().min(0).max(100_000_000).nullish().transform((n) => n ?? null);

// ---------------------------------------------------------------- sessie

export const getMe = createServerFn({ method: "GET" }).handler(async () => ({ user: await currentUser() }));

export const signIn = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        email: z.string().max(320),
        password: z.string().max(200),
        code: z.string().max(12).optional(),
        newPassword: z.string().max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { getRequest, setCookie } = await import("@tanstack/react-start/server");
    const auth = await import("@/server/auth");
    const result = await auth.attemptSignIn(data);
    if (!result.ok) return result;
    setCookie(auth.SESSION_COOKIE, result.token, auth.sessionCookieOptions(getRequest()));
    return { ok: true as const };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { getCookie, deleteCookie } = await import("@tanstack/react-start/server");
  const auth = await import("@/server/auth");
  await auth.endSession(getCookie(auth.SESSION_COOKIE));
  deleteCookie(auth.SESSION_COOKIE, { path: "/" });
  return { ok: true };
});

export const listUsers = createServerFn({ method: "GET" }).handler(async () => {
  await requireUser();
  const db = await sql();
  return (await db`select id, email, name, initials from users where active order by initials`) as unknown as User[];
});

// ---------------------------------------------------------------- klanten

export const listCompanies = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ archived: z.boolean().default(false) }).parse(d ?? {}))
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    return (await db`
      select c.*, u.initials as owner_initials,
        (select name from contacts k where k.company_id = c.id order by k.is_primary desc, k.created_at limit 1)
          as primary_contact,
        (select count(*)::int from deals d where d.company_id = c.id and d.stage in ('kans', 'offerte')) as open_deals,
        (select coalesce(sum(d.amount_once), 0)::float8 from deals d
          where d.company_id = c.id and d.stage in ('kans', 'offerte')) as open_value
      from companies c left join users u on u.id = c.owner_id
      where (c.archived_at is not null) = ${data.archived}
      order by lower(c.name)`) as unknown as CompanyRow[];
  });

const DEAL_COLUMNS = (db: Awaited<ReturnType<typeof sql>>) => db`
  d.id, d.company_id, c.name as company_name, d.title, d.stage, d.amount_once::float8, d.amount_monthly::float8,
  d.expected_date::text, d.owner_id, u.initials as owner_initials, d.lost_reason, d.position,
  d.stage_changed_at, d.created_at`;

export const getCompany = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    await requireUser();
    const db = await sql();
    const [company] = await db`select * from companies where id = ${data.id}`;
    if (!company) return null;
    const contacts = await db`select * from contacts where company_id = ${data.id}
      order by is_primary desc, lower(name)`;
    const deals = await db`select ${DEAL_COLUMNS(db)} from deals d join companies c on c.id = d.company_id
      left join users u on u.id = d.owner_id where d.company_id = ${data.id} order by d.created_at desc`;
    const timeline = await db`select t.*, u.initials as user_initials from timeline t
      left join users u on u.id = t.user_id where t.company_id = ${data.id} order by t.created_at desc limit 200`;
    return {
      company: company as unknown as Company,
      contacts: contacts as unknown as Contact[],
      deals: deals as unknown as Deal[],
      timeline: timeline as unknown as TimelineItem[],
    };
  });

const companyInput = z.object({
  id: id.optional(),
  name: z.string().trim().min(1, "Vul een naam in.").max(200),
  website: text(300),
  sector: text(120),
  city: text(120),
  source: text(120),
  owner_id: id.nullish().transform((v) => v ?? null),
  notes: text(5000),
});

export const saveCompany = createServerFn({ method: "POST" })
  .validator((d: unknown) => companyInput.parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const { id: companyId, ...fields } = data;
    if (companyId) {
      await db`update companies set ${db(fields)}, updated_at = now() where id = ${companyId}`;
      return { id: companyId };
    }
    const [row] = await db`insert into companies ${db(fields)} returning id`;
    await db`insert into timeline (company_id, user_id, kind, text)
      values (${row.id}, ${me.id}, 'gebeurtenis', 'Klant aangemaakt')`;
    return { id: row.id as string };
  });

export const archiveCompany = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id, archived: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    await db`update companies set archived_at = ${data.archived ? db`now()` : null}, updated_at = now()
      where id = ${data.id}`;
    await db`insert into timeline (company_id, user_id, kind, text) values (${data.id}, ${me.id}, 'gebeurtenis',
      ${data.archived ? "Klant gearchiveerd" : "Klant teruggezet uit archief"})`;
    return { ok: true };
  });

// ---------------------------------------------------------------- contactpersonen

const contactInput = z.object({
  id: id.optional(),
  company_id: id,
  name: z.string().trim().min(1, "Vul een naam in.").max(200),
  role: text(120),
  email: text(320).refine((v) => v == null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Ongeldig e-mailadres."),
  phone: text(40),
  linkedin: text(300),
  is_primary: z.boolean().default(false),
  notes: text(5000),
});

export const saveContact = createServerFn({ method: "POST" })
  .validator((d: unknown) => contactInput.parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const { id: contactId, ...fields } = data;
    return db.begin(async (tx) => {
      // Eén primair contact per klant: de vorige verliest die rol.
      if (fields.is_primary)
        await tx`update contacts set is_primary = false where company_id = ${fields.company_id}
          and is_primary and id is distinct from ${contactId ?? null}`;
      if (contactId) {
        await tx`update contacts set ${tx(fields)}, updated_at = now() where id = ${contactId}`;
        return { id: contactId };
      }
      const [row] = await tx`insert into contacts ${tx(fields)} returning id`;
      await tx`insert into timeline (company_id, user_id, kind, text)
        values (${fields.company_id}, ${me.id}, 'gebeurtenis', ${`Contactpersoon toegevoegd: ${fields.name}`})`;
      return { id: row.id as string };
    });
  });

export const deleteContact = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const [row] = await db`delete from contacts where id = ${data.id} returning company_id, name`;
    if (row)
      await db`insert into timeline (company_id, user_id, kind, text)
        values (${row.company_id}, ${me.id}, 'gebeurtenis', ${`Contactpersoon verwijderd: ${row.name}`})`;
    return { ok: true };
  });

// ---------------------------------------------------------------- kansen (salesfunnel)

export const listDeals = createServerFn({ method: "GET" }).handler(async () => {
  await requireUser();
  const db = await sql();
  // Afgewezen alleen van de laatste 90 dagen; ouder staat nog wel bij de klant.
  return (await db`select ${DEAL_COLUMNS(db)} from deals d join companies c on c.id = d.company_id
    left join users u on u.id = d.owner_id
    where d.stage <> 'afgewezen' or d.stage_changed_at > now() - interval '90 days'
    order by d.position, d.created_at`) as unknown as Deal[];
});

const STAGE_LABEL: Record<Stage, string> = { kans: "Kans", offerte: "Offerte", deal: "Deal", afgewezen: "Afgewezen" };

const dealInput = z.object({
  id: id.optional(),
  company_id: id,
  title: z.string().trim().min(1, "Vul een omschrijving in.").max(200),
  stage: stage.default("kans"),
  amount_once: amount,
  amount_monthly: amount,
  expected_date: z.iso.date().nullish().transform((v) => v ?? null),
  owner_id: id.nullish().transform((v) => v ?? null),
  lost_reason: text(1000),
});

function checkReason(stageKey: Stage, reason: string | null) {
  if (stageKey === "afgewezen" && !reason) throw new Error("Geef een reden bij Afgewezen.");
}

export const saveDeal = createServerFn({ method: "POST" })
  .validator((d: unknown) => dealInput.parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    checkReason(data.stage, data.lost_reason);
    const db = await sql();
    const { id: dealId, ...fields } = data;
    if (fields.stage !== "afgewezen") fields.lost_reason = null;
    return db.begin(async (tx) => {
      if (dealId) {
        const [old] = await tx`select stage from deals where id = ${dealId} for update`;
        if (!old) throw new Error("Kans niet gevonden.");
        const changed = old.stage !== fields.stage;
        await tx`update deals set ${tx(fields)}, updated_at = now(),
          stage_changed_at = ${changed ? tx`now()` : tx`stage_changed_at`} where id = ${dealId}`;
        if (changed) await logStage(tx, me.id, dealId, fields.title, fields.stage, fields.lost_reason);
        return { id: dealId };
      }
      const [{ max }] = await tx`select coalesce(max(position), 0)::float8 as max from deals where stage = ${fields.stage}`;
      const [row] = await tx`insert into deals ${tx({ ...fields, position: (max as number) + 1000 })} returning id`;
      await tx`insert into timeline (company_id, deal_id, user_id, kind, text) values (${fields.company_id},
        ${row.id}, ${me.id}, 'gebeurtenis', ${`Nieuwe ${STAGE_LABEL[fields.stage].toLowerCase()}: ${fields.title}`})`;
      return { id: row.id as string };
    });
  });

export const moveDeal = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z.object({ id, stage, position: z.number().finite(), lost_reason: text(1000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireUser();
    checkReason(data.stage, data.lost_reason);
    const db = await sql();
    return db.begin(async (tx) => {
      const [old] = await tx`select stage, title from deals where id = ${data.id} for update`;
      if (!old) throw new Error("Kans niet gevonden.");
      const changed = old.stage !== data.stage;
      await tx`update deals set stage = ${data.stage}, position = ${data.position},
        lost_reason = ${data.stage === "afgewezen" ? data.lost_reason : null}, updated_at = now(),
        stage_changed_at = ${changed ? tx`now()` : tx`stage_changed_at`} where id = ${data.id}`;
      if (changed) await logStage(tx, me.id, data.id, old.title as string, data.stage, data.lost_reason);
      return { ok: true };
    });
  });

export const deleteDeal = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    const [row] = await db`delete from deals where id = ${data.id} returning company_id, title`;
    if (row)
      await db`insert into timeline (company_id, user_id, kind, text)
        values (${row.company_id}, ${me.id}, 'gebeurtenis', ${`Kans verwijderd: ${row.title}`})`;
    return { ok: true };
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function logStage(tx: any, userId: string, dealId: string, title: string, to: Stage, reason: string | null) {
  const msg = `${title}: naar ${STAGE_LABEL[to]}${to === "afgewezen" && reason ? ` (${reason})` : ""}`;
  await tx`insert into timeline (company_id, deal_id, user_id, kind, text)
    select company_id, id, ${userId}, 'gebeurtenis', ${msg} from deals where id = ${dealId}`;
}

// ---------------------------------------------------------------- tijdlijn

export const addNote = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        company_id: id,
        deal_id: id.nullish().transform((v) => v ?? null),
        text: z.string().trim().min(1).max(10000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    await db`insert into timeline (company_id, deal_id, user_id, kind, text)
      values (${data.company_id}, ${data.deal_id}, ${me.id}, 'notitie', ${data.text})`;
    return { ok: true };
  });

export const deleteNote = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireUser();
    const db = await sql();
    // Alleen eigen notities; gebeurtenissen blijven staan.
    await db`delete from timeline where id = ${data.id} and kind = 'notitie' and user_id = ${me.id}`;
    return { ok: true };
  });
