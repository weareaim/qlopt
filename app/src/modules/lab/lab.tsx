import { Link } from "@tanstack/react-router";
import { useOpenForDocument } from "@/app/ai-forms";
import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import type { Hold, LabResult, LabResultValue, LimitParameter, LimitSet } from "@/domain/types";
import { LAB_STATUS } from "@/domain/status";
import { useListOptions, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import {
  Page,
  PageHeader,
  Section,
  EmptyState,
  Loading,
  NotFound,
  Panel,
  PageLoading,
} from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusDot, StatusPill, type Tone } from "@/components/ui/status";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NewActionSheet } from "@/modules/actions/actions";
import { describeLimit, evaluateResults, overallVerdict, parseLabValue, type Verdict } from "@/agent/lab";
import { formatDate, formatShortDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useBatchLookup, useBatchSuggestions, useProductSuggestions } from "@/app/smart";
import { useSuggestions } from "@/app/data";
import { tr } from "@/lib/i18n";

const VERDICT: Record<Verdict, { label: string; tone: Tone }> = {
  pass: {
    get label() {
      return tr("Within");
    },
    tone: "good",
  },
  fail: {
    get label() {
      return tr("Above limit");
    },
    tone: "bad",
  },
  unknown: {
    get label() {
      return tr("Check");
    },
    tone: "warn",
  },
};

const OVERALL: Record<Verdict, { label: string; tone: Tone }> = {
  pass: {
    get label() {
      return tr("All parameters within specification");
    },
    tone: "good",
  },
  fail: {
    get label() {
      return tr("One or more parameters out of specification");
    },
    tone: "bad",
  },
  unknown: {
    get label() {
      return tr("Not all parameters can be judged yet");
    },
    tone: "warn",
  },
};

export function LabPage() {
  const { can } = useReadySession();
  const rows = useRows("lab_results", { order: { column: "sampled_on", ascending: false } });
  const sets = useRows("limit_sets", { order: { column: "name" } });
  const [tab, setTab] = React.useState("results");
  const [filter, setFilter] = React.useState("pending");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  useOpenForDocument("lab.sample", () => setCreating(true));
  const all = rows.data ?? [];

  const groups: Record<string, (r: LabResult) => boolean> = {
    pending: (r) => r.status === "pending",
    out_of_spec: (r) => r.status === "out_of_spec",
    within_spec: (r) => r.status === "within_spec",
    all: () => true,
  };
  const filtered = useFilteredRows(
    all.filter(groups[filter]),
    query,
    React.useCallback(
      (r: LabResult) => `${r.number} ${r.product} ${r.batch ?? ""} ${r.sample_type} ${r.laboratory ?? ""}`,
      [],
    ),
  );

  return (
    <Page>
      <PageHeader
        title={tr("Lab results")}
        description={tr("Samples sent to the laboratory, judged by the agreed specifications.")}
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("Register sample")}
            </Button>
          ) : null
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="results">{tr("Results")}</TabsTrigger>
          <TabsTrigger value="specs">{tr("Specifications")}</TabsTrigger>
        </TabsList>
        <TabsContent value="results">
          <ListToolbar
            query={query}
            onQuery={setQuery}
            filter={filter}
            onFilter={setFilter}
            filters={[
              { value: "pending", label: tr("To evaluate"), count: all.filter(groups.pending).length },
              {
                value: "out_of_spec",
                label: tr("Out of spec"),
                count: all.filter(groups.out_of_spec).length,
              },
              { value: "within_spec", label: tr("Within spec") },
              { value: "all", label: tr("All") },
            ]}
            placeholder={tr("Search lab results")}
          />
          {rows.isLoading ? (
            <Loading />
          ) : filtered.length ? (
            <RecordList>
              {filtered.map((r) => (
                <RecordRow
                  key={r.id}
                  to="/lab/$id"
                  params={{ id: r.id }}
                  reference={r.number}
                  title={r.product}
                  meta={[
                    tr(r.sample_type),
                    r.batch,
                    tr("Sampled {date}", { date: formatDate(r.sampled_on) }),
                    r.laboratory,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  status={LAB_STATUS[r.status]}
                  tone={r.status === "out_of_spec" ? "bad" : undefined}
                />
              ))}
            </RecordList>
          ) : (
            <EmptyState
              title={tr("No lab results here")}
              text={tr(
                "Register a sample when it goes to the laboratory, then enter the results when they come back.",
              )}
            />
          )}
        </TabsContent>
        <TabsContent value="specs">
          <Specifications sets={sets.data ?? []} loading={sets.isLoading} />
        </TabsContent>
      </Tabs>
      <RegisterSampleSheet open={creating} onOpenChange={setCreating} sets={sets.data ?? []} />
    </Page>
  );
}

function Specifications({ sets, loading }: { sets: LimitSet[]; loading: boolean }) {
  if (loading) return <PageLoading />;
  if (!sets.length)
    return (
      <EmptyState title={tr("No specifications yet")} text={tr("Limit sets are managed in Settings.")} />
    );
  return (
    <div className="flex flex-col gap-6">
      <p className="text-[14px] text-muted">
        {tr("Limit sets used to judge results. Changes are made in Settings.")}
      </p>
      {sets.map((s) => (
        <Section key={s.id} title={s.name} aside={tr(s.sample_type)}>
          <Panel>
            <ul className="divide-y divide-line">
              {s.parameters.map((p) => (
                <li key={p.parameter} className="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
                  <span className="text-[15px]">{p.parameter}</span>
                  <span className="num shrink-0 text-right text-[14px] text-muted">
                    {describeLimit(p, tr)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </Section>
      ))}
    </div>
  );
}

function RegisterSampleSheet({
  open,
  onOpenChange,
  sets,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sets: LimitSet[];
}) {
  const sampleTypes = useListOptions("sample_type");
  const { insert } = useTable("lab_results");
  const navigate = useNavigate();
  const earlier = useRows("lab_results", { order: { column: "sampled_on", ascending: false } }).data ?? [];
  const products = useProductSuggestions();
  const batches = useBatchSuggestions();
  const labs = useSuggestions(["lab_results", "laboratory"]);
  const lookup = useBatchLookup();
  const fields: FieldDef[] = [
    {
      name: "product",
      label: tr("Product or sample point"),
      type: "text",
      required: true,
      suggestions: products,
      hint: tr("A product sampled before brings its sample type, laboratory and specification."),
    },
    { name: "sample_type", label: tr("Sample type"), type: "select", options: sampleTypes, required: true },
    { name: "batch", label: tr("Batch"), type: "text", suggestions: batches },
    { name: "sampled_on", label: tr("Sampled on"), type: "date", required: true },
    { name: "laboratory", label: tr("Laboratory"), type: "text", suggestions: labs },
    {
      name: "limit_set_id",
      label: tr("Specification"),
      type: "select",
      options: sets.map((s) => ({ value: s.id, label: s.name })),
      required: true,
      hint: tr("The parameters of this limit set are added to the result."),
    },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Register sample")}
      fields={fields}
      initial={{ sampled_on: today(), laboratory: labs[0] ?? null }}
      derive={(v, changed) => {
        if (changed === "product" && typeof v.product === "string") {
          // The last sample of the same product tells what kind of sample it is and where it goes.
          const last = earlier.find(
            (r) => r.product.toLowerCase() === String(v.product).trim().toLowerCase(),
          );
          if (!last) return null;
          return {
            sample_type: last.sample_type,
            ...(last.laboratory ? { laboratory: last.laboratory } : {}),
            ...(last.limit_set_id && sets.some((s) => s.id === last.limit_set_id)
              ? { limit_set_id: last.limit_set_id }
              : {}),
          };
        }
        if (changed === "batch" && !v.product) {
          const info = lookup(v.batch);
          return info ? { product: info.item } : null;
        }
        return null;
      }}
      submitLabel={tr("Register sample")}
      upload={{
        form: "lab.sample",
        table: "lab_results",
        profile: {
          entity:
            "a sample sent to a laboratory: product or sample point, sample type, batch, sampling date, laboratory and the specification it is judged by",
          accepts: [
            "laboratory analysis report",
            "certificate of analysis",
            "sampling form",
            "sample submission form",
          ],
          instructions:
            "sampled_on is the sampling date, not the report date. For the specification, pick the limit set whose name matches the product or sample type; null when unsure.",
        },
      }}
      onSubmit={async (v) => {
        const set = sets.find((s) => s.id === v.limit_set_id);
        const results: LabResultValue[] = (set?.parameters ?? []).map((p) => ({
          parameter: p.parameter,
          value: "",
        }));
        const row = await insert.mutateAsync({
          ...(v as Partial<LabResult>),
          supplier_id: null,
          received_on: null,
          results,
          status: "pending",
          evaluated_by: null,
          note: null,
        });
        toast.success(tr("{number} registered", { number: row.number }));
        void navigate({ to: "/lab/$id", params: { id: row.id } });
        return row;
      }}
    />
  );
}

export function LabDetailPage({ id }: { id: string }) {
  const { me, can } = useReadySession();
  const q = useRow("lab_results", id);
  const sets = useRows("limit_sets");
  const sameProduct = useRows("lab_results", { order: { column: "sampled_on", ascending: true } });
  const { update } = useTable("lab_results");
  const holds = useTable("holds");
  const allHolds = useRows("holds").data ?? [];
  const navigate = useNavigate();
  const [values, setValues] = React.useState<LabResultValue[]>([]);
  const [acting, setActing] = React.useState(false);
  const r = q.data;

  React.useEffect(() => {
    if (r) setValues(r.results.map((x) => ({ ...x })));
  }, [r?.id, r?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <PageLoading />;
  if (!r) return <NotFound what={tr("Lab result")} back={{ to: "/lab", label: tr("Lab results") }} />;

  const set = (sets.data ?? []).find((s) => s.id === r.limit_set_id) ?? null;
  const limits = set?.parameters ?? [];
  const editable = r.status === "pending" && can("records.edit");
  const checks = evaluateResults(values, limits);
  const verdict = overallVerdict(checks);
  const dirty = values.some((v, i) => v.value !== r.results[i]?.value);
  const allFilled = values.length > 0 && values.every((v) => v.value.trim());
  const canEvaluate = r.status === "pending" && can("lab.evaluate");
  const history = (sameProduct.data ?? [])
    .filter((x) => x.product === r.product && x.sampled_on <= r.sampled_on)
    .slice(-6);

  const save = async (patch: Partial<LabResult>, message: string) => {
    await update.mutateAsync({ id: r.id, patch });
    toast.success(message);
  };

  const placeOnHold = async () => {
    const failed = checks.filter((c) => c.verdict === "fail").map((c) => c.parameter);
    const row = await holds.insert.mutateAsync({
      item: r.product,
      item_kind: r.sample_type === "Raw material" ? "raw_material" : "finished",
      batch: r.batch ?? "",
      quantity: null,
      unit: null,
      location: null,
      reason: tr("Lab result {number} out of specification: {parameters}", {
        number: r.number,
        parameters: failed.join(", "),
      }),
      source_type: "lab_results",
      source_id: r.id,
      source_label: r.number,
      status: "on_hold",
      created_by_agent: false,
    } as Partial<Hold>);
    toast.success(tr("{number} placed on hold", { number: row.number }));
    void navigate({ to: "/holds/$id", params: { id: row.id } });
  };

  const failedNames = checks.filter((c) => c.verdict === "fail").map((c) => c.parameter);

  return (
    <Page>
      <PageHeader
        back={{ to: "/lab", label: tr("Lab results") }}
        eyebrow={<span className="num">{r.number}</span>}
        title={r.product}
        actions={<StatusPill tone={LAB_STATUS[r.status].tone}>{LAB_STATUS[r.status].label}</StatusPill>}
      />
      <DetailLayout
        main={
          <>
            <Section>
              <Facts
                items={[
                  { label: tr("Sample type"), value: tr(r.sample_type) },
                  { label: tr("Batch"), value: r.batch ?? "-" },
                  { label: tr("Sampled"), value: formatDate(r.sampled_on) },
                  { label: tr("Received by lab"), value: formatDate(r.received_on) },
                  { label: tr("Laboratory"), value: r.laboratory ?? "-" },
                  { label: tr("Specification"), value: set?.name ?? "-" },
                  ...(r.evaluated_by ? [{ label: tr("Evaluated by"), value: r.evaluated_by }] : []),
                  ...(r.note ? [{ label: tr("Note"), value: r.note, wide: true }] : []),
                ]}
              />
            </Section>
            <Section
              title={tr("Results")}
              aside={editable ? tr("Enter values as reported, such as <10 or 4.2x10^3") : undefined}
            >
              <ResultsTable
                rows={checks}
                editable={editable}
                onChange={(i, value) => setValues((p) => p.map((x, j) => (j === i ? { ...x, value } : x)))}
              />
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 text-[14px]">
                  <StatusDot tone={OVERALL[verdict].tone} />
                  {OVERALL[verdict].label}
                </span>
                {editable ? (
                  <Button
                    variant="secondary"
                    className="ml-auto"
                    disabled={!dirty}
                    onClick={() => save({ results: values }, tr("Results saved"))}
                  >
                    {tr("Save results")}
                  </Button>
                ) : null}
              </div>
            </Section>
            <Section
              title={tr("Trend")}
              aside={
                history.length > 1 ? tr("Last {n} results of this product", { n: history.length }) : undefined
              }
            >
              <Trend history={history} limits={limits} currentId={r.id} />
            </Section>
          </>
        }
        side={
          <>
            {r.status === "pending" ? (
              <SideBlock title={tr("Evaluation")}>
                {canEvaluate ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-[14px]">
                      {allFilled
                        ? tr("Compare the values with the specification and confirm the outcome.")
                        : tr("Enter all values before evaluating.")}
                    </p>
                    {dirty ? (
                      <p className="text-[13px] text-muted">
                        {tr("Unsaved values are saved with your decision.")}
                      </p>
                    ) : null}
                    <Button
                      variant={verdict === "fail" ? "secondary" : "primary"}
                      disabled={!allFilled || verdict === "fail"}
                      onClick={() =>
                        save(
                          { results: values, status: "within_spec", evaluated_by: me.full_name },
                          tr("{number} confirmed within specification", { number: r.number }),
                        )
                      }
                    >
                      {tr("Confirm within specification")}
                    </Button>
                    <Button
                      variant={verdict === "fail" ? "primary" : "secondary"}
                      disabled={!allFilled}
                      onClick={() =>
                        save(
                          { results: values, status: "out_of_spec", evaluated_by: me.full_name },
                          tr("{number} confirmed out of specification", { number: r.number }),
                        )
                      }
                    >
                      {tr("Confirm out of specification")}
                    </Button>
                  </div>
                ) : (
                  <p className="text-[14px] text-muted">{tr("Waiting for evaluation by quality.")}</p>
                )}
              </SideBlock>
            ) : (
              <SideBlock title={tr("Evaluation")}>
                <p className="text-[14px]">
                  {LAB_STATUS[r.status].label}
                  <br />
                  <span className="text-muted">
                    {tr("Confirmed by")} {r.evaluated_by ?? "-"}
                  </span>
                </p>
              </SideBlock>
            )}
            {verdict === "fail" && can("records.edit") ? (
              <SideBlock title={tr("Follow-up")}>
                <div className="flex flex-col gap-3">
                  <p className="text-[14px]">
                    {tr("Out of specification:")} {failedNames.join(", ")}.
                  </p>
                  {(() => {
                    const existing = allHolds.find(
                      (h) =>
                        h.source_id === r.id ||
                        (h.batch === r.batch && (h.status === "on_hold" || h.status === "under_review")),
                    );
                    if (existing)
                      return (
                        <Link
                          to="/holds/$id"
                          params={{ id: existing.id }}
                          className="text-[14px] text-primary hover:underline"
                        >
                          {tr("Batch is on hold as")} {existing.number}
                        </Link>
                      );
                    return r.batch ? (
                      <Button variant="danger" onClick={placeOnHold}>
                        {tr("Place batch on hold")}
                      </Button>
                    ) : null;
                  })()}
                  <Button variant="secondary" onClick={() => setActing(true)}>
                    {tr("Create action")}
                  </Button>
                </div>
              </SideBlock>
            ) : null}
            <SideBlock title={tr("History")}>
              <AuditTrail table="lab_results" id={r.id} />
            </SideBlock>
          </>
        }
      />
      <NewActionSheet
        open={acting}
        onOpenChange={setActing}
        initial={{
          title:
            `${tr("Investigate out of specification result for {product}", { product: r.product })}. ` +
            `${r.number}${r.batch ? tr(", batch {batch}", { batch: r.batch }) : ""}: ${tr("{parameters} out of specification.", { parameters: failedNames.join(", ") })}`,
          source_type: "lab_results",
          source_id: r.id,
          source_label: r.number,
          root_cause_required: true,
          related_to: "food_safety",
        }}
      />
    </Page>
  );
}

function ResultsTable({
  rows,
  editable,
  onChange,
}: {
  rows: ReturnType<typeof evaluateResults>;
  editable: boolean;
  onChange: (i: number, value: string) => void;
}) {
  if (!rows.length)
    return <EmptyState title={tr("No parameters")} text={tr("This sample has no parameters to report.")} />;
  return (
    <Panel>
      <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_110px] gap-4 border-b border-line px-5 py-2.5 text-[13px] text-muted md:grid">
        <span>{tr("Parameter")}</span>
        <span>{tr("Reported")}</span>
        <span>{tr("Specification")}</span>
        <span>{tr("Verdict")}</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((c, i) => {
          const v = c.value.trim() ? VERDICT[c.verdict] : null;
          return (
            <li
              key={c.parameter}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_110px] md:px-5"
            >
              <span className="text-[15px] font-medium md:font-normal">{c.parameter}</span>
              <span className="md:order-last">
                {v ? (
                  <StatusPill tone={v.tone}>{v.label}</StatusPill>
                ) : (
                  <span className="text-[13px] text-faint">{tr("Not reported")}</span>
                )}
              </span>
              <span className="min-w-0">
                {editable ? (
                  <Input
                    aria-label={tr("{parameter} reported value", { parameter: c.parameter })}
                    value={c.value}
                    placeholder={tr("Value")}
                    onChange={(e) => onChange(i, e.target.value)}
                    className={cn("num h-10", c.verdict === "fail" && c.value.trim() && "border-bad/50")}
                  />
                ) : (
                  <span className={cn("num text-[15px]", c.verdict === "fail" && "text-bad")}>
                    {c.value || "-"}
                  </span>
                )}
              </span>
              <span className="num text-[14px] text-muted md:text-[15px]">
                {c.limit ? describeLimit(c.limit, tr) : tr("No limit set")}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Trend({
  history,
  limits,
  currentId,
}: {
  history: LabResult[];
  limits: LimitParameter[];
  currentId: string;
}) {
  if (history.length < 2)
    return (
      <p className="text-[14px] text-muted">
        {tr("This is the first result for this product, so there is no trend yet.")}
      </p>
    );
  return (
    <Panel>
      <ul className="divide-y divide-line">
        {limits.map((l) => {
          const points = history.map((h) => {
            const raw =
              h.results.find((x) => x.parameter.toLowerCase() === l.parameter.toLowerCase())?.value ?? "";
            return { id: h.id, date: h.sampled_on, raw, parsed: parseLabValue(raw) };
          });
          const last = points[points.length - 1];
          return (
            <li key={l.parameter} className="flex items-center gap-4 px-4 py-3 md:px-5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px]">{l.parameter}</div>
                <div className="num truncate text-[13px] text-muted">
                  {tr("{from} to {to}, latest {value}", {
                    from: formatShortDate(points[0].date),
                    to: formatShortDate(last.date),
                    value: last.raw || "-",
                  })}
                </div>
              </div>
              {l.absent ? (
                <div className="flex shrink-0 items-center gap-1.5" aria-label={tr("Detections per result")}>
                  {points.map((p) => (
                    <StatusDot
                      key={p.id}
                      tone={
                        p.parsed.kind === "present" ? "bad" : p.parsed.kind === "absent" ? "good" : "neutral"
                      }
                      className={cn(p.id === currentId && "size-2.5")}
                    />
                  ))}
                </div>
              ) : (
                <Sparkline
                  values={points.map((p) => (p.parsed.kind === "number" ? p.parsed.value : null))}
                  max={l.max}
                />
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** Tiny line of values with the limit as a dashed line. Log scale for microbiological counts. */
function Sparkline({ values, max }: { values: (number | null)[]; max: number | null }) {
  const W = 120;
  const H = 32;
  const pad = 4;
  const nums = values.filter((v): v is number => v !== null);
  if (!nums.length) return <span className="text-[13px] text-faint">{tr("No values")}</span>;
  const all = max !== null ? [...nums, max] : nums;
  const useLog = Math.min(...all) > 0 && Math.max(...all) / Math.min(...all) > 50;
  const t = (v: number) => (useLog ? Math.log10(Math.max(v, 1)) : v);
  const lo = Math.min(...all.map(t));
  const hi = Math.max(...all.map(t));
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i * (W - pad * 2)) / Math.max(values.length - 1, 1);
  const y = (v: number) => H - pad - ((t(v) - lo) / span) * (H - pad * 2);
  const pts = values
    .map((v, i) => (v === null ? null : ([x(i), y(v)] as const)))
    .filter(Boolean) as (readonly [number, number])[];
  const lastV = values[values.length - 1];
  const over = lastV !== null && max !== null && lastV > max;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="shrink-0 overflow-visible" aria-hidden>
      {max !== null ? (
        <line
          x1={0}
          x2={W}
          y1={y(max)}
          y2={y(max)}
          stroke="var(--color-bad)"
          strokeOpacity={0.45}
          strokeDasharray="3 3"
          strokeWidth={1}
        />
      ) : null}
      <polyline
        points={pts.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      {pts.length ? (
        <circle
          cx={pts[pts.length - 1][0]}
          cy={pts[pts.length - 1][1]}
          r={2.5}
          fill={over ? "var(--color-bad)" : "var(--color-primary)"}
        />
      ) : null}
    </svg>
  );
}
