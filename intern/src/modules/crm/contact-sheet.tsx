import * as React from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { deleteContact, saveContact } from "@/data/api";
import type { Contact } from "@/domain/crm";
import { useAction } from "./hooks";

export function ContactSheet({
  open,
  onOpenChange,
  companyId,
  contact,
  firstContact,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  contact?: Contact | null;
  /** Het eerste contact van een klant wordt standaard primair. */
  firstContact?: boolean;
}) {
  const empty = { name: "", role: "", email: "", phone: "", linkedin: "", notes: "", is_primary: false };
  const [form, setForm] = React.useState(empty);
  React.useEffect(() => {
    if (!open) return;
    setForm(
      contact
        ? {
            name: contact.name,
            role: contact.role ?? "",
            email: contact.email ?? "",
            phone: contact.phone ?? "",
            linkedin: contact.linkedin ?? "",
            notes: contact.notes ?? "",
            is_primary: contact.is_primary,
          }
        : { ...empty, is_primary: Boolean(firstContact) },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contact?.id]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useAction(
    () => saveContact({ data: { ...form, id: contact?.id, company_id: companyId } }),
    "Contactpersoon opgeslagen",
  );
  const remove = useAction(() => deleteContact({ data: { id: contact!.id } }), "Contactpersoon verwijderd");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.mutateAsync(undefined).catch(() => null)) onOpenChange(false);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? "Contactpersoon bewerken" : "Nieuwe contactpersoon"}
      footer={
        <>
          {contact ? (
            <Button
              variant="danger"
              className="md:mr-auto"
              disabled={remove.isPending}
              onClick={async () => {
                if (!window.confirm(`${contact.name} verwijderen?`)) return;
                if (await remove.mutateAsync(undefined).catch(() => null)) onOpenChange(false);
              }}
            >
              Verwijderen
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Annuleren
          </Button>
          <Button type="submit" form="contact-form" disabled={save.isPending || !form.name.trim()}>
            Opslaan
          </Button>
        </>
      }
    >
      <form id="contact-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Naam" htmlFor="p-name" required>
          <Input id="p-name" value={form.name} onChange={set("name")} autoFocus required />
        </Field>
        <Field label="Functie" htmlFor="p-role">
          <Input id="p-role" value={form.role} onChange={set("role")} placeholder="Bijv. QA-manager" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail" htmlFor="p-email">
            <Input id="p-email" type="email" value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Telefoon" htmlFor="p-phone">
            <Input id="p-phone" type="tel" value={form.phone} onChange={set("phone")} />
          </Field>
        </div>
        <Field label="LinkedIn" htmlFor="p-li">
          <Input id="p-li" value={form.linkedin} onChange={set("linkedin")} placeholder="linkedin.com/in/…" />
        </Field>
        <label className="flex items-center gap-2.5 text-[14.5px]">
          <input
            type="checkbox"
            className="size-4 accent-[var(--petrol)]"
            checked={form.is_primary}
            onChange={(e) => setForm((f) => ({ ...f, is_primary: e.target.checked }))}
          />
          Primair contact
        </label>
        <Field label="Notities" htmlFor="p-notes">
          <Textarea id="p-notes" value={form.notes} onChange={set("notes")} />
        </Field>
      </form>
    </Sheet>
  );
}
