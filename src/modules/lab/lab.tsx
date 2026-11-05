import { Link } from "@tanstack/react-router";
import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import type { Hold, LabResult, LabResultValue, LimitParameter, LimitSet } from "@/domain/types";
import { LAB_STATUS } from "@/domain/status";
import { useListOptions, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, Panel } from "@/components/app/page";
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

const VERDICT: Record<Verdict, { label: string; tone: Tone }> = {
  pass: { label: "Within", tone: "good" },
  fail: { label: "Above limit", tone: "bad" },
  unknown: { label: "Check", tone: "warn" },
};

const OVERALL: Record<Verdict, { label: string; tone: Tone }> = {
  pass: { label: "All parameters within specification", tone: "good" },
  fail: { label: "One or more parameters out of specification", tone: "bad" },
  unknown: { label: "Not all parameters can be judged yet", tone: "warn" },
};

export function LabPage() {
  const { can } = useReadySession();
  const rows = useRows("lab_results", { order: { column: "sampled_on", ascending: false } });
  const sets = useRows("limit_sets", { order: { column: "name" } });
  const [tab, setTab] = React.useState("results");
  const [filter, setFilter] = React.useState("pending");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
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
        title="Lab results"
        description="Samples sent to the laboratory, judged against the agreed specifications."
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              Register sample
            </Button>
          ) : null
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="results">Results</TabsTrigger>
          <TabsTrigger value="specs">Specifications</TabsTrigger>
        </TabsList>
        <TabsContent value="results">
          <ListToolbar
            query={query}
            onQuery={setQuery}
            filter={filter}
            onFilter={setFilter}
            filters={[
              { value: "pending", label: "To evaluate", count: all.filter(groups.pending).length },
              { value: "out_of_spec", label: "Out of spec", count: all.filter(groups.out_of_spec).length },
              { value: "within_spec", label: "Within spec" },
              { value: "all", label: "All" },
            ]}
            placeholder="Search lab results"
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
                  meta={[r.sample_type, r.batch, `Sampled ${formatDate(r.sampled_on)}`, r.laboratory]
                    .filter(Boolean)
                    .join(", ")}
                  status={LAB_STATUS[r.status]}
                  tone={r.status === "out_of_spec" ? "bad" : undefined}
                />
              ))}
            </RecordList>
          ) : (
            <EmptyState
              title="No lab results here"
              text="Register a sample when it goes to the laboratory, then enter the results when they come back."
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
  if (loading) return <Loading />;
  if (!sets.length)
    return <EmptyState title="No specifications yet" text="Limit sets are managed in Settings." />;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-[14px] text-muted">
        Limit sets used to judge results. Changes are made in Settings.
      </p>
      {sets.map((s) => (
        <Section key={s.id} title={s.name} aside={s.sample_type}>
          <Panel>
            <ul className="divide-y divide-line">
              {s.parameters.map((p) => (
                <li key={p.parameter} className="flex items-baseline justify-between gap-4 px-4 py-3 md:px-5">
                  <span className="text-[15px]">{p.parameter}</span>
                  <span className="num shrink-0 text-right text-[14px] text-muted">{describeLimit(p)}</span>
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
  const fields: FieldDef[] = [
    { name: "sample_type", label: "Sample type", type: "select", options: sampleTypes, required: true },
    { name: "product", label: "Product or sample point", type: "text", required: true },
    { name: "batch", label: "Batch", type: "text", placeholder: "e.g. B-1104-01" },
    { name: "sampled_on", label: "Sampled on", type: "date", required: true },
    { name: "laboratory", label: "Laboratory", type: "text" },
    {
      name: "limit_set_id",
      label: "Specification",
      type: "select",
      options: sets.map((s) => ({ value: s.id, label: s.name })),
      required: true,
      hint: "The parameters of this limit set are added to the result.",
    },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Register sample"
      fields={fields}
      initial={{ sampled_on: today() }}
      submitLabel="Register sample"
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
        toast.success(`${row.number} registered`);
        void navigate({ to: "/lab/$id", params: { id: row.id } });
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

  if (q.isLoading) return <Loading />;
  if (!r) return <NotFound what="Lab result" back={{ to: "/lab", label: "Lab results" }} />;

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
      reason: `Lab result ${r.number} out of specification: ${failed.join(", ")}`,
      source_type: "lab_results",
      source_id: r.id,
      source_label: r.number,
      status: "on_hold",
      created_by_agent: false,
    } as Partial<Hold>);
    toast.success(`${row.number} placed on hold`);
    void navigate({ to: "/holds/$id", params: { id: row.id } });
  };

  const failedNames = checks.filter((c) => c.verdict === "fail").map((c) => c.parameter);

  return (
    <Page>
      <PageHeader
        back={{ to: "/lab", label: "Lab results" }}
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
                  { label: "Sample type", value: r.sample_type },
                  { label: "Batch", value: r.batch ?? "-" },
                  { label: "Sampled", value: formatDate(r.sampled_on) },
                  { label: "Received by lab", value: formatDate(r.received_on) },
                  { label: "Laboratory", value: r.laboratory ?? "-" },
                  { label: "Specification", value: set?.name ?? "-" },
                  ...(r.evaluated_by ? [{ label: "Evaluated by", value: r.evaluated_by }] : []),
                  ...(r.note ? [{ label: "Note", value: r.note, wide: true }] : []),
                ]}
              />
            </Section>
            <Section
              title="Results"
              aside={editable ? "Enter values as reported, such as <10 or 4.2x10^3" : undefined}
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
                    onClick={() => save({ results: values }, "Results saved")}
                  >
                    Save results
                  </Button>
                ) : null}
              </div>
            </Section>
            <Section
              title="Trend"
              aside={history.length > 1 ? `Last ${history.length} results of this product` : undefined}
            >
              <Trend history={history} limits={limits} currentId={r.id} />
            </Section>
          </>
        }
        side={
          <>
            {r.status === "pending" ? (
              <SideBlock title="Evaluation">
                {canEvaluate ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-[14px]">
                      {allFilled
                        ? "Check the values against the specification and confirm the outcome."
                        : "Enter all values before evaluating."}
                    </p>
                    {dirty ? (
                      <p className="text-[13px] text-muted">Unsaved values are saved with your decision.</p>
                    ) : null}
                    <Button
                      variant={verdict === "fail" ? "secondary" : "primary"}
                      disabled={!allFilled || verdict === "fail"}
                      onClick={() =>
                        save(
                          { results: values, status: "within_spec", evaluated_by: me.full_name },
                          `${r.number} confirmed within specification`,
                        )
                      }
                    >
                      Confirm within specification
                    </Button>
                    <Button
                      variant={verdict === "fail" ? "primary" : "secondary"}
                      disabled={!allFilled}
                      onClick={() =>
                        save(
                          { results: values, status: "out_of_spec", evaluated_by: me.full_name },
                          `${r.number} confirmed out of specification`,
                        )
                      }
                    >
                      Confirm out of specification
                    </Button>
                  </div>
                ) : (
                  <p className="text-[14px] text-muted">Waiting for evaluation by quality.</p>
                )}
              </SideBlock>
            ) : (
              <SideBlock title="Evaluation">
                <p className="text-[14px]">
                  {LAB_STATUS[r.status].label}
                  <br />
                  <span className="text-muted">Confirmed by {r.evaluated_by ?? "-"}</span>
                </p>
              </SideBlock>
            )}
            {verdict === "fail" && can("records.edit") ? (
              <SideBlock title="Follow-up">
                <div className="flex flex-col gap-3">
                  <p className="text-[14px]">Out of specification: {failedNames.join(", ")}.</p>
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
                          Batch is on hold as {existing.number}
                        </Link>
                      );
                    return r.batch ? (
                      <Button variant="danger" onClick={placeOnHold}>
                        Place batch on hold
                      </Button>
                    ) : null;
                  })()}
                  <Button variant="secondary" onClick={() => setActing(true)}>
                    Create action
                  </Button>
                </div>
              </SideBlock>
            ) : null}
            <SideBlock title="History">
              <AuditTrail table="lab_results" id={r.id} />
            </SideBlock>
          </>
        }
      />
      <NewActionSheet
        open={acting}
        onOpenChange={setActing}
        initial={{
          title: `Investigate out of specification result for ${r.product}`,
          description: `${r.number}${r.batch ? `, batch ${r.batch}` : ""}: ${failedNames.join(", ")} out of specification.`,
          source_type: "lab_results",
          source_id: r.id,
          source_label: r.number,
          food_safety: true,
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
    return <EmptyState title="No parameters" text="This sample has no parameters to report." />;
  return (
    <Panel>
      <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_110px] gap-4 border-b border-line px-5 py-2.5 text-[13px] text-muted md:grid">
        <span>Parameter</span>
        <span>Reported</span>
        <span>Specification</span>
        <span>Verdict</span>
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
                  <span className="text-[13px] text-faint">Not reported</span>
                )}
              </span>
              <span className="min-w-0">
                {editable ? (
                  <Input
                    aria-label={`${c.parameter} reported value`}
                    value={c.value}
                    placeholder="Value"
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
                {c.limit ? describeLimit(c.limit) : "No limit set"}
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
        This is the first result for this product, so there is no trend yet.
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
                  {formatShortDate(points[0].date)} to {formatShortDate(last.date)}, latest {last.raw || "-"}
                </div>
              </div>
              {l.absent ? (
                <div className="flex shrink-0 items-center gap-1.5" aria-label="Detections per result">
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
  if (!nums.length) return <span className="text-[13px] text-faint">No values</span>;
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
