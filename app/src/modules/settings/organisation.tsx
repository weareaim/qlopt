// Settings → Organisation, in parts: details, language and standards each save on their own,
// so they can be steps in the setup wizard. Module switches and the supplier portal switch save at once.
import * as React from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import type { ModuleKey, Organization } from "@/domain/types";
import { useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ReadOnlyNote, RowList } from "./parts";
import { LOCALES, tr, type Locale } from "@/lib/i18n";

export const STANDARDS = ["IFS Food 8", "BRCGS Food 9", "FSSC 22000", "ISO 22000", "Organic"];

/** Save part of the organisation and refresh the session, so the menu and texts follow at once. */
export function useSaveOrganisation() {
  const { organization, refresh } = useReadySession();
  const { update } = useTable("organizations");
  return async (patch: Partial<Organization>, message?: string) => {
    await update.mutateAsync({ id: organization.id, patch });
    await refresh();
    if (message) toast.success(message);
  };
}

function ReadOnly() {
  return <ReadOnlyNote>{tr("Only people who manage organisation settings can change this.")}</ReadOnlyNote>;
}

export function OrganisationDetails() {
  const { organization, can } = useReadySession();
  const editable = can("settings.manage");
  const save = useSaveOrganisation();
  const initial = React.useCallback(
    () => ({
      name: organization.name,
      legal_name: organization.legal_name ?? "",
      sites: (organization.sites ?? []).join(", "),
    }),
    [organization],
  );
  const [draft, setDraft] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => setDraft(initial()), [initial]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial());

  const submit = async () => {
    if (!draft.name.trim()) return void toast.error(tr("Add the organisation name"));
    setBusy(true);
    try {
      await save(
        {
          name: draft.name.trim(),
          legal_name: draft.legal_name.trim() || null,
          sites: draft.sites
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        },
        tr("Organisation saved"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[720px]">
      {!editable ? <ReadOnly /> : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={tr("Name")} htmlFor="org-name" required>
          <Input
            id="org-name"
            disabled={!editable}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </Field>
        <Field label={tr("Legal name")} htmlFor="org-legal">
          <Input
            id="org-legal"
            disabled={!editable}
            value={draft.legal_name}
            onChange={(e) => setDraft({ ...draft, legal_name: e.target.value })}
          />
        </Field>
        <Field
          label={tr("Sites")}
          htmlFor="org-sites"
          hint={tr("Separate sites with commas.")}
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
      {editable ? (
        <div className="mt-4 flex items-center gap-3">
          <Button onClick={submit} disabled={busy || !dirty}>
            {busy ? tr("Saving…") : tr("Save details")}
          </Button>
          {dirty ? (
            <Button variant="quiet" onClick={() => setDraft(initial())}>
              {tr("Discard changes")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function OrganisationLanguage() {
  const { organization, can } = useReadySession();
  const editable = can("settings.manage");
  const save = useSaveOrganisation();
  return (
    <div className="max-w-[720px]">
      {!editable ? <ReadOnly /> : null}
      <Field
        label={tr("Organisation language")}
        htmlFor="org-language"
        hint={tr(
          "The quality agent writes its findings in this language, and new people start in it. Everyone can still choose their own language in the account menu.",
        )}
      >
        <div className="sm:max-w-[260px]">
          <NativeSelect
            id="org-language"
            disabled={!editable}
            value={organization.language ?? "en"}
            onChange={(e) => void save({ language: e.target.value as Locale }, tr("Organisation saved"))}
          >
            {LOCALES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      </Field>
    </div>
  );
}

export function OrganisationStandards() {
  const { organization, can } = useReadySession();
  const editable = can("settings.manage");
  const save = useSaveOrganisation();
  const standards = organization.standards ?? [];
  const toggle = (s: string) =>
    void save(
      { standards: standards.includes(s) ? standards.filter((x) => x !== s) : [...standards, s] },
      tr("Organisation saved"),
    );
  return (
    <div className="max-w-[720px]">
      {!editable ? <ReadOnly /> : null}
      <div className="flex flex-wrap gap-2">
        {STANDARDS.map((s) => {
          const on = standards.includes(s);
          return (
            <button
              key={s}
              type="button"
              disabled={!editable}
              aria-pressed={on}
              onClick={() => toggle(s)}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] border px-4 text-[14px] transition-colors disabled:cursor-not-allowed",
                on
                  ? "border-primary bg-primary-tint text-primary"
                  : "border-line-strong bg-surface text-foreground hover:border-faint",
                !editable && !on && "opacity-60",
              )}
            >
              {on ? <Check className="size-4" /> : null}
              {tr(s)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Show or hide a module in the menu. Saves at once. */
export function ModuleSwitch({ module, label, id }: { module: ModuleKey; label: string; id?: string }) {
  const { organization, can } = useReadySession();
  const save = useSaveOrganisation();
  const on = organization.modules[module] !== false;
  return (
    <Switch
      id={id}
      aria-label={tr("{module} in the menu", { module: label })}
      disabled={!can("settings.manage")}
      checked={on}
      onCheckedChange={(c) =>
        void save(
          { modules: { ...organization.modules, [module]: c } },
          c ? tr("{module} switched on", { module: label }) : tr("{module} switched off", { module: label }),
        )
      }
    />
  );
}

export function SupplierReminders() {
  const { organization, can } = useReadySession();
  const editable = can("settings.manage");
  const save = useSaveOrganisation();
  const on = organization.modules.supplier_reminders === true;
  return (
    <div className="max-w-[720px]">
      {!editable ? <ReadOnly /> : null}
      <RowList>
        <li className="flex items-center justify-between gap-4 px-4 py-3 md:px-5">
          <label htmlFor="supplier-reminders" className="min-w-0">
            <span className="block text-[15px] font-medium">{tr("Email reminders to suppliers")}</span>
            <span className="block text-[13.5px] text-muted">
              {tr(
                "At most once every two weeks, contacts with documents to upload get a mail with the list. Off: you request documents yourself.",
              )}
            </span>
          </label>
          <Switch
            id="supplier-reminders"
            disabled={!editable}
            checked={on}
            onCheckedChange={(c) =>
              void save(
                { modules: { ...organization.modules, supplier_reminders: c } },
                `${tr("Email reminders to suppliers")}: ${c ? tr("on") : tr("off")}`,
              )
            }
          />
        </li>
      </RowList>
    </div>
  );
}
