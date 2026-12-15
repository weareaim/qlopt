import * as React from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { saveCompany } from "@/data/api";
import { SOURCES, type Company } from "@/domain/crm";
import { useMe, useUsers } from "@/app/session";
import { useAction } from "./hooks";

export function CompanySheet({
  open,
  onOpenChange,
  company,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  company?: Company | null;
  onSaved?: (id: string) => void;
}) {
  const users = useUsers().data ?? [];
  const me = useMe().data?.user;
  const empty = { name: "", website: "", sector: "", city: "", source: "", owner_id: me?.id ?? "", notes: "" };
  const [form, setForm] = React.useState(empty);
  React.useEffect(() => {
    if (!open) return;
    setForm(
      company
        ? {
            name: company.name,
            website: company.website ?? "",
            sector: company.sector ?? "",
            city: company.city ?? "",
            source: company.source ?? "",
            owner_id: company.owner_id ?? "",
            notes: company.notes ?? "",
          }
        : { ...empty, owner_id: me?.id ?? "" },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, company?.id]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useAction(
    () => saveCompany({ data: { ...form, id: company?.id, owner_id: form.owner_id || null } }),
    company ? "Klant opgeslagen" : "Klant toegevoegd",
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await save.mutateAsync(undefined).catch(() => null);
    if (res) {
      onOpenChange(false);
      onSaved?.(res.id);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={company ? "Klant bewerken" : "Nieuwe klant"}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Annuleren
          </Button>
          <Button type="submit" form="company-form" disabled={save.isPending || !form.name.trim()}>
            Opslaan
          </Button>
        </>
      }
    >
      <form id="company-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Naam" htmlFor="c-name" required>
          <Input id="c-name" value={form.name} onChange={set("name")} autoFocus required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sector" htmlFor="c-sector">
            <Input id="c-sector" value={form.sector} onChange={set("sector")} placeholder="Bijv. vleesverwerking" />
          </Field>
          <Field label="Plaats" htmlFor="c-city">
            <Input id="c-city" value={form.city} onChange={set("city")} />
          </Field>
        </div>
        <Field label="Website" htmlFor="c-web">
          <Input id="c-web" value={form.website} onChange={set("website")} placeholder="bedrijf.nl" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bron" htmlFor="c-source">
            <NativeSelect id="c-source" value={form.source} onChange={set("source")}>
              <option value="">Onbekend</option>
              {SOURCES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Eigenaar" htmlFor="c-owner">
            <NativeSelect id="c-owner" value={form.owner_id} onChange={set("owner_id")}>
              <option value="">Niemand</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.initials})
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        <Field label="Notities" htmlFor="c-notes">
          <Textarea id="c-notes" value={form.notes} onChange={set("notes")} />
        </Field>
      </form>
    </Sheet>
  );
}
