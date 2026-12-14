// Guards the Dutch translation: every text the app can show must have a Dutch entry.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { NL } from "./nl";
import { trIn } from "./index";
import { AUTONOMY_LABELS, NEVER_AUTONOMOUS, RULES } from "@/agent/rules";
import { DEFAULT_ROLES, PERMISSION_LABELS } from "@/domain/permissions";
import { buildSeed } from "@/data/seed";
import { APP_TAGLINE } from "@/app/brand";
import { ACCOUNT_MESSAGES } from "@/app/accounts";
import { DEFAULT_CATEGORIES } from "@/domain/document-categories";
import { templateTexts } from "@/domain/machine-validation";
import { DEFAULT_METHOD, methodProblem } from "@/domain/hazards";
import { supplierTemplateTexts } from "@/domain/templates/suppliers";
import { positionTexts } from "@/domain/templates/positions";
import { listeriaTexts } from "@/domain/listeria";
import { assuranceTexts } from "@/domain/supplier-assurance";
import { IMPORT_ERRORS, IMPORT_TARGETS } from "@/domain/supplier-import";

const SRC = path.resolve(__dirname, "../..");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.ts$|routeTree\.gen\.ts$/.test(e.name) ? [p] : [];
  });
}

/** Literal first arguments of tr/T/trIn and both forms of trn/trnIn. */
function staticKeys(): Set<string> {
  const keys = new Set<string>();
  // A literal, or the literal branches of a ternary such as tr(done ? "Done" : "Open").
  const lits = (n?: ts.Node): string[] => {
    if (!n) return [];
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
    if (ts.isParenthesizedExpression(n)) return lits(n.expression);
    if (ts.isConditionalExpression(n)) return [...lits(n.whenTrue), ...lits(n.whenFalse)];
    return [];
  };
  for (const file of sourceFiles(SRC)) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const walk = (n: ts.Node) => {
      if (ts.isCallExpression(n)) {
        const name = n.expression.getText(sf);
        const at = { tr: [0], T: [0], trIn: [1], trn: [1, 2], trnIn: [2, 3] }[name];
        for (const i of at ?? []) for (const k of lits(n.arguments[i])) keys.add(k);
      }
      ts.forEachChild(n, walk);
    };
    walk(sf);
  }
  return keys;
}

/** Texts held in data or constants and translated where shown. */
function dynamicKeys(): Set<string> {
  const seed = buildSeed();
  const nouns = [
    "finding",
    "new finding",
    "step",
    "action",
    "complaint",
    "lab result",
    "deviation",
    "point",
    "calibration",
    "supplier certificate",
    "overdue action",
    "overdue calibration",
    "expired certificate",
    "expiring certificate",
  ];
  const sqlLists = fs
    .readFileSync(path.resolve(SRC, "../db/migrations/0001_baseline.sql"), "utf8")
    .matchAll(
      /\('(?:complaint_category|hold_reason|equipment_type|sample_type|activity_type|department|supplier_kind)', '([^']+)'/g,
    );
  return new Set([
    ...RULES.flatMap((r) => [r.name, r.description, r.area, ...Object.values(r.paramLabels ?? {})]),
    ...NEVER_AUTONOMOUS,
    ...Object.values(ACCOUNT_MESSAGES),
    ...DEFAULT_CATEGORIES.flatMap((c) => [c.name, c.description]),
    ...Object.values(AUTONOMY_LABELS).flatMap((a) => [a.name, a.text]),
    ...Object.values(PERMISSION_LABELS),
    ...templateTexts(),
    ...supplierTemplateTexts(),
    ...positionTexts(),
    ...listeriaTexts(),
    ...assuranceTexts(),
    ...IMPORT_ERRORS,
    ...IMPORT_TARGETS.map((t) => t.label),
    // Why a supplier may not deliver (src/domain/supplier-dossier.ts mayDeliver), shown through tr().
    ...[
      "Supplier is inactive",
      "Supplier is blocked",
      "Approved under conditions without a recorded reason",
      "Required documents missing, expired or rejected",
    ],
    // Reasons a hazard method is refused, shown through tr().
    ...[
      { ...DEFAULT_METHOD, scale: 1 },
      { ...DEFAULT_METHOD, medium_from: 0 },
      { ...DEFAULT_METHOD, high_from: 2 },
      { ...DEFAULT_METHOD, high_from: 10 },
    ].map((m) => methodProblem(m)!),
    ...DEFAULT_ROLES.map((r) => r.name),
    ...seed.list_items.map((i) => i.label),
    ...[...sqlLists].map((m) => m[1]),
    ...nouns.flatMap((n) => [`{n} ${n}`, `{n} ${n}s`]),
    ...["Management system", "HACCP", "Procedures", "Work instructions"],
    ...["Agenda", "Month", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    ...["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"],
    ...["Status", "Owner", "Due date", "Root cause", "Action taken", "Preventive action", "Handler"],
    ...["Decision", "Reason", "Calibration result", "Certificate"],
    ...["Place on hold", "Open action", "Approve message", "Schedule task", "Accept"],
    ...["approved", "conditional", "blocked", "low", "medium", "high"],
    ...[
      APP_TAGLINE,
      "Document review",
      "Calibration",
      "Supplier review",
      "Quality agent",
      "Organic",
      "Logistics",
      "Ingredient",
      "Other",
    ],
    ...["Draft", "Open", "In review", "Closed", "New", "Investigating", "On hold", "Under review"],
    ...["Released", "Rejected", "Destroyed", "Planned", "Done", "Skipped", "Approved", "Superseded"],
    ...[
      "Production planning app",
      "Laboratory portal",
      "Email",
      "AI provider",
      "Planning",
      "Lab",
      "Messages",
    ],
  ]);
}

describe("Dutch translation", () => {
  it("covers every text in the app", () => {
    const all = new Set([...staticKeys(), ...dynamicKeys()]);
    const missing = [...all].filter((k) => !(k in NL)).sort();
    // DUMP_I18N=path writes the missing keys as JSON, as a starting point for new translations.
    if (process.env.DUMP_I18N) fs.writeFileSync(process.env.DUMP_I18N, JSON.stringify(missing, null, 1));
    expect(missing).toEqual([]);
  });

  it("keeps every placeholder", () => {
    const broken = Object.entries(NL).filter(([en, nl]) => {
      const names = (s: string) =>
        [...s.matchAll(/\{(\w+)\}/g)]
          .map((m) => m[1])
          .sort()
          .join(",");
      return names(en) !== names(nl);
    });
    expect(broken).toEqual([]);
  });

  it("fills placeholders", () => {
    expect(trIn("nl", "Due in {n} days", { n: 3 })).toBe("Over 3 dagen");
    expect(trIn("en", "Due in {n} days", { n: 3 })).toBe("Due in 3 days");
  });
});
