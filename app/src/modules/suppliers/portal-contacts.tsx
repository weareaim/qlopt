// Contacts of a supplier for the supplier portal: add, invite (again), deactivate.
// The server links the login and mails the invitation (src/server/portal.ts); the database keeps
// the login and invitation fields out of the browser's hands (0017_supplier_portal.sql).
import * as React from "react";
import { Mail, Plus } from "lucide-react";
import { toast } from "sonner";
import type { Supplier, SupplierContact } from "@/domain/types";
import { useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { isDemoMode } from "@/lib/mode";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status";
import { formatDate } from "@/lib/format";
import { tr } from "@/lib/i18n";

const INVITE_ERRORS: Record<string, () => string> = {
  forbidden: () => tr("You may not invite suppliers."),
  not_found: () => tr("This contact no longer exists or is inactive."),
  inactive: () => tr("This contact no longer exists or is inactive."),
  email_is_staff: () =>
    tr("This email address belongs to an employee. Use another address for the supplier."),
  email_other_contact: () => tr("This email address is already a contact of another supplier."),
  failed: () => tr("The invitation could not be sent. Try again later."),
};

function contactState(c: SupplierContact): { label: string; tone: "good" | "primary" | "neutral" } {
  if (!c.active) return { label: tr("Inactive"), tone: "neutral" };
  if (c.accepted_at) return { label: tr("Uses the portal"), tone: "good" };
  if (c.invited_at) return { label: tr("Invited"), tone: "primary" };
  return { label: tr("Not invited yet"), tone: "neutral" };
}

export function PortalContacts({ supplier }: { supplier: Supplier }) {
  const { can, actor } = useReadySession();
  const q = useRows("supplier_contacts", {
    eq: { supplier_id: supplier.id },
    order: { column: "full_name" },
  });
  const contacts = q.data ?? [];
  const { update } = useTable("supplier_contacts");
  const [adding, setAdding] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const editable = can("suppliers.approve");

  const invite = async (c: SupplierContact) => {
    setBusy(c.id);
    try {
      if (isDemoMode()) {
        // The demo sends no mail and has no database; it only records the invitation.
        await update.mutateAsync({
          id: c.id,
          patch: { invited_at: new Date().toISOString(), invited_by: actor.name },
        });
      } else {
        const { inviteSupplierContact } = await import("@/data/server-fns");
        const { error } = await inviteSupplierContact({ data: { contactId: c.id } });
        if (error) {
          toast.error((INVITE_ERRORS[error] ?? INVITE_ERRORS.failed)());
          return;
        }
        await q.refetch();
      }
      toast.success(tr("Invitation sent to {email}", { email: c.email }));
    } catch {
      toast.error(INVITE_ERRORS.failed());
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      title={tr("Supplier portal")}
      aside={
        editable ? (
          <Button variant="quiet" size="sm" onClick={() => setAdding(true)}>
            <Plus />
            {tr("Add contact")}
          </Button>
        ) : undefined
      }
    >
      {contacts.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
          {contacts.map((c) => {
            const st = contactState(c);
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-5">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium">{c.full_name}</p>
                  <p className="text-[13.5px] text-muted">
                    {[
                      c.email,
                      c.accepted_at
                        ? tr("since {date}", { date: formatDate(c.accepted_at.slice(0, 10)) })
                        : c.invited_at
                          ? tr("invited {date} by {name}", {
                              date: formatDate(c.invited_at.slice(0, 10)),
                              name: c.invited_by ?? "",
                            })
                          : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <StatusPill tone={st.tone}>{st.label}</StatusPill>
                {editable ? (
                  <div className="flex gap-1">
                    {c.active ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy === c.id}
                        onClick={() => void invite(c)}
                      >
                        <Mail />
                        {c.invited_at ? tr("Send invitation again") : tr("Invite")}
                      </Button>
                    ) : null}
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() =>
                        void update
                          .mutateAsync({ id: c.id, patch: { active: !c.active } })
                          .catch((e) => toast.error(e instanceof Error ? e.message : String(e)))
                      }
                    >
                      {c.active ? tr("Deactivate") : tr("Reactivate")}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[14px] text-muted">
          {tr(
            "No contacts yet. A contact signs in to the supplier portal, sees which documents are asked and uploads them for review.",
          )}
        </p>
      )}
      <ContactSheet open={adding} onOpenChange={setAdding} supplier={supplier} contacts={contacts} />
    </Section>
  );
}

function ContactSheet({
  open,
  onOpenChange,
  supplier,
  contacts,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  supplier: Supplier;
  contacts: SupplierContact[];
}) {
  const { insert } = useTable("supplier_contacts");
  const [v, setV] = React.useState({ full_name: "", email: "", locale: "nl" as "nl" | "en" });
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (open) {
      setV({
        full_name: "",
        email: contacts.length ? "" : (supplier.contact_email ?? ""),
        locale:
          supplier.country && !/^(nl|netherlands|nederland|be|belgi)/i.test(supplier.country) ? "en" : "nl",
      });
      setError(null);
    }
  }, [open, supplier, contacts.length]);

  const save = async () => {
    const email = v.email.trim().toLowerCase();
    if (!v.full_name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return setError(tr("Fill in the name and a valid email address."));
    if (contacts.some((c) => c.email === email)) return setError(tr("This contact already exists."));
    try {
      await insert.mutateAsync({
        supplier_id: supplier.id,
        full_name: v.full_name.trim(),
        email,
        locale: v.locale,
        active: true,
      });
      toast.success(tr("Contact added. Invite them to send the sign-in link."));
      onOpenChange(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(
        /unique|duplicate/i.test(msg)
          ? tr("This email address is already a contact of another supplier.")
          : msg,
      );
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Add contact")}
      description={supplier.name}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button onClick={() => void save()} disabled={insert.isPending}>
            {tr("Add contact")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={tr("Name")} htmlFor="contact-name">
          <Input
            id="contact-name"
            value={v.full_name}
            onChange={(e) => setV({ ...v, full_name: e.target.value })}
          />
        </Field>
        <Field label={tr("Email")} htmlFor="contact-email">
          <Input
            id="contact-email"
            type="email"
            value={v.email}
            onChange={(e) => setV({ ...v, email: e.target.value })}
          />
        </Field>
        <Field
          label={tr("Language of the portal and mails")}
          htmlFor="contact-locale"
          error={error ?? undefined}
        >
          <NativeSelect
            id="contact-locale"
            value={v.locale}
            onChange={(e) => setV({ ...v, locale: e.target.value as "nl" | "en" })}
          >
            <option value="nl">Nederlands</option>
            <option value="en">English</option>
          </NativeSelect>
        </Field>
      </div>
    </Sheet>
  );
}
