// Who fills in which question: role pills and the "required" mark, shared by the dossier and Settings.
// Roles are the sign-off disciplines of the checklist (template.signoffs). Until functions and departments
// live in the base of Qlopt (see the role document for Michiel), their names come from the checklist.
import * as React from "react";
import type { MvAssignment, MvTemplate } from "@/domain/types";
import { roleOptions } from "@/domain/machine-validation";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

/** Pills to choose roles (with onChange), or the chosen roles as small labels (without). */
export function RolePills({
  template,
  value,
  onChange,
  disabled,
}: {
  template: MvTemplate;
  value: string[] | undefined;
  onChange?: (roles: string[]) => void;
  disabled?: boolean;
}) {
  const chosen = value ?? [];
  const options = roleOptions(template);
  if (!onChange) {
    const shown = options.filter((o) => chosen.includes(o.key));
    if (!shown.length) return null;
    return (
      <span className="inline-flex flex-wrap gap-1">
        {shown.map((o) => (
          <span
            key={o.key}
            className="rounded-full border border-primary/40 bg-primary-tint px-2 py-0.5 text-[12px] text-primary"
          >
            {tr(o.label)}
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap gap-1" role="group" aria-label={tr("Roles")}>
      {options.map((o) => {
        const on = chosen.includes(o.key);
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(on ? chosen.filter((k) => k !== o.key) : [...chosen, o.key])}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[12.5px] transition-colors disabled:cursor-not-allowed",
              on
                ? "border-primary bg-primary text-white"
                : "border-line-strong text-muted hover:text-foreground",
            )}
          >
            {tr(o.label)}
          </button>
        );
      })}
    </span>
  );
}

export function RequiredMark({ part }: { part: MvAssignment }) {
  if (!part.required) return null;
  return (
    <span className="rounded-full border border-bad/40 bg-bad-tint px-2 py-0.5 text-[12px] text-bad">
      {tr("Mandatory")}
    </span>
  );
}

/** Role pills and the required mark next to a field, question or check in the dossier. */
export function AssignmentTags({ template, part }: { template: MvTemplate; part: MvAssignment }) {
  if (!part.required && !part.roles?.length) return null;
  return (
    <span className="mt-1 inline-flex flex-wrap items-center gap-1">
      <RolePills template={template} value={part.roles} />
      <RequiredMark part={part} />
    </span>
  );
}

/** "Show questions for" filter in the dossier. */
export function RoleFilter({
  template,
  value,
  onChange,
}: {
  template: MvTemplate;
  value: string | null;
  onChange: (role: string | null) => void;
}) {
  const options = roleOptions(template);
  const used = React.useMemo(() => {
    const keys = new Set<string>();
    const add = (p: MvAssignment) => p.roles?.forEach((r) => keys.add(r));
    template.fields.forEach(add);
    template.questions.forEach(add);
    template.groups.forEach((g) => g.items.forEach(add));
    return keys;
  }, [template]);
  if (!used.size) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[13.5px] text-muted">{tr("Show questions for")}</span>
      {[{ key: null as string | null, label: "All roles" }, ...options.filter((o) => used.has(o.key))].map(
        (o) => (
          <button
            key={o.key ?? "all"}
            type="button"
            aria-pressed={value === o.key}
            onClick={() => onChange(o.key)}
            className={cn(
              "rounded-full border px-3 py-1 text-[13px] transition-colors",
              value === o.key
                ? "border-primary bg-primary text-white"
                : "border-line-strong text-muted hover:text-foreground",
            )}
          >
            {o.key === null ? tr("All roles") : tr(o.label)}
          </button>
        ),
      )}
    </div>
  );
}
