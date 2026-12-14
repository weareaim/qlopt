// The answers of a form filled in online: for QA when reviewing, and for the supplier afterwards.
// Shows what changed since the previous version and prints as a clean document.
import { Printer } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { changedFields, withHidden, type FormData } from "@/domain/forms/engine";
import { STANDARD_FORMS } from "@/domain/forms/standard";
import type { SupplierDocument } from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { FormAnswers, textFor, type FormContext } from "./form-fields";

export function formOf(doc: Pick<SupplierDocument, "form_data">) {
  const key = doc.form_data && typeof doc.form_data._form === "string" ? doc.form_data._form : null;
  return key ? (STANDARD_FORMS[key] ?? null) : null;
}

export function FormAnswersSheet({
  open,
  onOpenChange,
  doc,
  previous,
  ctx,
  subtitle,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  doc: SupplierDocument | null;
  /** The version before, to show what changed. */
  previous?: SupplierDocument | null;
  ctx: FormContext;
  subtitle?: string;
}) {
  if (!doc?.form_data) return null;
  const standard = formOf(doc);
  const form = standard ? withHidden(standard, ctx.hidden?.[standard.key]) : null;
  const d = doc.form_data as FormData;
  const changed = form && previous?.form_data ? changedFields(form, d, previous.form_data as FormData) : null;
  const signedBy = typeof doc.form_data._signed_by === "string" ? doc.form_data._signed_by : doc.uploaded_by;
  const signedAt = typeof doc.form_data._signed_at === "string" ? doc.form_data._signed_at : doc.created_at;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={form ? textFor(ctx)(form.title) : tr("Form")}
      description={[subtitle, `v${doc.version}`].filter(Boolean).join(" · ")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Close")}
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer />
            {tr("Print")}
          </Button>
        </>
      }
    >
      <div className="print-area flex flex-col gap-6">
        <p className="text-[13.5px] text-muted">
          {tr("Filled in online and signed by {name} on {time}.", {
            name: signedBy ?? "",
            time: formatDateTime(signedAt),
          })}
        </p>
        {changed ? (
          <div className="rounded-[var(--radius-panel)] bg-primary-tint/40 px-4 py-3 text-[13.5px]">
            <p className="font-medium">
              {changed.length
                ? tr("Changed since v{n}:", { n: previous!.version })
                : tr("Nothing changed since v{n}.", { n: previous!.version })}
            </p>
            {changed.length ? (
              <ul className="mt-1 list-disc pl-5">
                {changed.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {form ? (
          <FormAnswers steps={form.steps} d={d} ctx={ctx} />
        ) : (
          <p className="text-[14px] text-muted">
            {tr("This form is no longer known; the answers are kept.")}
          </p>
        )}
      </div>
    </Sheet>
  );
}
