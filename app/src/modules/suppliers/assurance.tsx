// Assurance per supplier and product group: product type, supplier audit and analysis frequency
// (src/domain/supplier-assurance.ts; the database requires a rationale for a frequency and a date for an
// audit result, and records who decided the frequency, 0022).
import * as React from "react";
import { toast } from "sonner";
import { useRows, useTable } from "@/app/data";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status";
import { Switch } from "@/components/ui/switch";
import {
  auditValidityYears,
  FREQUENCIES,
  GROUP_STATES,
  groupStatus,
  type GroupStatus,
} from "@/domain/supplier-assurance";
import type { Position, ProductGroup, SupplierArticle, SupplierProductGroup } from "@/domain/types";
import { formatDate, today } from "@/lib/format";
import { tr } from "@/lib/i18n";

const TYPES = {
  trade: "Trade product",
  private_label: "Private label",
  processing: "For further processing",
} as const;

export function useGroupStatus() {
  const positions = (useRows("positions").data ?? []) as Position[];
  const articles = (useRows("supplier_articles").data ?? []) as SupplierArticle[];
  const years = auditValidityYears(positions);
  return (link: SupplierProductGroup) =>
    groupStatus(
      link,
      articles.filter((a) => a.supplier_id === link.supplier_id),
      years,
      today(),
    );
}

export function GroupStatusLine({ status }: { status: GroupStatus }) {
  const s = GROUP_STATES[status.state];
  return (
    <div className="mt-1 flex flex-col gap-0.5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone={s.tone}>{tr(s.label)}</StatusPill>
        <span className="text-[13px] text-muted">{tr(TYPES[status.type])}</span>
        {status.approvedUntil ? (
          <span className={status.expiresSoon ? "text-[13px] text-warn" : "text-[13px] text-muted"}>
            {tr("Approved until {date}", { date: formatDate(status.approvedUntil) })}
          </span>
        ) : null}
      </div>
      {status.todo.map((t) => (
        <p key={t} className="text-[13px] text-muted">
          {tr(t, { n: String(status.listeriaOpen) })}
        </p>
      ))}
    </div>
  );
}

export function AssuranceSheet({
  link,
  group,
  onClose,
}: {
  link: SupplierProductGroup | null;
  group: ProductGroup | undefined;
  onClose: () => void;
}) {
  const { update } = useTable("supplier_product_groups");
  type Draft = {
    product_type: string;
    audit_on: string;
    audit_result: string;
    audit_includes_analyses: boolean;
    auditor: string;
    audit_notes: string;
    analysis_frequency: string;
    frequency_rationale: string;
  };
  const [d, setD] = React.useState<Draft | null>(null);
  const [errors, setErrors] = React.useState<{ date?: string; why?: string; form?: string }>({});
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    setErrors({});
    setD(
      link
        ? {
            product_type: link.product_type ?? "",
            audit_on: link.audit_on ?? "",
            audit_result: link.audit_result ?? "",
            audit_includes_analyses: link.audit_includes_analyses ?? false,
            auditor: link.auditor ?? "",
            audit_notes: link.audit_notes ?? "",
            analysis_frequency: link.analysis_frequency ?? "",
            frequency_rationale: link.frequency_rationale ?? "",
          }
        : null,
    );
  }, [link]);
  if (!link || !d) return null;
  const save = async () => {
    const e: typeof errors = {};
    if (d.audit_result && !d.audit_on) e.date = tr("Fill in the date of the audit");
    if (d.analysis_frequency && !d.frequency_rationale.trim())
      e.why = tr("Explain why this frequency is enough");
    setErrors(e);
    if (e.date || e.why) {
      document.getElementById(e.date ? "as-date" : "as-why")?.focus();
      return;
    }
    setBusy(true);
    try {
      await update.mutateAsync({
        id: link.id,
        patch: {
          product_type: (d.product_type || null) as SupplierProductGroup["product_type"],
          audit_on: d.audit_on || null,
          audit_result: (d.audit_result || null) as SupplierProductGroup["audit_result"],
          audit_includes_analyses: d.audit_includes_analyses,
          auditor: d.auditor.trim() || null,
          audit_notes: d.audit_notes.trim() || null,
          analysis_frequency: (d.analysis_frequency || null) as SupplierProductGroup["analysis_frequency"],
          frequency_rationale: d.frequency_rationale.trim() || null,
        },
      });
      toast.success(tr("Changes saved"));
      onClose();
    } catch (err) {
      setErrors({
        form: tr("Could not save. {reason}", { reason: err instanceof Error ? err.message : String(err) }),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={tr("Assurance")}
      description={group ? `${group.code} ${group.name}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? tr("Saving…") : tr("Save assurance")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field
          label={tr("Product type")}
          htmlFor="as-type"
          hint={tr("Empty: the strictest type of the articles in this group.")}
        >
          <NativeSelect
            id="as-type"
            value={d.product_type}
            onChange={(e) => setD({ ...d, product_type: e.target.value })}
          >
            <option value="">{tr("From the articles")}</option>
            {Object.entries(TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {tr(v)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <h3 className="mt-1 text-[14px] font-semibold">{tr("Supplier audit")}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label={tr("Audit date")}
            htmlFor="as-date"
            required={Boolean(d.audit_result)}
            error={errors.date}
          >
            <Input
              id="as-date"
              type="date"
              value={d.audit_on}
              onChange={(e) => setD({ ...d, audit_on: e.target.value })}
            />
          </Field>
          <Field label={tr("Result")} htmlFor="as-result">
            <NativeSelect
              id="as-result"
              value={d.audit_result}
              onChange={(e) => setD({ ...d, audit_result: e.target.value })}
            >
              <option value="">{tr("Not set")}</option>
              <option value="approved">{tr("Approved")}</option>
              <option value="rejected">{tr("Rejected")}</option>
            </NativeSelect>
          </Field>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line px-4 py-3">
          <span className="text-[14px]">{tr("Analysis results assessed in the audit")}</span>
          <Switch
            checked={d.audit_includes_analyses}
            onCheckedChange={(c) => setD({ ...d, audit_includes_analyses: c })}
          />
        </label>
        <Field label={tr("Auditor")} htmlFor="as-auditor" hint={tr("Name or organisation.")}>
          <Input
            id="as-auditor"
            value={d.auditor}
            onChange={(e) => setD({ ...d, auditor: e.target.value })}
          />
        </Field>
        <Field label={tr("Notes")} htmlFor="as-notes">
          <Textarea
            id="as-notes"
            rows={2}
            value={d.audit_notes}
            onChange={(e) => setD({ ...d, audit_notes: e.target.value })}
          />
        </Field>
        <h3 className="mt-1 text-[14px] font-semibold">{tr("Analysis frequency")}</h3>
        <p className="-mt-2 text-[13px] text-muted">
          {tr("Needed for private label and products for further processing.")}
        </p>
        <Field label={tr("Frequency")} htmlFor="as-freq">
          <NativeSelect
            id="as-freq"
            value={d.analysis_frequency}
            onChange={(e) => setD({ ...d, analysis_frequency: e.target.value })}
          >
            <option value="">{tr("Not set")}</option>
            {Object.entries(FREQUENCIES).map(([k, v]) => (
              <option key={k} value={k}>
                {tr(v)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label={tr("Rationale")}
          htmlFor="as-why"
          required={Boolean(d.analysis_frequency)}
          hint={tr("Why this frequency is enough, for example based on the risk and earlier results.")}
          error={errors.why}
        >
          <Textarea
            id="as-why"
            rows={3}
            value={d.frequency_rationale}
            onChange={(e) => setD({ ...d, frequency_rationale: e.target.value })}
          />
        </Field>
        {errors.form ? (
          <p role="alert" className="text-[14px] text-bad">
            {errors.form}
          </p>
        ) : null}
        {link.frequency_decided_by ? (
          <p className="text-[12.5px] text-muted">
            {tr("Frequency decided by {name}, {date}", {
              name: link.frequency_decided_by,
              date: formatDate(link.frequency_decided_at?.slice(0, 10) ?? null),
            })}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
