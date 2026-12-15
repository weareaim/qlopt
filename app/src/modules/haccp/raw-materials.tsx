// Hazard analysis of raw materials: product groups with their hazards and outcome (NVWA Informatieblad 64).
// Content and rules from Jan Posthumus' supplier app (risicoregister); screens follow Qlopt.
import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { Download, FileSpreadsheet, Plus, Upload } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { toast } from "sonner";
import type {
  Hazard,
  HazardCategory,
  HazardControl,
  HazardMethod,
  ProductGroup,
  RiskLevel,
} from "@/domain/types";
import {
  DEFAULT_METHOD,
  HAZARD_CATEGORIES,
  HAZARD_CONTROLS,
  methodProblem,
  planImport,
  rowsFromTable,
  withOutcome,
  type ImportPlan,
  type Method,
  type RegisterRow,
} from "@/domain/hazards";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { isDemoMode } from "@/lib/mode";
import { EmptyState, Loading, NotFound, Page, PageHeader, PageLoading, Section } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill, type Tone } from "@/components/ui/status";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { tr, trn } from "@/lib/i18n";

export const LEVEL: Record<RiskLevel, { label: () => string; tone: Tone }> = {
  low: { label: () => tr("Low"), tone: "good" },
  medium: { label: () => tr("Medium"), tone: "warn" },
  high: { label: () => tr("High"), tone: "bad" },
};
const CATEGORY_LABEL: Record<HazardCategory, () => string> = {
  microbiological: () => tr("Microbiological"),
  chemical: () => tr("Chemical"),
  physical: () => tr("Physical"),
  allergen: () => tr("Allergen"),
};
const CONTROL_LABEL: Record<HazardControl, () => string> = {
  supplier: () => tr("Through the supplier"),
  own_process: () => tr("In our own process"),
  both: () => tr("Supplier and own process"),
};

/** The organisation's method, or the default (3 x 3, secure medium and high). */
export function useMethod(): { method: Method; row: HazardMethod | null } {
  const q = useRows("hazard_methods");
  const row = q.data?.[0] ?? null;
  return { method: row ?? DEFAULT_METHOD, row };
}

const worst = (hs: Hazard[]): RiskLevel | null =>
  hs.some((h) => h.risk_level === "high")
    ? "high"
    : hs.some((h) => h.risk_level === "medium")
      ? "medium"
      : hs.some((h) => h.risk_level === "low")
        ? "low"
        : null;

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export function RawMaterialsPage() {
  const { can } = useReadySession();
  const groupsQ = useRows("product_groups", { order: { column: "name" } });
  const hazards = (useRows("hazards").data ?? []).filter((h) => !h.archived_at);
  const imports = useRows("hazard_imports", { order: { column: "version", ascending: false } }).data ?? [];
  const { method, row } = useMethod();
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState("active");
  const [sheet, setSheet] = React.useState<null | "group" | "method" | "import">(null);
  const groups = groupsQ.data ?? [];
  const shown = groups.filter((g) => (filter === "archived" ? g.archived_at : !g.archived_at));
  const filtered = useFilteredRows(
    shown,
    query,
    React.useCallback(
      (g: ProductGroup) =>
        `${g.code} ${g.name} ${hazards
          .filter((h) => h.product_group_id === g.id)
          .map((h) => h.name)
          .join(" ")}`,
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [hazards.length],
    ),
  );
  const editable = can("haccp.manage");
  const toSecure = hazards.filter(
    (h) => h.relevant && groups.some((g) => g.id === h.product_group_id && !g.archived_at),
  );
  const close = (o: boolean) => !o && setSheet(null);

  return (
    <Page>
      <PageHeader
        back={{ to: "/haccp", label: "HACCP" }}
        title={tr("Hazard analysis of raw materials")}
        description={tr(
          "Per product group the hazards and their outcome. Hazards to secure are controlled through the supplier (NVWA Informatieblad 64).",
        )}
        actions={
          <>
            {hazards.length ? (
              <Button variant="quiet" onClick={() => exportHazards(groups, hazards)}>
                <Download />
                {tr("Download (CSV)")}
              </Button>
            ) : null}
            {editable ? (
              <>
                <Button variant="secondary" onClick={() => setSheet("import")}>
                  <Upload />
                  {tr("Read hazard analysis")}
                </Button>
                <Button onClick={() => setSheet("group")}>
                  <Plus />
                  {tr("Add product group")}
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <DetailLayout
        main={
          <>
            <ListToolbar
              query={query}
              onQuery={setQuery}
              filter={filter}
              onFilter={setFilter}
              filters={[
                { value: "active", label: tr("Active"), count: groups.filter((g) => !g.archived_at).length },
                {
                  value: "archived",
                  label: tr("Archived"),
                  count: groups.filter((g) => g.archived_at).length,
                },
              ]}
            />
            {groupsQ.isLoading ? (
              <Loading />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={FileSpreadsheet}
                title={
                  filter === "archived" ? tr("No archived product groups.") : tr("No product groups yet.")
                }
                text={tr(
                  "Read your hazard analysis of raw materials (Excel, PDF or Word) or add product groups by hand.",
                )}
              />
            ) : (
              <RecordList>
                {filtered.map((g) => {
                  const own = hazards.filter((h) => h.product_group_id === g.id);
                  const w = worst(own);
                  return (
                    <RecordRow
                      key={g.id}
                      to="/haccp/raw-materials/$id"
                      params={{ id: g.id }}
                      reference={g.code}
                      title={g.name}
                      meta={[
                        trn(own.length, "{n} hazard", "{n} hazards"),
                        trn(own.filter((h) => h.relevant).length, "{n} to secure", "{n} to secure"),
                      ].join(" · ")}
                      status={w ? { label: LEVEL[w].label(), tone: LEVEL[w].tone } : undefined}
                    />
                  );
                })}
              </RecordList>
            )}
          </>
        }
        side={
          <>
            <SideBlock title={tr("Method")}>
              <MethodSummary method={method} />
              <p className="mt-3 text-[14px]">
                {trn(
                  toSecure.length,
                  "{n} hazard to secure through the supplier.",
                  "{n} hazards to secure through the supplier.",
                )}
              </p>
              {editable ? (
                <Button variant="secondary" className="mt-3 w-full" onClick={() => setSheet("method")}>
                  {tr("Change method")}
                </Button>
              ) : null}
              {!row ? (
                <p className="mt-2 text-[13px] text-muted">{tr("Default method; not set yet.")}</p>
              ) : null}
            </SideBlock>
            <SideBlock title={tr("Imported analyses")}>
              {imports.length === 0 ? (
                <p className="text-[14px] text-muted">{tr("Nothing imported yet.")}</p>
              ) : (
                <ul className="flex flex-col gap-3 text-[14px]">
                  {imports.slice(0, 8).map((i) => (
                    <li key={i.id}>
                      <p className="font-medium">
                        <span className="num text-muted">v{i.version}</span> {i.file_name}
                      </p>
                      <p className="text-muted">
                        {i.imported_by ?? "-"}, {formatDateTime(i.created_at)}
                      </p>
                      <p className="text-muted">
                        {tr("{new} new, {updated} updated", {
                          new: (i.summary.hazardsNew ?? 0) + (i.summary.groupsNew ?? 0),
                          updated: (i.summary.hazardsUpdated ?? 0) + (i.summary.hazardsRestored ?? 0),
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </SideBlock>
          </>
        }
      />
      <GroupSheet open={sheet === "group"} onOpenChange={close} existing={groups} />
      <MethodSheet open={sheet === "method"} onOpenChange={close} row={row} />
      <ImportSheet open={sheet === "import"} onOpenChange={close} />
    </Page>
  );
}

function MethodSummary({ method: m }: { method: Method }) {
  const cells = Array.from({ length: m.scale }, (_, s) => m.scale - s);
  const level = (l: number, s: number): RiskLevel =>
    l * s >= m.high_from ? "high" : l * s >= m.medium_from ? "medium" : "low";
  const fill: Record<RiskLevel, string> = {
    low: "bg-good-tint text-good",
    medium: "bg-warn-tint text-warn",
    high: "bg-bad-tint text-bad",
  };
  return (
    <div className="text-[14px]">
      <p>
        {tr("Likelihood and severity 1 to {n}. Medium from {m}, high from {h}.", {
          n: m.scale,
          m: m.medium_from,
          h: m.high_from,
        })}
      </p>
      <p className="mt-1 text-muted">
        {tr("Secured through the supplier: {levels}.", {
          levels: m.secure_levels.map((l) => LEVEL[l].label().toLowerCase()).join(", ") || tr("nothing"),
        })}
      </p>
      {m.scale <= 5 ? (
        <div className="mt-3" aria-hidden>
          <div className="flex gap-1">
            <span className="w-14 shrink-0 text-right text-[11.5px] leading-4 text-muted">
              {tr("Severity")}
            </span>
            <div
              className="grid flex-1 gap-1"
              style={{ gridTemplateColumns: `repeat(${m.scale}, minmax(0, 1fr))` }}
            >
              {cells.flatMap((s) =>
                Array.from({ length: m.scale }, (_, i) => i + 1).map((l) => {
                  const lv = level(l, s);
                  return (
                    <span
                      key={`${l}-${s}`}
                      className={cn(
                        "num flex h-7 items-center justify-center rounded-[5px] text-[12px] font-semibold",
                        fill[lv],
                        m.secure_levels.includes(lv) && "ring-1 ring-inset ring-current",
                      )}
                    >
                      {l * s}
                    </span>
                  );
                }),
              )}
            </div>
          </div>
          <p className="mt-1 pl-15 text-center text-[11.5px] text-muted">{tr("Likelihood")}</p>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Product group
// ---------------------------------------------------------------------------

export function ProductGroupPage({ id }: { id: string }) {
  const { can } = useReadySession();
  const q = useRow("product_groups", id);
  const { update } = useTable("product_groups");
  const all = useRows("hazards", { eq: { product_group_id: id } }).data ?? [];
  const groups = useRows("product_groups").data ?? [];
  const { method } = useMethod();
  const [editing, setEditing] = React.useState<Hazard | "new" | null>(null);
  const [editGroup, setEditGroup] = React.useState(false);
  if (q.isLoading) return <PageLoading />;
  const g = q.data;
  if (!g)
    return (
      <NotFound
        what={tr("Product group")}
        back={{ to: "/haccp/raw-materials", label: tr("Hazard analysis of raw materials") }}
      />
    );
  const editable = can("haccp.manage");
  const active = all.filter((h) => !h.archived_at).sort((a, b) => a.name.localeCompare(b.name));
  const archived = all.filter((h) => h.archived_at);
  const toggleArchive = async () => {
    try {
      await update.mutateAsync({
        id: g.id,
        patch: { archived_at: g.archived_at ? null : new Date().toISOString() },
      });
      toast.success(g.archived_at ? tr("Product group restored") : tr("Product group archived"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Page>
      <PageHeader
        back={{ to: "/haccp/raw-materials", label: tr("Hazard analysis of raw materials") }}
        eyebrow={<span className="num">{g.code}</span>}
        title={g.name}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {g.archived_at ? <StatusPill tone="neutral">{tr("Archived")}</StatusPill> : null}
            {editable && !g.archived_at ? (
              <Button onClick={() => setEditing("new")}>
                <Plus />
                {tr("Add hazard")}
              </Button>
            ) : null}
          </div>
        }
      />
      <DetailLayout
        main={
          <>
            {g.description ? <p className="mb-6 max-w-[62ch] text-[15px]">{g.description}</p> : null}
            <Section
              title={tr("Hazards")}
              aside={trn(active.filter((h) => h.relevant).length, "{n} to secure", "{n} to secure")}
            >
              {active.length === 0 ? (
                <EmptyState title={tr("No hazards in this product group yet.")} />
              ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
                  {active.map((h) => (
                    <li key={h.id}>
                      <button
                        type="button"
                        disabled={!editable}
                        onClick={() => setEditing(h)}
                        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors enabled:hover:bg-background md:gap-4 md:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-medium">{h.name}</p>
                          <p className="mt-0.5 truncate text-[13.5px] text-muted">
                            {[
                              CATEGORY_LABEL[h.category](),
                              h.relevant
                                ? CONTROL_LABEL[h.control]()
                                : tr("Not secured through the supplier"),
                            ].join(" · ")}
                          </p>
                        </div>
                        <span className="num hidden w-24 shrink-0 text-[13.5px] text-muted sm:block">
                          {h.risk_source === "score"
                            ? h.risk_raw
                            : h.risk_source === "manual"
                              ? tr("Set by hand")
                              : (h.risk_raw ?? "-")}
                        </span>
                        <span className="w-20 shrink-0 text-right">
                          {h.risk_level ? (
                            <StatusPill tone={LEVEL[h.risk_level].tone}>
                              {LEVEL[h.risk_level].label()}
                            </StatusPill>
                          ) : (
                            <span className="text-[13px] text-faint">{tr("No outcome")}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
            {archived.length ? (
              <Section title={tr("Archived hazards")} aside={`${archived.length}`}>
                <ul className="flex flex-col gap-2 text-[14px]">
                  {archived.map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-3">
                      <span className="text-muted">
                        {h.name}, {tr("archived by {name}", { name: h.archived_by ?? "-" })}
                      </span>
                      {editable ? (
                        <Button variant="quiet" size="sm" onClick={() => setEditing(h)}>
                          {tr("Open")}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}
          </>
        }
        side={
          <>
            <SideBlock title={tr("Product group")}>
              <Facts
                items={[
                  { label: tr("Code"), value: g.code },
                  { label: tr("Hazards"), value: String(active.length) },
                ]}
              />
              {editable ? (
                <div className="mt-4 flex flex-col gap-2">
                  <Button variant="secondary" onClick={() => setEditGroup(true)}>
                    {tr("Edit details")}
                  </Button>
                  <Button
                    variant={g.archived_at ? "secondary" : "danger"}
                    onClick={() => void toggleArchive()}
                  >
                    {g.archived_at ? tr("Restore") : tr("Move to archive")}
                  </Button>
                  {!g.archived_at ? (
                    <p className="text-[13px] text-muted">
                      {tr("Archived groups are no longer asked of suppliers; earlier answers stay readable.")}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </SideBlock>
            <SideBlock title={tr("History")}>
              <AuditTrail table="product_groups" id={g.id} />
            </SideBlock>
          </>
        }
      />
      <HazardSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        groupId={g.id}
        hazard={editing === "new" ? null : editing}
        method={method}
        siblings={active}
      />
      <GroupSheet open={editGroup} onOpenChange={setEditGroup} group={g} existing={groups} />
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------

function GroupSheet({
  open,
  onOpenChange,
  group,
  existing,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  group?: ProductGroup;
  existing: ProductGroup[];
}) {
  const { insert, update } = useTable("product_groups");
  const navigate = useNavigate();
  const [v, setV] = React.useState({ code: "", name: "", description: "" });
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setV({ code: group?.code ?? "", name: group?.name ?? "", description: group?.description ?? "" });
      setError(null);
    }
  }, [open, group]);
  const submit = async () => {
    const code = v.code.trim().toUpperCase();
    if (!code || !v.name.trim()) return setError(tr("Fill in the code and the name."));
    if (existing.some((g) => g.id !== group?.id && g.code.toLowerCase() === code.toLowerCase()))
      return setError(tr("Another product group already has this code."));
    setBusy(true);
    try {
      const patch = { code, name: v.name.trim(), description: v.description.trim() || null };
      if (group) {
        await update.mutateAsync({ id: group.id, patch });
        toast.success(tr("Saved"));
      } else {
        const row = await insert.mutateAsync(patch);
        toast.success(tr("{code} added", { code }));
        void navigate({ to: "/haccp/raw-materials/$id", params: { id: row.id } });
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={group ? tr("Edit product group") : tr("Add product group")}
      description={tr("The code stays fixed: supplier answers refer to it.")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {busy ? tr("Saving…") : tr("Save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field
          label={tr("Code")}
          htmlFor="pg-code"
          required
          hint={tr("Short and fixed, for example PLUIM or KRUID.")}
        >
          <Input
            id="pg-code"
            value={v.code}
            disabled={Boolean(group)}
            onChange={(e) => setV({ ...v, code: e.target.value })}
          />
        </Field>
        <Field label={tr("Name")} htmlFor="pg-name" required>
          <Input id="pg-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label={tr("Description")} htmlFor="pg-desc" error={error ?? undefined}>
          <Textarea
            id="pg-desc"
            rows={3}
            value={v.description}
            onChange={(e) => setV({ ...v, description: e.target.value })}
          />
        </Field>
      </div>
    </Sheet>
  );
}

function HazardSheet({
  open,
  onOpenChange,
  groupId,
  hazard,
  method,
  siblings,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  groupId: string;
  hazard: Hazard | null;
  method: Method;
  siblings: Hazard[];
}) {
  const { insert, update } = useTable("hazards");
  type Draft = Pick<
    Hazard,
    | "name"
    | "category"
    | "likelihood"
    | "severity"
    | "risk_level"
    | "risk_source"
    | "risk_raw"
    | "control"
    | "rationale"
  >;
  const empty: Draft = {
    name: "",
    category: "microbiological",
    likelihood: null,
    severity: null,
    risk_level: null,
    risk_source: "score",
    risk_raw: null,
    control: "supplier",
    rationale: null,
  };
  const [d, setD] = React.useState<Draft>(empty);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setD(
      hazard
        ? {
            name: hazard.name,
            category: hazard.category,
            likelihood: hazard.likelihood,
            severity: hazard.severity,
            risk_level: hazard.risk_level,
            risk_source:
              hazard.risk_source === "manual"
                ? "manual"
                : hazard.risk_source === "outcome"
                  ? "outcome"
                  : "score",
            risk_raw: hazard.risk_source === "score" ? null : hazard.risk_raw,
            control: hazard.control,
            rationale: hazard.rationale,
          }
        : empty,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hazard]);

  const byHand = d.risk_source !== "score";
  const preview = withOutcome({ ...d, risk_raw: byHand ? d.risk_raw : null }, method);
  const scale = Array.from({ length: method.scale }, (_, i) => i + 1);
  const readOnly = Boolean(hazard?.archived_at);

  const save = async (patch: Partial<Hazard>, message: string) => {
    setBusy(true);
    try {
      if (hazard) await update.mutateAsync({ id: hazard.id, patch });
      else await insert.mutateAsync({ product_group_id: groupId, source: "manual", ...patch });
      toast.success(message);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    if (!d.name.trim()) return setError(tr("Fill in the hazard."));
    if (
      siblings.some((h) => h.id !== hazard?.id && h.name.trim().toLowerCase() === d.name.trim().toLowerCase())
    )
      return setError(tr("This product group already has this hazard."));
    if (byHand && !d.risk_level) return setError(tr("Choose the outcome."));
    if (d.risk_source === "manual" && !d.risk_raw?.trim())
      return setError(tr("Give the reason for the outcome."));
    // A switch to "set by hand" needs a new reason: the database refuses the old automatic text.
    const values = withOutcome(
      {
        ...d,
        name: d.name.trim(),
        risk_source: byHand ? "manual" : "score",
        risk_raw: byHand ? d.risk_raw?.trim() : null,
      },
      method,
    );
    void save(values, hazard ? tr("Saved") : tr("Hazard added"));
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={hazard ? hazard.name : tr("Add hazard")}
      description={readOnly ? tr("Archived hazard") : undefined}
      footer={
        readOnly ? (
          <Button disabled={busy} onClick={() => void save({ archived_at: null }, tr("Hazard restored"))}>
            {tr("Restore")}
          </Button>
        ) : (
          <>
            {hazard ? (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void save({ archived_at: new Date().toISOString() }, tr("Hazard archived"))}
              >
                {tr("Move to archive")}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {tr("Cancel")}
            </Button>
            <Button disabled={busy} onClick={submit}>
              {busy ? tr("Saving…") : tr("Save")}
            </Button>
          </>
        )
      }
    >
      <fieldset disabled={readOnly} className="flex flex-col gap-4">
        <Field label={tr("Hazard")} htmlFor="hz-name" required>
          <Input
            id="hz-name"
            value={d.name}
            placeholder={tr("For example: Salmonella")}
            onChange={(e) => setD({ ...d, name: e.target.value })}
          />
        </Field>
        <Field label={tr("Kind")} htmlFor="hz-cat">
          <NativeSelect
            id="hz-cat"
            value={d.category}
            onChange={(e) => setD({ ...d, category: e.target.value as HazardCategory })}
          >
            {HAZARD_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]()}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          {(["likelihood", "severity"] as const).map((k) => (
            <Field key={k} label={k === "likelihood" ? tr("Likelihood") : tr("Severity")} htmlFor={`hz-${k}`}>
              <NativeSelect
                id={`hz-${k}`}
                value={d[k] ?? ""}
                onChange={(e) => setD({ ...d, [k]: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">-</option>
                {scale.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line px-4 py-3">
          <span className="text-[14px]">{tr("Set the outcome by hand")}</span>
          <Switch
            checked={byHand}
            onCheckedChange={(c) =>
              setD({
                ...d,
                risk_source: c ? "manual" : "score",
                risk_level: c ? (d.risk_level ?? preview.risk_level) : null,
                risk_raw: null,
              })
            }
          />
        </div>
        {byHand ? (
          <>
            <Field label={tr("Outcome")} htmlFor="hz-level" required>
              <NativeSelect
                id="hz-level"
                value={d.risk_level ?? ""}
                onChange={(e) => setD({ ...d, risk_level: (e.target.value || null) as RiskLevel | null })}
              >
                <option value="">-</option>
                {(["low", "medium", "high"] as const).map((l) => (
                  <option key={l} value={l}>
                    {LEVEL[l].label()}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={tr("Reason")} htmlFor="hz-raw" required>
              <Input
                id="hz-raw"
                value={d.risk_raw ?? ""}
                placeholder={tr("Why this outcome differs from likelihood x severity")}
                onChange={(e) => setD({ ...d, risk_raw: e.target.value })}
              />
            </Field>
          </>
        ) : null}
        <div className="rounded-[var(--radius-panel)] bg-background px-4 py-3 text-[14px]">
          {preview.risk_level ? (
            <p className="flex flex-wrap items-center gap-2">
              <StatusPill tone={LEVEL[preview.risk_level].tone}>
                {LEVEL[preview.risk_level].label()}
              </StatusPill>
              {preview.relevant
                ? tr("To secure: this hazard is controlled and asked about through the supplier.")
                : tr("Not secured through the supplier with this method.")}
            </p>
          ) : (
            <p className="text-muted">{tr("Choose likelihood and severity to see the outcome.")}</p>
          )}
        </div>
        {preview.relevant ? (
          <Field
            label={tr("Control")}
            htmlFor="hz-control"
            hint={tr("Only hazards controlled through the supplier are asked of suppliers.")}
          >
            <NativeSelect
              id="hz-control"
              value={d.control}
              onChange={(e) => setD({ ...d, control: e.target.value as HazardControl })}
            >
              {HAZARD_CONTROLS.map((c) => (
                <option key={c} value={c}>
                  {CONTROL_LABEL[c]()}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
        <Field
          label={tr("Rationale")}
          htmlFor="hz-rat"
          hint={tr("Source or reason: legislation, RASFF, literature, history.")}
          error={error ?? undefined}
        >
          <Textarea
            id="hz-rat"
            rows={3}
            value={d.rationale ?? ""}
            onChange={(e) => setD({ ...d, rationale: e.target.value || null })}
          />
        </Field>
      </fieldset>
    </Sheet>
  );
}

function MethodSheet({
  open,
  onOpenChange,
  row,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  row: HazardMethod | null;
}) {
  const { insert, update } = useTable("hazard_methods");
  const hazardsTable = useTable("hazards");
  const hazards = useRows("hazards").data ?? [];
  const [m, setM] = React.useState<Method>(DEFAULT_METHOD);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open)
      setM(
        row
          ? {
              scale: row.scale,
              medium_from: row.medium_from,
              high_from: row.high_from,
              secure_levels: row.secure_levels,
            }
          : DEFAULT_METHOD,
      );
  }, [open, row]);
  const problem = methodProblem(m);
  const tooHigh = hazards.filter(
    (h) => !h.archived_at && ((h.likelihood ?? 0) > m.scale || (h.severity ?? 0) > m.scale),
  );
  const changes = hazards.filter((h) => {
    if (h.archived_at) return false;
    const next = withOutcome(h, m);
    return next.risk_level !== h.risk_level || next.relevant !== h.relevant;
  }).length;
  const submit = async () => {
    if (problem || tooHigh.length) return;
    setBusy(true);
    try {
      if (row) await update.mutateAsync({ id: row.id, patch: m });
      else await insert.mutateAsync(m);
      // The database re-applies the method itself; demo mode has no database, so apply it here too.
      if (isDemoMode())
        for (const h of hazards)
          await hazardsTable.update.mutateAsync({ id: h.id, patch: withOutcome(h, m) });
      toast.success(tr("Method saved"));
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const num = (k: "scale" | "medium_from" | "high_from", label: string, hint?: string) => (
    <Field label={label} htmlFor={`m-${k}`} hint={hint}>
      <Input
        id={`m-${k}`}
        type="number"
        min={1}
        value={m[k]}
        onChange={(e) => setM({ ...m, [k]: Number(e.target.value) })}
      />
    </Field>
  );
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Method of the hazard analysis")}
      description={tr("Your own scale and thresholds. The outcome of every hazard follows from them.")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button disabled={busy || Boolean(problem) || tooHigh.length > 0} onClick={() => void submit()}>
            {busy ? tr("Saving…") : tr("Save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {num("scale", tr("Highest value of likelihood and severity"), tr("For example 3, 4 or 5."))}
        <div className="grid grid-cols-2 gap-4">
          {num("medium_from", tr("Medium from score"))}
          {num("high_from", tr("High from score"))}
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-[13.5px] font-semibold">{tr("Secure through the supplier")}</p>
          {(["low", "medium", "high"] as const).map((l) => (
            <label
              key={l}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line px-4 py-2.5"
            >
              <span className="text-[14px]">{LEVEL[l].label()}</span>
              <Switch
                checked={m.secure_levels.includes(l)}
                onCheckedChange={(c) =>
                  setM({
                    ...m,
                    secure_levels: (["low", "medium", "high"] as const).filter((x) =>
                      x === l ? c : m.secure_levels.includes(x),
                    ),
                  })
                }
              />
            </label>
          ))}
        </div>
        {problem ? (
          <p className="text-[13.5px] text-bad">{tr(problem)}</p>
        ) : tooHigh.length ? (
          <p className="text-[13.5px] text-bad">
            {trn(
              tooHigh.length,
              "{n} hazard has a score above this scale. Change it first.",
              "{n} hazards have a score above this scale. Change them first.",
            )}
          </p>
        ) : (
          <>
            <MethodSummary method={m} />
            <p className="text-[13.5px] text-muted">
              {trn(
                changes,
                "This changes the outcome of {n} hazard.",
                "This changes the outcome of {n} hazards.",
              )}
            </p>
          </>
        )}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Reading a hazard analysis
// ---------------------------------------------------------------------------

const ACCEPT = ".xlsx,.pdf,.docx,.png,.jpg,.jpeg";

function ImportSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { repo, me } = useReadySession();
  const groups = useRows("product_groups").data ?? [];
  const hazards = useRows("hazards").data ?? [];
  const { method } = useMethod();
  const groupT = useTable("product_groups");
  const hazardT = useTable("hazards");
  const importT = useTable("hazard_imports");
  const imports = useRows("hazard_imports").data ?? [];
  const [state, setState] = React.useState<
    | { step: "choose" }
    | { step: "reading"; name: string }
    | { step: "plan"; file: { path: string; name: string }; rows: RegisterRow[]; source: string }
    | { step: "saving"; done: number; total: number }
  >({ step: "choose" });
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setState({ step: "choose" });
      setError(null);
    }
  }, [open]);

  const plan: ImportPlan | null =
    state.step === "plan" ? planImport(state.rows, groups, hazards, method) : null;

  const read = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setState({ step: "reading", name: file.name });
    try {
      const path = await repo.uploadFile("hazard-analysis", file);
      let rows: RegisterRow[] | null = null;
      let source = "";
      if (/\.xlsx$/i.test(file.name)) {
        const { readXlsx } = await import("@/domain/xlsx");
        for (const sheet of await readXlsx(await file.arrayBuffer())) {
          rows = rowsFromTable(sheet.rows);
          if (rows) {
            source = tr("Sheet {name}", { name: sheet.name });
            break;
          }
        }
        if (!rows)
          throw new Error(
            tr('No columns "Product group" (or "Raw material") and "Hazard" found in this file.'),
          );
      } else {
        if (isDemoMode())
          throw new Error(
            tr("Reading PDF and Word files with AI is not available in the demo. Use an Excel file."),
          );
        const res = await fetch("/api/hazard-import", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ path }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          matches?: boolean;
          reason?: string;
          documentType?: string;
          lines?: {
            group_code: string | null;
            group: string;
            hazard: string;
            category: string | null;
            likelihood: number | null;
            severity: number | null;
            risk: string | null;
            notes: string | null;
          }[];
        };
        if (!res.ok) throw new Error(tr(body.error ?? "The document could not be read. Try again."));
        if (!body.matches || !body.lines?.length)
          throw new Error(
            tr("This does not look like a hazard analysis of raw materials. {reason}", {
              reason: body.reason ?? "",
            }),
          );
        rows = body.lines.map((l) => ({
          groupCode: l.group_code,
          groupName: l.group,
          hazard: l.hazard,
          category: l.category,
          likelihood: l.likelihood,
          severity: l.severity,
          riskText: l.risk,
          notes: l.notes,
        }));
        source = tr("Read with AI: {kind}", { kind: body.documentType ?? "" });
      }
      setState({ step: "plan", file: { path, name: file.name }, rows, source });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setState({ step: "choose" });
    }
  };

  const apply = async () => {
    if (state.step !== "plan" || !plan) return;
    const file = state.file;
    const total = plan.groups.length + plan.hazards.length + 1;
    let done = 0;
    setState({ step: "saving", done, total });
    const tick = () => setState({ step: "saving", done: ++done, total });
    try {
      const ids = new Map<string, string>();
      for (const g of plan.groups) {
        if (g.existing) {
          if (g.existing.archived_at)
            await groupT.update.mutateAsync({ id: g.existing.id, patch: { archived_at: null } });
          ids.set(g.key, g.existing.id);
        } else {
          const row = await groupT.insert.mutateAsync({ code: g.code, name: g.name });
          ids.set(g.key, row.id);
        }
        tick();
      }
      for (const h of plan.hazards) {
        const values = withOutcome({ ...h.existing, ...h.values }, method);
        if (h.existing) {
          const { id: _id, organization_id: _o, created_at: _c, updated_at: _u, ...rest } = values as Hazard;
          void _id;
          void _o;
          void _c;
          void _u;
          await hazardT.update.mutateAsync({ id: h.existing.id, patch: rest });
        } else await hazardT.insert.mutateAsync({ ...values, product_group_id: ids.get(h.groupKey)! });
        tick();
      }
      await importT.insert.mutateAsync({
        file_path: file.path,
        file_name: file.name,
        summary: plan.summary,
        imported_by: me?.full_name ?? null,
        // The database numbers the version itself; demo mode has no database.
        version: Math.max(0, ...imports.map((i) => i.version)) + 1,
      });
      tick();
      toast.success(tr("Hazard analysis read into the register"));
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setState({ step: "choose" });
    }
  };

  const s = plan?.summary;
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => state.step !== "saving" && onOpenChange(o)}
      wide
      title={tr("Read hazard analysis")}
      description={tr(
        "Excel is read directly; PDF, Word and photos with AI. You first see a proposal; nothing is removed.",
      )}
      footer={
        state.step === "plan" ? (
          <>
            <Button variant="secondary" onClick={() => setState({ step: "choose" })}>
              {tr("Other file")}
            </Button>
            <Button onClick={() => void apply()}>{tr("Read into the register")}</Button>
          </>
        ) : undefined
      }
    >
      {state.step === "choose" ? (
        <div className="flex flex-col gap-4">
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-line-strong px-6 py-10 text-center hover:border-primary/50">
            <Upload className="size-6 text-primary" />
            <span className="text-[15px] font-medium">
              {tr("Choose the hazard analysis of raw materials")}
            </span>
            <span className="text-[13.5px] text-muted">
              {tr("Excel (.xlsx), PDF, Word or a photo of the table")}
            </span>
            <input
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => void read(e.target.files?.[0])}
            />
          </label>
          <p className="text-[13.5px] text-muted">
            {tr(
              "Excel: one line per hazard with the columns Product group (or Raw material) and Hazard; optional Code, Kind, Likelihood, Severity, Risk and Rationale. An empty product group means the same as the line above.",
            )}
          </p>
          {error ? <p className="text-[14px] text-bad">{error}</p> : null}
        </div>
      ) : state.step === "reading" ? (
        <p className="py-10 text-center text-[14px] text-muted">
          {tr("Reading {name}…", { name: state.name })}
        </p>
      ) : state.step === "saving" ? (
        <p className="py-10 text-center text-[14px] text-muted">
          {tr("Saving {done} of {total}…", { done: state.done, total: state.total })}
        </p>
      ) : plan && s ? (
        <div className="flex flex-col gap-5">
          <p className="text-[14px] text-muted">
            {state.file.name} · {state.source}
          </p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[14px] sm:grid-cols-3">
            {[
              [tr("New product groups"), s.groupsNew],
              [tr("Existing product groups"), s.groupsMatched],
              [tr("New hazards"), s.hazardsNew],
              [tr("Updated hazards"), s.hazardsUpdated],
              [tr("Restored hazards"), s.hazardsRestored],
              [tr("To secure"), s.toSecure],
            ].map(([label, n]) => (
              <div key={String(label)}>
                <dt className="text-muted">{label}</dt>
                <dd className="num text-[17px] font-semibold">{n}</dd>
              </div>
            ))}
          </dl>
          <p className="flex flex-wrap gap-2 text-[13.5px]">
            <StatusPill tone="bad">
              {tr("High")} {s.high}
            </StatusPill>
            <StatusPill tone="warn">
              {tr("Medium")} {s.medium}
            </StatusPill>
            <StatusPill tone="good">
              {tr("Low")} {s.low}
            </StatusPill>
            {s.unknown ? (
              <StatusPill tone="neutral">
                {tr("No outcome")} {s.unknown}
              </StatusPill>
            ) : null}
          </p>
          {s.outOfScale ? (
            <p className="text-[13.5px] text-warn">
              {trn(
                s.outOfScale,
                "{n} line has a likelihood or severity above your scale ({scale}): only its risk class is used. Check the method.",
                "{n} lines have a likelihood or severity above your scale ({scale}): only their risk class is used. Check the method.",
                { scale: method.scale },
              )}
            </p>
          ) : null}
          {s.keptManual ? (
            <p className="text-[13.5px] text-muted">
              {trn(
                s.keptManual,
                "{n} outcome set by hand stays as it is.",
                "{n} outcomes set by hand stay as they are.",
              )}
            </p>
          ) : null}
          <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line">
            <table className="w-full text-[13.5px]">
              <thead className="bg-background text-left text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">{tr("Product group")}</th>
                  <th className="px-3 py-2 font-medium">{tr("Hazard")}</th>
                  <th className="px-3 py-2 font-medium">{tr("Outcome")}</th>
                  <th className="px-3 py-2 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {plan.hazards.slice(0, 200).map((h, i) => {
                  const g = plan.groups.find((x) => x.key === h.groupKey)!;
                  return (
                    <tr key={i}>
                      <td className="px-3 py-2">
                        <span className="num text-muted">{g.code}</span> {g.name}
                      </td>
                      <td className="px-3 py-2">{h.existing?.name ?? h.values.name}</td>
                      <td className="px-3 py-2">
                        {h.level ? (
                          <StatusPill tone={LEVEL[h.level].tone}>{LEVEL[h.level].label()}</StatusPill>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted">
                        {!h.existing ? tr("new") : h.existing.archived_at ? tr("restored") : tr("updated")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {plan.hazards.length > 200 ? (
            <p className="text-[13px] text-muted">
              {tr("First 200 of {n} lines shown.", { n: plan.hazards.length })}
            </p>
          ) : null}
          {plan.notInSource.length ? (
            <div>
              <p className="text-[14px] font-semibold">{tr("In the register but not in this file")}</p>
              <p className="text-[13.5px] text-muted">
                {tr("These stay as they are. Archive them yourself if they no longer apply.")}
              </p>
              <ul className="mt-1 list-disc pl-5 text-[13.5px]">
                {plan.notInSource.slice(0, 30).map((x, i) => (
                  <li key={i}>
                    {x.group}: {x.hazard}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {error ? <p className="text-[14px] text-bad">{error}</p> : null}
        </div>
      ) : null}
    </Sheet>
  );
}

/** One row per hazard with its outcome, to share or to read in again (from Jan Posthumus' export). */
function exportHazards(groups: ProductGroup[], hazards: Hazard[]) {
  const live = groups.filter((g) => !g.archived_at).sort((a, b) => a.code.localeCompare(b.code));
  downloadCsv(
    `hazard-analysis-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      "product_group_code",
      "product_group",
      "hazard",
      "category",
      "likelihood",
      "severity",
      "risk_level",
      "to_secure",
      "control",
      "rationale",
    ],
    live.flatMap((g) =>
      hazards
        .filter((h) => h.product_group_id === g.id && !h.archived_at)
        .map((h) => [
          g.code,
          g.name,
          h.name,
          h.category,
          h.likelihood,
          h.severity,
          h.risk_level,
          h.relevant,
          h.control,
          h.rationale,
        ]),
    ),
  );
}
