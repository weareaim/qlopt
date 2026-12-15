import * as React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { Page, PageHeader, Loading, EmptyState } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatEuro } from "@/domain/crm";
import { CompanySheet } from "@/modules/crm/company-sheet";
import { useCompanies } from "@/modules/crm/hooks";

export const Route = createFileRoute("/klanten")({ component: Companies });

function Companies() {
  const [archived, setArchived] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const companies = useCompanies(archived);
  const navigate = useNavigate();

  const needle = q.trim().toLowerCase();
  const rows = (companies.data ?? []).filter(
    (c) =>
      !needle ||
      [c.name, c.city, c.sector, c.primary_contact].some((v) => v?.toLowerCase().includes(needle)),
  );

  return (
    <Page>
      <PageHeader
        title="Klanten"
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> Nieuwe klant
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam, plaats, sector of contact"
            className="pl-9"
            aria-label="Zoeken"
          />
        </div>
        <div role="tablist" className="flex rounded-[var(--radius-control)] border border-line-strong bg-surface p-0.5">
          {[
            { v: false, label: "Actief" },
            { v: true, label: "Archief" },
          ].map((t) => (
            <button
              key={t.label}
              role="tab"
              type="button"
              aria-selected={archived === t.v}
              onClick={() => setArchived(t.v)}
              className={cn(
                "h-9 rounded-[8px] px-3.5 text-[13.5px] font-semibold",
                archived === t.v ? "bg-primary-tint text-primary" : "text-muted hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {companies.isPending ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState
          title={needle ? "Geen klanten gevonden" : archived ? "Archief is leeg" : "Nog geen klanten"}
          action={
            !needle && !archived ? (
              <Button onClick={() => setCreating(true)}>
                <Plus /> Nieuwe klant
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
          <table className="w-full text-left text-[14.5px]">
            <thead className="hidden border-b border-line text-[12.5px] font-semibold text-muted md:table-header-group">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Klant</th>
                <th className="px-3 py-2.5 font-semibold">Contact</th>
                <th className="px-3 py-2.5 font-semibold">Open kansen</th>
                <th className="px-5 py-2.5 text-right font-semibold">Eigenaar</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr
                  key={c.id}
                  className="cursor-pointer border-b border-line last:border-0 hover:bg-primary-tint/30"
                  onClick={() => navigate({ to: "/klanten/$id", params: { id: c.id } })}
                >
                  <td className="px-5 py-3.5">
                    <Link
                      to="/klanten/$id"
                      params={{ id: c.id }}
                      className="font-semibold hover:text-primary"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {c.name}
                    </Link>
                    <div className="text-[13px] text-muted">
                      {[c.sector, c.city].filter(Boolean).join(" · ")}
                      <span className="md:hidden">
                        {c.primary_contact ? ` · ${c.primary_contact}` : ""}
                      </span>
                    </div>
                  </td>
                  <td className="hidden px-3 py-3.5 text-muted md:table-cell">{c.primary_contact ?? ""}</td>
                  <td className="num hidden px-3 py-3.5 md:table-cell">
                    {c.open_deals ? `${c.open_deals} · ${formatEuro(c.open_value)}` : <span className="text-faint">Geen</span>}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {c.owner_initials ? (
                      <span className="rounded-full bg-primary-tint px-2 py-0.5 text-[12px] font-semibold text-primary">
                        {c.owner_initials}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CompanySheet
        open={creating}
        onOpenChange={setCreating}
        onSaved={(id) => navigate({ to: "/klanten/$id", params: { id } })}
      />
    </Page>
  );
}
