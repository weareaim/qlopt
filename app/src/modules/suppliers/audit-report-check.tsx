// The AI's first check of a GFSI audit report, ready for the reviewer: which raw materials and hazards were
// found in the report, where, and which were not. A proposal; approving or rejecting stays with the reviewer.
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill, type Tone } from "@/components/ui/status";
import { auditCounts, type AuditCheck, type AuditLine, type CoverStatus } from "@/domain/audit-report";
import { formatDate, formatDateTime } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { isDemoMode } from "@/lib/mode";

type Reply = { error?: string; running?: boolean; check?: AuditCheck; checked_at?: string };

const STATUS: Record<CoverStatus, { label: () => string; tone: Tone }> = {
  covered: { label: () => tr("Found"), tone: "good" },
  partly: { label: () => tr("Unclear"), tone: "warn" },
  not_found: { label: () => tr("Not found"), tone: "bad" },
};

async function call(document: string, run: boolean): Promise<Reply> {
  const res = run
    ? await fetch("/api/audit-report-check", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ document }),
      })
    : await fetch(`/api/audit-report-check?document=${encodeURIComponent(document)}`, {
        credentials: "same-origin",
      });
  return (await res.json().catch(() => ({ error: "The document could not be read. Try again." }))) as Reply;
}

export function AuditReportCheck({ documentId, mayRun }: { documentId: string; mayRun: boolean }) {
  const queryClient = useQueryClient();
  const key = ["audit-report-check", documentId];
  const demo = isDemoMode();
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => call(documentId, false),
    enabled: !demo,
    // Started when the supplier handed it in: follow it until it is done.
    refetchInterval: (q) => (q.state.data?.running ? 4000 : false),
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  if (demo) return null;

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await call(documentId, true);
      if (r.error) setError(tr(r.error));
      else queryClient.setQueryData(key, r);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  };

  const working = busy || Boolean(data?.running);
  const check = data?.check;
  const problem = error ?? (data?.error ? tr(data.error) : null);
  return (
    <section className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-primary" />
        <h3 className="min-w-0 flex-1 text-[15px] font-medium">{tr("First check by AI")}</h3>
        {mayRun && !isLoading && !data?.running ? (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void run()}>
            {check ? tr("Check again") : tr("Start check")}
          </Button>
        ) : null}
      </div>
      <p className="mt-0.5 text-[13px] text-muted">
        {tr("A proposal: check it against the report. You decide.")}
      </p>
      <div aria-live="polite">
        {working ? (
          <p className="mt-2 text-[13.5px] text-muted">
            {tr("The report is being read. This can take a few minutes.")}
          </p>
        ) : null}
        {problem ? (
          <p role="alert" className="mt-2 text-[13.5px] text-bad">
            {problem}
          </p>
        ) : null}
      </div>
      {!working && !check && !problem && !isLoading ? (
        <p className="mt-2 text-[13.5px] text-muted">{tr("This report has not been checked yet.")}</p>
      ) : null}
      {check ? <Outcome check={check} at={data?.checked_at ?? null} /> : null}
    </section>
  );
}

function Outcome({ check, at }: { check: AuditCheck; at: string | null }) {
  const n = auditCounts(check);
  const groups = [...new Set(check.lines.map((l) => l.group))];
  return (
    <div className="mt-3 flex flex-col gap-3 text-[13.5px]">
      {!check.matches ? (
        <p className="font-medium text-bad">{tr("This does not look like a GFSI audit report.")}</p>
      ) : (
        <>
          {!check.complete ? (
            <p className="font-medium text-warn">
              {tr("This does not look like the complete audit report.")}
            </p>
          ) : null}
          <p className="font-medium">
            {tr("{a} found, {b} unclear, {c} not found", {
              a: n.covered,
              b: n.partly,
              c: n.not_found,
            })}
          </p>
        </>
      )}
      <p className="text-muted">
        {[check.standard, check.company, check.audit_date ? formatDate(check.audit_date) : null]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {check.reason ? <p>{check.reason}</p> : null}
      {check.matches
        ? groups.map((g) => (
            <ul key={g} className="divide-y divide-line rounded-[var(--radius-control)] border border-line">
              {check.lines
                .filter((l) => l.group === g)
                .map((l) => (
                  <Line key={l.id} l={l} />
                ))}
            </ul>
          ))
        : null}
      {at ? (
        <p className="text-[12.5px] text-muted">{tr("Checked {time}", { time: formatDateTime(at) })}</p>
      ) : null}
    </div>
  );
}

function Line({ l }: { l: AuditLine }) {
  const s = STATUS[l.status];
  return (
    <li className="flex items-start gap-3 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className={l.kind === "group" ? "font-semibold" : undefined}>
          {l.kind === "group" ? tr("Raw material: {name}", { name: l.name }) : l.name}
        </p>
        {l.quote ? (
          <p className="text-[12.5px] text-muted">
            “{l.quote}”{l.page ? ` (${tr("page {n}", { n: l.page })})` : ""}
          </p>
        ) : null}
        {l.note ? <p className="text-[12.5px] text-muted">{l.note}</p> : null}
      </div>
      <StatusPill tone={s.tone}>{s.label()}</StatusPill>
    </li>
  );
}
