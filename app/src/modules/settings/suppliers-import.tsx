// Setup wizard, step Import: suppliers and articles from an Excel or CSV list (ERP export, supplier overview).
// The file is read in the browser; QA checks which column is what and sees the plan before anything is added.
// Existing suppliers are recognised by number, then by name without legal form; their empty fields are filled.
import * as React from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { useRows } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import {
  IMPORT_TARGETS,
  applyImportPlan,
  guessMapping,
  parseCsv,
  planImport,
  categoryFromColour,
  isRed,
  type ArticleCategory,
  type ImportPlan,
  type Mapping,
} from "@/domain/supplier-import";

const CATEGORY_LABELS: Record<ArticleCategory, string> = {
  chilled: "Chilled or frozen",
  ambient: "Ambient (dry)",
  packaging: "Packaging",
  cleaning: "Cleaning agent",
};

type Table = { name: string; rows: string[][]; fills: (string | null)[][]; fonts: (string | null)[][] };

/** The colour of a row: the first filled cell. */
const rowColour = (fills: (string | null)[] | undefined) => fills?.find((c) => c) ?? null;
import { tr, trn } from "@/lib/i18n";
import { RowList } from "./parts";

export function ImportStep({ editable }: { editable: boolean }) {
  const { repo, actor } = useReadySession();
  const suppliers = useRows("suppliers").data ?? [];
  const articles = useRows("supplier_articles").data ?? [];
  const groups = useRows("product_groups").data ?? [];
  const types = useRows("supplier_types").data ?? [];
  const links = useRows("supplier_product_groups").data ?? [];
  const [table, setTable] = React.useState<Table | null>(null);
  const [colours, setColours] = React.useState<Record<string, ArticleCategory | "">>({});
  const [redIsRisk, setRedIsRisk] = React.useState(true);
  const [mapping, setMapping] = React.useState<Mapping>({});
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      let rows: string[][] = [];
      let fills: (string | null)[][] = [];
      let fonts: (string | null)[][] = [];
      if (/\.xlsx$/i.test(file.name)) {
        const { readXlsx } = await import("@/domain/xlsx");
        const sheets = await readXlsx(await file.arrayBuffer());
        const sheet = sheets.find((s) => s.rows.length > 1);
        rows = sheet?.rows ?? [];
        fills = sheet?.fills ?? [];
        fonts = sheet?.fonts ?? [];
      } else rows = parseCsv(await file.text());
      // The header is the first row with at least two filled cells.
      const start = rows.findIndex((r) => r.filter((c) => String(c ?? "").trim()).length >= 2);
      if (start < 0 || rows.length - start < 2) throw new Error("No rows found in this file.");
      const body = rows.slice(start);
      const bodyFills = fills.slice(start);
      setTable({ name: file.name, rows: body, fills: bodyFills, fonts: fonts.slice(start) });
      // Colour rules: each fill colour of the rows gets a first guess of the category.
      const found = [
        ...new Set(
          bodyFills
            .slice(1)
            .map(rowColour)
            .filter((c): c is string => !!c),
        ),
      ];
      setColours(Object.fromEntries(found.slice(0, 12).map((c) => [c, categoryFromColour(c) ?? ""])));
      setMapping(guessMapping(body[0]));
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : String(e));
    }
  };

  const plan: ImportPlan | null = React.useMemo(
    () =>
      table && (mapping.supplier_ref !== undefined || mapping.supplier_name !== undefined)
        ? planImport(
            table.rows.slice(1),
            mapping,
            { suppliers, articles, groups, types, links },
            {
              category: table.fills.slice(1).map((f) => {
                const c = rowColour(f);
                return c && colours[c] ? colours[c] : undefined;
              }),
              highRisk: redIsRisk ? table.fonts.slice(1).map((f) => (f ?? []).some(isRed)) : undefined,
            },
          )
        : null,
    [table, mapping, suppliers, articles, groups, types, links, colours, redIsRisk],
  );

  const apply = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      await applyImportPlan(plan, types, {
        insert: async (table, row) => (await repo.insert(table, row as never, actor)) as { id: string },
        update: async (table, id, patch) => void (await repo.update(table, id, patch as never, actor)),
      });
      toast.success(
        tr("Imported: {s} new suppliers, {a} articles", {
          s: plan.suppliers.filter((s) => s.isNew).length,
          a: plan.articles.filter((a) => a.changed).length,
        }),
      );
      setTable(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const headers = table?.rows[0] ?? [];
  const newSuppliers = plan?.suppliers.filter((s) => s.isNew).length ?? 0;
  const filled = plan?.suppliers.filter((s) => !s.isNew && Object.keys(s.fill).length).length ?? 0;
  const newArticles = plan?.articles.filter((a) => !a.existingId).length ?? 0;
  const changedArticles = plan?.articles.filter((a) => a.existingId && a.changed).length ?? 0;

  return (
    <Section title={tr("Import suppliers and articles")}>
      <p className="mb-3 text-[14px] text-muted">
        {tr(
          "An Excel (.xlsx) or CSV list with one row per article or per supplier, for example an export from your ERP. Existing suppliers are recognised by number or by name; nothing is removed.",
        )}
      </p>
      {editable ? (
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 py-2 text-[14px] hover:border-primary/50">
          <FileSpreadsheet className="size-4 text-primary" />
          {table ? table.name : tr("Choose a file")}
          <input
            type="file"
            className="hidden"
            accept=".xlsx,.csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              void read(f);
            }}
          />
        </label>
      ) : null}
      {error ? <p className="mt-2 text-[13.5px] text-bad">{error}</p> : null}

      {table ? (
        <>
          <h3 className="mb-2 mt-6 text-[15px] font-semibold">{tr("Which column is what")}</h3>
          <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            {IMPORT_TARGETS.map((t) => (
              <label key={t.key} className="flex items-center justify-between gap-3 text-[14px]">
                <span>{tr(t.label)}</span>
                <NativeSelect
                  className="w-48"
                  value={mapping[t.key] ?? ""}
                  onChange={(e) =>
                    setMapping({
                      ...mapping,
                      [t.key]: e.target.value === "" ? undefined : Number(e.target.value),
                    })
                  }
                >
                  <option value="">{tr("Not in the file")}</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h || tr("Column {n}", { n: i + 1 })}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            ))}
          </div>

          {Object.keys(colours).length || table.fonts.some((f) => (f ?? []).some(isRed)) ? (
            <>
              <h3 className="mb-1 mt-6 text-[15px] font-semibold">{tr("Colours in the list")}</h3>
              <p className="mb-2 text-[13.5px] text-muted">
                {tr("Rows with a background colour can get a category from it. Check the guess per colour.")}
              </p>
              <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                {Object.entries(colours).map(([hex, cat]) => (
                  <label key={hex} className="flex items-center justify-between gap-3 text-[14px]">
                    <span className="flex items-center gap-2">
                      <span className="size-4 rounded border border-line" style={{ background: `#${hex}` }} />
                      <span className="num text-muted">#{hex}</span>
                    </span>
                    <NativeSelect
                      className="w-48"
                      value={cat}
                      onChange={(e) =>
                        setColours({ ...colours, [hex]: e.target.value as ArticleCategory | "" })
                      }
                    >
                      <option value="">{tr("No category")}</option>
                      {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {tr(v)}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                ))}
              </div>
              {table.fonts.some((f) => (f ?? []).some(isRed)) ? (
                <label className="mt-3 flex items-center gap-2 text-[14px]">
                  <input
                    type="checkbox"
                    checked={redIsRisk}
                    onChange={(e) => setRedIsRisk(e.target.checked)}
                  />
                  {tr("Red text marks a high-risk supplier (new suppliers only)")}
                </label>
              ) : null}
            </>
          ) : null}

          {plan ? (
            <>
              <h3 className="mb-2 mt-6 text-[15px] font-semibold">{tr("What will happen")}</h3>
              <RowList>
                <li className="px-4 py-2.5 text-[14px]">
                  {trn(newSuppliers, "{n} new supplier", "{n} new suppliers")}
                  {filled
                    ? ` · ${trn(filled, "{n} existing supplier completed", "{n} existing suppliers completed")}`
                    : ""}
                </li>
                <li className="px-4 py-2.5 text-[14px]">
                  {trn(newArticles, "{n} new article", "{n} new articles")} ·{" "}
                  {trn(changedArticles, "{n} article changed", "{n} articles changed")}
                </li>
                <li className="px-4 py-2.5 text-[14px]">
                  {trn(
                    plan.links.length,
                    "{n} new link to a product group",
                    "{n} new links to product groups",
                  )}
                </li>
              </RowList>
              {plan.errors.length ? (
                <div className="mt-3 rounded-[var(--radius-control)] bg-bad-tint/40 px-3 py-2 text-[13.5px]">
                  <p className="font-medium">
                    {trn(plan.errors.length, "{n} row is skipped:", "{n} rows are skipped:")}
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {plan.errors.slice(0, 20).map((e) => (
                      <li key={`${e.row}${e.message}`}>
                        {tr("Row {n}", { n: e.row })}: {tr(e.message)}
                        {e.detail ? `: ${e.detail}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-4 flex gap-2">
                <Button
                  disabled={
                    busy ||
                    (!newSuppliers && !filled && !newArticles && !changedArticles && !plan.links.length)
                  }
                  onClick={() => void apply()}
                >
                  {busy ? tr("Importing…") : tr("Import")}
                </Button>
                <Button variant="quiet" onClick={() => setTable(null)}>
                  {tr("Cancel")}
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-4 text-[13.5px] text-muted">
              {tr("Choose at least the column with the supplier number or name.")}
            </p>
          )}
        </>
      ) : null}
    </Section>
  );
}
