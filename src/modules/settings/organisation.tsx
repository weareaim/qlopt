import * as React from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import type { ModuleKey, Organization } from "@/domain/types";
import { useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { PLAN, PRIMARY, RECORDS } from "@/app/nav";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ReadOnlyNote, RowList } from "./parts";

export const STANDARDS = ["IFS Food 8", "BRCGS Food 9", "FSSC 22000", "ISO 22000", "Organic"];

const MODULES = [...PRIMARY, ...RECORDS, ...PLAN].filter((n) => n.module) as {
  label: string;
  module: ModuleKey;
  description?: string;
}[];

export function OrganisationTab() {
  const { organization, can, refresh } = useReadySession();
  const { update } = useTable("organizations");
  const editable = can("settings.manage");
  const [draft, setDraft] = React.useState(() => toDraft(organization));
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => setDraft(toDraft(organization)), [organization]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(organization));

  const save = async () => {
    if (!draft.name.trim()) {
      toast.error("Add the organisation name");
      return;
    }
    setBusy(true);
    try {
      await update.mutateAsync({
        id: organization.id,
        patch: {
          name: draft.name.trim(),
          legal_name: draft.legal_name.trim() || null,
          sites: draft.sites
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          standards: draft.standards,
          modules: draft.modules,
        } satisfies Partial<Organization>,
      });
      await refresh();
      toast.success("Organisation saved");
    } finally {
      setBusy(false);
    }
  };

  const toggleStandard = (s: string) =>
    setDraft((d) => ({
      ...d,
      standards: d.standards.includes(s) ? d.standards.filter((x) => x !== s) : [...d.standards, s],
    }));

  return (
    <div className="max-w-[720px]">
      {!editable ? (
        <ReadOnlyNote>Only people who manage organisation settings can change this.</ReadOnlyNote>
      ) : null}
      <Section title="Details">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="org-name" required>
            <Input
              id="org-name"
              disabled={!editable}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </Field>
          <Field label="Legal name" htmlFor="org-legal">
            <Input
              id="org-legal"
              disabled={!editable}
              value={draft.legal_name}
              onChange={(e) => setDraft({ ...draft, legal_name: e.target.value })}
            />
          </Field>
          <Field
            label="Sites"
            htmlFor="org-sites"
            hint="Separate sites with commas."
            className="sm:col-span-2"
          >
            <Input
              id="org-sites"
              disabled={!editable}
              value={draft.sites}
              onChange={(e) => setDraft({ ...draft, sites: e.target.value })}
            />
          </Field>
        </div>
      </Section>

      <Section title="Standards in scope">
        <div className="flex flex-wrap gap-2">
          {STANDARDS.map((s) => {
            const on = draft.standards.includes(s);
            return (
              <button
                key={s}
                type="button"
                disabled={!editable}
                aria-pressed={on}
                onClick={() => toggleStandard(s)}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] border px-4 text-[14px] transition-colors disabled:cursor-not-allowed",
                  on
                    ? "border-primary bg-primary-tint text-primary"
                    : "border-line-strong bg-surface text-foreground hover:border-faint",
                  !editable && !on && "opacity-60",
                )}
              >
                {on ? <Check className="size-4" /> : null}
                {s}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Modules" aside="Off hides it from the menu">
        <RowList>
          {MODULES.map((m) => (
            <li key={m.module} className="flex items-center justify-between gap-4 px-4 py-3 md:px-5">
              <label htmlFor={`mod-${m.module}`} className="min-w-0">
                <span className="block text-[15px] font-medium">{m.label}</span>
                <span className="block text-[13.5px] text-muted">{m.description}</span>
              </label>
              <Switch
                id={`mod-${m.module}`}
                disabled={!editable}
                checked={draft.modules[m.module] !== false}
                onCheckedChange={(c) => setDraft({ ...draft, modules: { ...draft.modules, [m.module]: c } })}
              />
            </li>
          ))}
        </RowList>
      </Section>

      {editable ? (
        <div className="mt-6 flex items-center gap-3">
          <Button onClick={save} disabled={busy || !dirty}>
            {busy ? "Saving…" : "Save organisation"}
          </Button>
          {dirty ? (
            <Button variant="quiet" onClick={() => setDraft(toDraft(organization))}>
              Discard changes
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function toDraft(o: Organization) {
  return {
    name: o.name,
    legal_name: o.legal_name ?? "",
    sites: (o.sites ?? []).join(", "),
    standards: [...(o.standards ?? [])],
    modules: { ...o.modules },
  };
}
