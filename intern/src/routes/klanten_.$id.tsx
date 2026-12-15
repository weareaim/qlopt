import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Archive, ArchiveRestore, ExternalLink, Linkedin, Mail, Pencil, Phone, Plus, Star, Trash2 } from "lucide-react";
import { Page, PageHeader, PageLoading, NotFound, Section, Panel, EmptyState } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status";
import { cn } from "@/lib/utils";
import { addNote, archiveCompany, deleteNote } from "@/data/api";
import {
  formatDate,
  formatDateTime,
  formatEuro,
  stageOf,
  websiteHref,
  type Contact,
  type Deal,
  type TimelineItem,
} from "@/domain/crm";
import { useMe, useUsers } from "@/app/session";
import { CompanySheet } from "@/modules/crm/company-sheet";
import { ContactSheet } from "@/modules/crm/contact-sheet";
import { DealSheet } from "@/modules/crm/deal-sheet";
import { useAction, useCompany } from "@/modules/crm/hooks";
import { CompanyWork } from "@/modules/planning/company-work";

export const Route = createFileRoute("/klanten_/$id")({ component: CompanyPage });

function CompanyPage() {
  const { id } = Route.useParams();
  const q = useCompany(id);
  const users = useUsers().data ?? [];
  const [editing, setEditing] = React.useState(false);
  const [contact, setContact] = React.useState<Contact | "new" | null>(null);
  const [deal, setDeal] = React.useState<Deal | "new" | null>(null);
  const archive = useAction(
    (archived: boolean) => archiveCompany({ data: { id, archived } }),
    undefined,
  );

  if (q.isPending) return <PageLoading />;
  if (!q.data) return <NotFound what="Klant" back={{ to: "/klanten", label: "Klanten" }} />;
  const { company, contacts, deals, timeline } = q.data;
  const owner = users.find((u) => u.id === company.owner_id);

  return (
    <Page>
      <PageHeader
        back={{ to: "/klanten", label: "Klanten" }}
        eyebrow={company.archived_at ? "Gearchiveerd" : undefined}
        title={company.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {[company.sector, company.city].filter(Boolean).join(" · ")}
            {company.website ? (
              <a
                href={websiteHref(company.website)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                {company.website.replace(/^https?:\/\//, "")}
                <ExternalLink className="size-3.5" />
              </a>
            ) : null}
          </span>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil /> Bewerken
            </Button>
            <Button
              variant="quiet"
              disabled={archive.isPending}
              onClick={() => archive.mutate(!company.archived_at)}
            >
              {company.archived_at ? <ArchiveRestore /> : <Archive />}
              {company.archived_at ? "Terugzetten" : "Archiveren"}
            </Button>
          </>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <Section
            title="Kansen"
            aside={
              <Button size="sm" variant="secondary" onClick={() => setDeal("new")}>
                <Plus /> Nieuwe kans
              </Button>
            }
          >
            {deals.length === 0 ? (
              <p className="text-[14px] text-muted">Nog geen kansen voor deze klant.</p>
            ) : (
              <Panel>
                <ul>
                  {deals.map((d) => {
                    const s = stageOf(d.stage);
                    return (
                      <li key={d.id} className="border-b border-line last:border-0">
                        <button
                          type="button"
                          onClick={() => setDeal(d)}
                          className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-primary-tint/30"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold">{d.title}</div>
                            <div className="num text-[13px] text-muted">
                              {[
                                d.amount_once != null ? formatEuro(d.amount_once) : null,
                                d.amount_monthly ? `${formatEuro(d.amount_monthly)} p/m` : null,
                                d.expected_date ? formatDate(d.expected_date) : null,
                                d.owner_initials,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                            {d.stage === "afgewezen" && d.lost_reason ? (
                              <div className="mt-0.5 text-[13px] italic text-muted">{d.lost_reason}</div>
                            ) : null}
                          </div>
                          <StatusPill tone={s.tone}>{s.label}</StatusPill>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            )}
          </Section>

          <CompanyWork companyId={company.id} />

          <Section title="Tijdlijn">
            <Timeline companyId={company.id} items={timeline} />
          </Section>
        </div>

        <aside className="min-w-0">
          <Section
            title="Contactpersonen"
            aside={
              <Button size="sm" variant="secondary" onClick={() => setContact("new")}>
                <Plus /> Toevoegen
              </Button>
            }
          >
            {contacts.length === 0 ? (
              <EmptyState title="Nog geen contactpersonen" />
            ) : (
              <ul className="flex flex-col gap-2">
                {contacts.map((c) => (
                  <ContactCard key={c.id} contact={c} onEdit={() => setContact(c)} />
                ))}
              </ul>
            )}
          </Section>

          <Section title="Gegevens">
            <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2 text-[14px]">
              <dt className="text-muted">Eigenaar</dt>
              <dd>{owner ? owner.name : "Niemand"}</dd>
              <dt className="text-muted">Bron</dt>
              <dd>{company.source ?? "Onbekend"}</dd>
              <dt className="text-muted">Sinds</dt>
              <dd>{formatDate(company.created_at)}</dd>
            </dl>
            {company.notes ? (
              <p className="mt-4 whitespace-pre-wrap rounded-[var(--radius-control)] bg-surface p-3 text-[14px]">
                {company.notes}
              </p>
            ) : null}
          </Section>
        </aside>
      </div>

      <CompanySheet open={editing} onOpenChange={setEditing} company={company} />
      <ContactSheet
        open={contact != null}
        onOpenChange={(o) => !o && setContact(null)}
        companyId={company.id}
        contact={contact === "new" ? null : contact}
        firstContact={contacts.length === 0}
      />
      <DealSheet
        open={deal != null}
        onOpenChange={(o) => !o && setDeal(null)}
        companyId={company.id}
        deal={deal === "new" ? null : deal}
      />
    </Page>
  );
}

function ContactCard({ contact: c, onEdit }: { contact: Contact; onEdit: () => void }) {
  const link = "inline-flex min-h-8 items-center gap-1.5 text-[13.5px] text-primary hover:underline";
  return (
    <li className="rounded-[var(--radius-panel)] border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-semibold">
            {c.name}
            {c.is_primary ? <Star className="size-3.5 fill-accent text-accent" aria-label="Primair contact" /> : null}
          </div>
          {c.role ? <div className="text-[13px] text-muted">{c.role}</div> : null}
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="-mr-1.5 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-primary-tint hover:text-primary"
          title="Bewerken"
        >
          <Pencil className="size-4" />
          <span className="sr-only">{c.name} bewerken</span>
        </button>
      </div>
      <div className="mt-1.5 flex flex-col">
        {c.email ? (
          <a href={`mailto:${c.email}`} className={link}>
            <Mail className="size-3.5" /> <span className="truncate">{c.email}</span>
          </a>
        ) : null}
        {c.phone ? (
          <a href={`tel:${c.phone.replace(/\s/g, "")}`} className={link}>
            <Phone className="size-3.5" /> {c.phone}
          </a>
        ) : null}
        {c.linkedin ? (
          <a href={websiteHref(c.linkedin)} target="_blank" rel="noreferrer" className={link}>
            <Linkedin className="size-3.5" /> LinkedIn
          </a>
        ) : null}
      </div>
      {c.notes ? <p className="mt-2 whitespace-pre-wrap text-[13.5px] text-muted">{c.notes}</p> : null}
    </li>
  );
}

function Timeline({ companyId, items }: { companyId: string; items: TimelineItem[] }) {
  const me = useMe().data?.user;
  const [text, setText] = React.useState("");
  const add = useAction(() => addNote({ data: { company_id: companyId, text } }));
  const remove = useAction((noteId: string) => deleteNote({ data: { id: noteId } }));

  return (
    <div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await add.mutateAsync(undefined).catch(() => null)) setText("");
        }}
        className="mb-5"
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Notitie toevoegen: belafspraak, afspraak, inzicht…"
          aria-label="Notitie"
          className="min-h-20"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
          }}
        />
        <div className="mt-2 flex justify-end">
          <Button type="submit" size="sm" disabled={!text.trim() || add.isPending}>
            Notitie opslaan
          </Button>
        </div>
      </form>
      {items.length === 0 ? (
        <p className="text-[14px] text-muted">Nog niets vastgelegd.</p>
      ) : (
        <ol className="relative border-l border-line pl-5">
          {items.map((t) => (
            <li key={t.id} className="relative pb-4 last:pb-0">
              <span
                aria-hidden
                className={cn(
                  "absolute -left-[25px] top-1.5 size-2 rounded-full ring-4 ring-background",
                  t.kind === "notitie" ? "bg-primary" : "bg-line-strong",
                )}
              />
              <div className="flex items-baseline gap-2 text-[12.5px] text-muted">
                <span className="font-semibold text-foreground">{t.user_initials ?? "Systeem"}</span>
                <time dateTime={t.created_at}>{formatDateTime(t.created_at)}</time>
                {t.kind === "notitie" && t.user_id === me?.id ? (
                  <button
                    type="button"
                    className="ml-auto text-muted hover:text-bad"
                    title="Notitie verwijderen"
                    onClick={() => window.confirm("Notitie verwijderen?") && remove.mutate(t.id)}
                  >
                    <Trash2 className="size-3.5" />
                    <span className="sr-only">Notitie verwijderen</span>
                  </button>
                ) : null}
              </div>
              <p
                className={cn(
                  "mt-0.5 whitespace-pre-wrap text-[14px]",
                  t.kind === "gebeurtenis" && "text-muted",
                )}
              >
                {t.text}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
