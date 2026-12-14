// Settings, Connections: API keys for the ERP connection (/api/v1/articles, /api/v1/delivery-status).
// A key is shown once after creating; the database keeps only its hash. Revoking cannot be undone.
import * as React from "react";
import { Copy, KeyRound, Plus } from "lucide-react";
import { toast } from "sonner";
import { useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status";
import type { ApiKey } from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { downloadCsv } from "@/lib/csv";
import { RowList, TabIntro } from "./parts";

export function ApiKeysSection() {
  const { can, demo } = useReadySession();
  const editable = can("settings.manage") && !demo;
  const keys = (useRows("api_keys", { order: { column: "created_at", ascending: false } }).data ??
    []) as ApiKey[];
  const { update } = useTable("api_keys");
  const [open, setOpen] = React.useState(false);
  if (!can("settings.manage")) return null;
  const revoke = async (k: ApiKey) => {
    if (
      !window.confirm(tr("Revoke {name}? Systems that use this key lose access at once.", { name: k.name }))
    )
      return;
    try {
      await update.mutateAsync({ id: k.id, patch: { revoked_at: new Date().toISOString() } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Section
      title={tr("API keys")}
      className="mt-8"
      aside={
        editable ? (
          <Button variant="quiet" size="sm" onClick={() => setOpen(true)}>
            <Plus />
            {tr("New key")}
          </Button>
        ) : undefined
      }
    >
      <TabIntro>
        {tr(
          "Your ERP sends articles to /api/v1/articles and asks /api/v1/delivery-status whether a supplier may deliver a product group. Send the key as Bearer token.",
        )}{" "}
        {demo ? tr("Not available in demo mode.") : null}
      </TabIntro>
      {keys.length ? (
        <RowList>
          {keys.map((k) => (
            <li key={k.id} className="flex items-center gap-3 px-4 py-3 md:px-5">
              <KeyRound className="size-4 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium">{k.name}</p>
                <p className="num text-[13px] text-muted">
                  qk_{k.prefix}_… ·{" "}
                  {k.last_used_at
                    ? tr("Last used {date}", { date: formatDateTime(k.last_used_at) })
                    : tr("Not used yet")}
                </p>
              </div>
              {k.revoked_at ? (
                <StatusPill tone="neutral">{tr("Revoked")}</StatusPill>
              ) : editable ? (
                <Button variant="quiet" size="sm" onClick={() => void revoke(k)}>
                  {tr("Revoke")}
                </Button>
              ) : null}
            </li>
          ))}
        </RowList>
      ) : null}
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13.5px]">
        {!demo ? (
          <a className="text-primary" href="/api/export/delivery-status">
            {tr("Download delivery status (CSV)")}
          </a>
        ) : null}
        <button type="button" className="text-primary" onClick={exampleCsv}>
          {tr("Example list of articles (CSV)")}
        </button>
      </p>
      <NewKeySheet open={open} onClose={() => setOpen(false)} />
    </Section>
  );
}

/** The columns the ERP sends (also readable in Settings, Suppliers, Import). From Jan Posthumus' example. */
function exampleCsv() {
  downloadCsv(
    "example-articles.csv",
    [
      "leverancier_nummer",
      "leverancier_naam",
      "artikelnummer",
      "artikelomschrijving",
      "productgroep_code",
      "type",
      "tht_dagen",
      "ph",
      "aw",
    ],
    [
      [
        "100234",
        "Voorbeeld Vleeswaren BV",
        "800001",
        "Achterham gesneden 150g",
        "PG-001",
        "PL",
        "21",
        "6,2",
        "0,97",
      ],
      [
        "100234",
        "Voorbeeld Vleeswaren BV",
        "800002",
        "Salami gesneden 100g",
        "PG-001",
        "HANDEL",
        "60",
        "",
        "",
      ],
      ["100500", "Voorbeeld Groente BV", "800100", "Gesneden ui 1kg", "PG-002", "BEWERKING", "4", "", ""],
    ],
  );
}

function NewKeySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = React.useState("");
  const [key, setKey] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const { refetch } = useRows("api_keys");
  React.useEffect(() => {
    if (open) {
      setName("");
      setKey(null);
      setError(null);
    }
  }, [open]);
  if (!open) return null;
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const body = (await res.json()) as { key?: string; error?: string };
      if (!res.ok || !body.key) throw new Error(tr(body.error ?? "Something went wrong."));
      setKey(body.key);
      void refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={tr("New API key")}
      footer={
        key ? (
          <Button onClick={onClose}>{tr("Done")}</Button>
        ) : (
          <Button disabled={busy || !name.trim()} onClick={() => void create()}>
            {tr("Create key")}
          </Button>
        )
      }
    >
      {key ? (
        <div className="flex flex-col gap-3">
          <p className="text-[14px]">{tr("Copy the key now. It is not shown again.")}</p>
          <code className="num break-all rounded-[var(--radius-control)] bg-foreground/[0.04] px-3 py-2.5 text-[13px]">
            {key}
          </code>
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => void navigator.clipboard.writeText(key).then(() => toast.success(tr("Copied")))}
          >
            <Copy />
            {tr("Copy")}
          </Button>
        </div>
      ) : (
        <Field
          label={tr("Name")}
          htmlFor="key-name"
          hint={tr("For example the system that uses it.")}
          error={error ?? undefined}
        >
          <Input id="key-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="SAP" />
        </Field>
      )}
    </Sheet>
  );
}
