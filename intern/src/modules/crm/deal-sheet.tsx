import * as React from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { deleteDeal, saveCompany, saveDeal } from "@/data/api";
import { DEFAULT_ONCE, STAGES, type Deal, type Stage } from "@/domain/crm";
import { useMe, useUsers } from "@/app/session";
import { useAction, useCompanies } from "./hooks";
import { useWorkflowSuggestion } from "@/modules/planning/workflow-sheets";

const NEW = "__nieuw__";

export function DealSheet({
  open,
  onOpenChange,
  deal,
  companyId,
  initialStage = "kans",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: Deal | null;
  /** Vast bij een klant; anders kiest de gebruiker of maakt een nieuwe klant. */
  companyId?: string;
  initialStage?: Stage;
}) {
  const users = useUsers().data ?? [];
  const companies = useCompanies().data ?? [];
  const me = useMe().data?.user;
  const workflows = useWorkflowSuggestion();
  const fresh = () => ({
    company_id: companyId ?? "",
    new_company: "",
    title: "Qlopt invoering",
    stage: initialStage as Stage,
    amount_once: String(DEFAULT_ONCE),
    amount_monthly: "",
    expected_date: "",
    owner_id: me?.id ?? "",
    lost_reason: "",
  });
  const [form, setForm] = React.useState(fresh);
  React.useEffect(() => {
    if (!open) return;
    setForm(
      deal
        ? {
            company_id: deal.company_id,
            new_company: "",
            title: deal.title,
            stage: deal.stage,
            amount_once: deal.amount_once == null ? "" : String(deal.amount_once),
            amount_monthly: deal.amount_monthly == null ? "" : String(deal.amount_monthly),
            expected_date: deal.expected_date ?? "",
            owner_id: deal.owner_id ?? "",
            lost_reason: deal.lost_reason ?? "",
          }
        : fresh(),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal?.id]);
  const set =
    (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(/\./g, "").replace(",", ".")));
  const save = useAction(async () => {
    let company = form.company_id;
    if (company === NEW) company = (await saveCompany({ data: { name: form.new_company, owner_id: form.owner_id || null } })).id;
    const saved = await saveDeal({
      data: {
        id: deal?.id,
        company_id: company,
        title: form.title,
        stage: form.stage,
        amount_once: num(form.amount_once),
        amount_monthly: num(form.amount_monthly),
        expected_date: form.expected_date || null,
        owner_id: form.owner_id || null,
        lost_reason: form.lost_reason,
      },
    });
    if (form.stage !== deal?.stage) {
      const name = companies.find((c) => c.id === company)?.name ?? form.new_company;
      void workflows.suggest({ dealId: saved.id, companyId: company, companyName: name, stage: form.stage });
    }
    return saved;
  }, deal ? "Kans opgeslagen" : "Kans toegevoegd");
  const remove = useAction(() => deleteDeal({ data: { id: deal!.id } }), "Kans verwijderd");

  const companyMissing = !form.company_id || (form.company_id === NEW && !form.new_company.trim());
  const reasonMissing = form.stage === "afgewezen" && !form.lost_reason.trim();
  const amountsInvalid = [form.amount_once, form.amount_monthly].some((s) => {
    const n = num(s);
    return n != null && (Number.isNaN(n) || n < 0);
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.mutateAsync(undefined).catch(() => null)) onOpenChange(false);
  }

  return (
    <>
    {workflows.sheet}
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={deal ? "Kans bewerken" : "Nieuwe kans"}
      description={deal ? deal.company_name : undefined}
      footer={
        <>
          {deal ? (
            <Button
              variant="danger"
              className="md:mr-auto"
              disabled={remove.isPending}
              onClick={async () => {
                if (!window.confirm(`Kans "${deal.title}" verwijderen? Gebruik liever Afgewezen.`)) return;
                if (await remove.mutateAsync(undefined).catch(() => null)) onOpenChange(false);
              }}
            >
              Verwijderen
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Annuleren
          </Button>
          <Button
            type="submit"
            form="deal-form"
            disabled={save.isPending || companyMissing || reasonMissing || amountsInvalid || !form.title.trim()}
          >
            Opslaan
          </Button>
        </>
      }
    >
      <form id="deal-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {companyId || deal ? null : (
          <>
            <Field label="Klant" htmlFor="d-company" required>
              <NativeSelect id="d-company" value={form.company_id} onChange={set("company_id")} required>
                <option value="">Kies een klant</option>
                <option value={NEW}>+ Nieuwe klant</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {form.company_id === NEW ? (
              <Field label="Naam nieuwe klant" htmlFor="d-newco" required hint="Contactpersonen voeg je toe bij de klant.">
                <Input id="d-newco" value={form.new_company} onChange={set("new_company")} autoFocus />
              </Field>
            ) : null}
          </>
        )}
        <Field label="Omschrijving" htmlFor="d-title" required>
          <Input id="d-title" value={form.title} onChange={set("title")} />
        </Field>
        <Field label="Status" htmlFor="d-stage">
          <NativeSelect id="d-stage" value={form.stage} onChange={set("stage")}>
            {STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {form.stage === "afgewezen" ? (
          <Field label="Reden afgewezen" htmlFor="d-reason" required error={reasonMissing ? "Verplicht bij Afgewezen." : undefined}>
            <Textarea id="d-reason" value={form.lost_reason} onChange={set("lost_reason")} className="min-h-20" />
          </Field>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Eenmalig (€)" htmlFor="d-once" hint="Standaard €19.750">
            <Input id="d-once" inputMode="decimal" value={form.amount_once} onChange={set("amount_once")} />
          </Field>
          <Field label="Per maand (€)" htmlFor="d-monthly">
            <Input id="d-monthly" inputMode="decimal" value={form.amount_monthly} onChange={set("amount_monthly")} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Verwachte datum" htmlFor="d-date">
            <Input id="d-date" type="date" value={form.expected_date} onChange={set("expected_date")} />
          </Field>
          <Field label="Eigenaar" htmlFor="d-owner">
            <NativeSelect id="d-owner" value={form.owner_id} onChange={set("owner_id")}>
              <option value="">Niemand</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.initials})
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      </form>
    </Sheet>
    </>
  );
}

/** Vraagt de reden bij slepen naar Afgewezen. */
export function ReasonSheet({
  open,
  onOpenChange,
  title,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = React.useState("");
  React.useEffect(() => {
    if (open) setReason("");
  }, [open]);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Reden afgewezen"
      description={title}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Annuleren
          </Button>
          <Button disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>
            Afwijzen
          </Button>
        </>
      }
    >
      <Field label="Waarom afgewezen?" htmlFor="r-reason" hint="Bijv. te duur, kiest ander systeem, geen tijd.">
        <Textarea id="r-reason" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      </Field>
    </Sheet>
  );
}
