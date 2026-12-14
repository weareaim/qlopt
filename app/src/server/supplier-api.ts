// API keys and the ERP connection for supplier management (from Jan Posthumus' /api/v1, 0022):
//   POST /api/v1/articles         suppliers, articles and product group links from the ERP
//   GET  /api/v1/delivery-status  may a supplier deliver a product group
// A key belongs to one organisation, is shown once and stored as a sha256 hash. Calls run as the server
// (asSystem) and every query names the key's organisation.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { buildDossier, mayDeliver } from "@/domain/supplier-dossier";
import { auditValidityYears, deliveryRows, type DeliveryRow } from "@/domain/supplier-assurance";
import { applyImportPlan, planImport, rowsFromObjects } from "@/domain/supplier-import";
import type { Tables } from "@/domain/types";
import { asSystem, asUser, type Tx } from "./db";

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Creates a key for the organisation; RLS requires settings.manage. Returns the key once. */
export async function createApiKey(userId: string, organizationId: string, name: string) {
  const prefix = randomBytes(5).toString("hex");
  const key = `qk_${prefix}_${randomBytes(24).toString("base64url")}`;
  const row = await asUser(userId, async (tx) => {
    const [r] = await tx`insert into public.api_keys (organization_id, name, prefix, hash)
      values (${organizationId}, ${name}, ${prefix}, ${hashKey(key)}) returning id, prefix, name, created_at`;
    return r;
  });
  return { id: String(row.id), key };
}

export type ApiCaller = { organizationId: string; keyName: string };

/** The caller of a key in the Authorization header, or null. Updates last_used_at. */
export async function apiCaller(request: Request): Promise<ApiCaller | null> {
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const m = /^qk_([0-9a-f]{10})_[A-Za-z0-9_-]{20,}$/.exec(given);
  if (!m) return null;
  const { braked, counted, HOUR } = await import("./brake");
  // A key may be used 1000 times an hour; after 20 wrong secrets for a prefix it is refused for an hour.
  if (counted("api-fail", m[1], HOUR) >= 20 || braked("api", m[1], 1000, HOUR)) return null;
  return asSystem(async (tx) => {
    const [k] = await tx`select id, organization_id, name, hash from public.api_keys
      where prefix = ${m[1]} and revoked_at is null`;
    if (!k) return null;
    const a = Buffer.from(String(k.hash), "hex");
    const b = Buffer.from(hashKey(given), "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      braked("api-fail", m[1], Infinity, HOUR);
      return null;
    }
    await tx`update public.api_keys set last_used_at = now() where id = ${k.id}`;
    return { organizationId: String(k.organization_id), keyName: String(k.name) };
  });
}

async function rows<T extends keyof Tables>(tx: Tx, table: T, org: string): Promise<Tables[T][]> {
  const r = await tx`select to_jsonb(t) as r from ${tx("public." + table)} t where organization_id = ${org}`;
  return r.map((x) => x.r as Tables[T]);
}

/** Delivery status per supplier and product group, optionally for some supplier numbers. */
export async function deliveryStatusFor(
  tx: Tx,
  org: string,
  today: string,
  refs?: string[],
): Promise<DeliveryRow[]> {
  const [suppliers, docTypes, articles, documents, links, groups, positions] = await Promise.all([
    rows(tx, "suppliers", org),
    rows(tx, "supplier_document_types", org),
    rows(tx, "supplier_articles", org),
    rows(tx, "supplier_documents", org),
    rows(tx, "supplier_product_groups", org),
    rows(tx, "product_groups", org),
    rows(tx, "positions", org),
  ]);
  const wanted = refs?.length ? new Set(refs.map((r) => r.toLowerCase())) : null;
  const list = suppliers
    .filter((s) => !wanted || (s.external_ref && wanted.has(s.external_ref.toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => ({
      id: s.id,
      name: s.name,
      external_ref: s.external_ref ?? null,
      verdict: mayDeliver(s, buildDossier(s, docTypes, articles, documents, today)),
    }));
  return deliveryRows(list, links, groups, articles, auditValidityYears(positions), today);
}

const WRITABLE = new Set(["suppliers", "supplier_articles", "supplier_product_groups"]);

/** Suppliers, articles and links from ERP rows; nothing is written when a row has an error. */
export async function importArticles(org: string, items: Record<string, unknown>[]) {
  return asSystem(async (tx) => {
    const [suppliers, articles, groups, types, links] = await Promise.all([
      rows(tx, "suppliers", org),
      rows(tx, "supplier_articles", org),
      rows(tx, "product_groups", org),
      rows(tx, "supplier_types", org),
      rows(tx, "supplier_product_groups", org),
    ]);
    const { rows: table, mapping } = rowsFromObjects(items);
    const plan = planImport(table, mapping, { suppliers, articles, groups, types, links });
    // planImport counts the header as line 1; API rows count from 1.
    const errors = plan.errors.map((e) => ({ ...e, row: e.row - 1 }));
    if (errors.length) return { written: null, errors };
    const written = await applyImportPlan(plan, types, {
      insert: async (t, row) => {
        if (!WRITABLE.has(t)) throw new Error("Not allowed");
        const [r] =
          await tx`insert into ${tx("public." + t)} ${tx({ ...row, organization_id: org } as never)} returning id`;
        return { id: String(r.id) };
      },
      update: async (t, id, patch) => {
        if (!WRITABLE.has(t)) throw new Error("Not allowed");
        await tx`update ${tx("public." + t)} set ${tx(patch as never)} where id = ${id} and organization_id = ${org}`;
      },
    });
    return { written, errors };
  });
}
