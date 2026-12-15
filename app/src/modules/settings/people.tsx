import * as React from "react";
import { Check, KeyRound, Plus } from "lucide-react";
import { toast } from "sonner";
import type { Permission, Person, Role } from "@/domain/types";
import { PERMISSION_LABELS } from "@/domain/permissions";
import { useListOptions, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { EmptyState, Loading, Section, PageLoading } from "@/components/app/page";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status";
import { cn } from "@/lib/utils";
import { ReadOnlyNote, RowList } from "./parts";
import { tr } from "@/lib/i18n";
import { setLoginPassword } from "@/app/accounts";
import { PasswordSheet } from "@/components/app/password-sheet";

const PERMISSIONS = Object.keys(PERMISSION_LABELS) as Permission[];
/** The administrator role always keeps every permission, so nobody locks the organisation out. */
const LOCKED_ROLE = "admin";

export function PeopleTab({ part = "all" }: { part?: "all" | "people" | "roles" }) {
  const { can, me, demo } = useReadySession();
  const editable = can("people.manage");
  const people = useRows("people", { order: { column: "full_name" } });
  const roles = useRows("roles");
  const [editing, setEditing] = React.useState<Person | "new" | null>(null);
  const [login, setLogin] = React.useState<Person | null>(null);
  // Logins exist only with the database backend; in the demo everyone signs in by picking a person.
  const manageLogins = editable && !demo;
  const roleName = (key: string) => roles.data?.find((r) => r.key === key)?.name ?? key;
  const all = people.data ?? [];
  const sorted = [...all].sort((a, b) => Number(b.active) - Number(a.active));

  return (
    <div>
      {!editable ? (
        <ReadOnlyNote>{tr("Only people who manage people and roles can change this.")}</ReadOnlyNote>
      ) : null}
      {part !== "roles" ? (
        <Section
          title={tr("People")}
          aside={
            editable ? (
              <Button size="sm" onClick={() => setEditing("new")}>
                <Plus />
                {tr("Add person")}
              </Button>
            ) : (
              tr("{n} active", { n: all.filter((p) => p.active).length })
            )
          }
        >
          {people.isLoading ? (
            <Loading />
          ) : sorted.length ? (
            <RowList>
              {sorted.map((p) => (
                <li key={p.id} className="flex items-center gap-2 pr-3 md:pr-4">
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => setEditing(p)}
                    className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors enabled:hover:bg-background md:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className={cn("truncate text-[15px] font-medium", !p.active && "text-muted")}>
                        {p.full_name}
                        {p.id === me.id ? (
                          <span className="ml-2 text-[13px] font-normal text-muted">{tr("You")}</span>
                        ) : null}
                      </div>
                      <div className="truncate text-[13.5px] text-muted">
                        {[roleName(p.role_key), p.department ? capitalise(p.department) : null, p.email]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    </div>
                    {!p.active ? (
                      <StatusPill tone="neutral">{tr("Inactive")}</StatusPill>
                    ) : !demo && !p.user_id ? (
                      <StatusPill tone="warn">{tr("No login yet")}</StatusPill>
                    ) : null}
                  </button>
                  {manageLogins && p.active ? (
                    <Button size="sm" variant="secondary" onClick={() => setLogin(p)}>
                      <KeyRound />
                      {p.user_id ? tr("Reset password") : tr("Create login")}
                    </Button>
                  ) : null}
                </li>
              ))}
            </RowList>
          ) : (
            <EmptyState title={tr("No people yet")} />
          )}
        </Section>
      ) : null}

      {part !== "people" ? (
        <RoleMatrix roles={roles.data ?? []} loading={roles.isLoading} editable={editable} />
      ) : null}

      <PasswordSheet
        open={login !== null}
        onOpenChange={(o) => !o && setLogin(null)}
        generate
        title={login?.user_id ? tr("Reset password") : tr("Create login")}
        description={
          login
            ? login.user_id
              ? tr("{name} signs in with {email} and this new password.", {
                  name: login.full_name,
                  email: login.email,
                })
              : tr(
                  "{name} can sign in with {email} and this password, and can change it later in the account menu.",
                  {
                    name: login.full_name,
                    email: login.email,
                  },
                )
            : undefined
        }
        submitLabel={login?.user_id ? tr("Save password") : tr("Create login")}
        onSubmit={async (password) => {
          if (!login) return null;
          const err = await setLoginPassword(login.id, password);
          if (!err) {
            toast.success(
              login.user_id
                ? tr("New password set for {name}", { name: login.full_name })
                : tr("Login created for {name}", { name: login.full_name }),
            );
            await people.refetch();
          }
          return err;
        }}
      />

      <PersonSheet
        person={editing}
        roles={roles.data ?? []}
        selfId={me.id}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function PersonSheet({
  person,
  roles,
  selfId,
  onClose,
}: {
  person: Person | "new" | null;
  roles: Role[];
  selfId: string;
  onClose: () => void;
}) {
  const { insert, update } = useTable("people");
  const departments = useListOptions("department");
  const isNew = person === "new";
  const self = !isNew && person?.id === selfId;
  const fields: FieldDef[] = [
    { name: "full_name", label: tr("Full name"), type: "text", required: true },
    {
      name: "email",
      label: tr("Email"),
      type: "email",
      required: true,
      placeholder: tr("name@company.com"),
      hint: tr("They sign in with this address."),
    },
    {
      name: "role_key",
      label: tr("Role"),
      type: "select",
      required: true,
      options: roles.map((r) => ({ value: r.key, label: tr(r.name) })),
    },
    {
      name: "department",
      label: tr("Department"),
      type: "select",
      options: withCurrent(
        departments.map((d) => ({ value: d.label.toLowerCase(), label: d.label })),
        !isNew && person ? person.department : null,
      ),
    },
    ...(!isNew && !self
      ? [
          {
            name: "active",
            label: tr("Active"),
            type: "switch",
            hint: tr("Inactive people cannot sign in and leave the pick lists."),
          } as FieldDef,
        ]
      : []),
  ];
  const initial = isNew ? { role_key: "viewer", active: true } : person ? { ...person } : {};

  return (
    <FormSheet
      open={person !== null}
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? tr("Add person") : tr("Edit person")}
      description={self ? tr("You cannot deactivate yourself.") : undefined}
      fields={fields}
      initial={initial}
      submitLabel={isNew ? tr("Add person") : tr("Save person")}
      onSubmit={async (v) => {
        const email = String(v.email ?? "")
          .trim()
          .toLowerCase();
        const patch: Partial<Person> = {
          full_name: String(v.full_name).trim(),
          email,
          role_key: String(v.role_key),
          department: (v.department as string | null) ?? null,
        };
        if (isNew) {
          await insert.mutateAsync({ ...patch, active: true, user_id: null });
          toast.success(tr("{name} added", { name: patch.full_name }));
        } else if (person) {
          await update.mutateAsync({
            id: person.id,
            patch: self ? patch : { ...patch, active: Boolean(v.active) },
          });
          toast.success(
            v.active === false && person.active
              ? tr("{name} deactivated", { name: patch.full_name })
              : tr("Person saved"),
          );
        }
      }}
    />
  );
}

function RoleMatrix({ roles, loading, editable }: { roles: Role[]; loading: boolean; editable: boolean }) {
  const { refresh } = useReadySession();
  const { update } = useTable("roles");
  const [busy, setBusy] = React.useState<string | null>(null);

  const toggle = async (role: Role, p: Permission) => {
    if (!editable || role.key === LOCKED_ROLE) return;
    const has = role.permissions.includes(p);
    const key = `${role.id}:${p}`;
    setBusy(key);
    try {
      await update.mutateAsync({
        id: role.id,
        patch: { permissions: has ? role.permissions.filter((x) => x !== p) : [...role.permissions, p] },
      });
      await refresh();
      toast.success(
        `${tr(role.name)}: ${has ? tr("removed") : tr("added")} ${tr(PERMISSION_LABELS[p]).toLowerCase()}`,
      );
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <PageLoading />;

  return (
    <Section title={tr("Roles and permissions")} aside={editable ? tr("Administrator keeps all") : undefined}>
      {/* Desktop: permissions as rows, roles as columns */}
      <div className="hidden overflow-x-auto rounded-[var(--radius-panel)] border border-line bg-surface md:block">
        <table className="w-full text-[14px]">
          <thead>
            <tr className="border-b border-line">
              <th className="px-5 py-3 text-left font-medium text-muted">{tr("Permission")}</th>
              {roles.map((r) => (
                <th key={r.id} className="px-3 py-3 text-center font-medium">
                  {tr(r.name)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {PERMISSIONS.map((p) => (
              <tr key={p}>
                <td className="px-5 py-2">{tr(PERMISSION_LABELS[p])}</td>
                {roles.map((r) => (
                  <td key={r.id} className="px-3 py-1 text-center">
                    <PermissionCell
                      on={r.permissions.includes(p)}
                      disabled={!editable || r.key === LOCKED_ROLE || busy !== null}
                      label={tr("{permission} for {role}", {
                        permission: tr(PERMISSION_LABELS[p]),
                        role: tr(r.name),
                      })}
                      onClick={() => toggle(r, p)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone: one role per section */}
      <div className="flex flex-col gap-5 md:hidden">
        {roles.map((r) => (
          <div key={r.id}>
            <h3 className="mb-2 text-[14px] font-medium">
              {tr(r.name)}
              <span className="ml-2 font-normal text-muted">
                {tr("{n} of {total}", { n: r.permissions.length, total: PERMISSIONS.length })}
              </span>
            </h3>
            <RowList>
              {PERMISSIONS.map((p) => (
                <li key={p} className="flex items-center justify-between gap-3 px-4 py-1">
                  <span className={cn("text-[14px]", !r.permissions.includes(p) && "text-muted")}>
                    {tr(PERMISSION_LABELS[p])}
                  </span>
                  <PermissionCell
                    on={r.permissions.includes(p)}
                    disabled={!editable || r.key === LOCKED_ROLE || busy !== null}
                    label={tr("{permission} for {role}", {
                      permission: tr(PERMISSION_LABELS[p]),
                      role: tr(r.name),
                    })}
                    onClick={() => toggle(r, p)}
                  />
                </li>
              ))}
            </RowList>
          </div>
        ))}
      </div>
    </Section>
  );
}

function PermissionCell({
  on,
  disabled,
  label,
  onClick,
}: {
  on: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-10 items-center justify-center rounded-full transition-colors enabled:hover:bg-foreground/[0.05] disabled:cursor-default"
    >
      {on ? (
        <Check className="size-[18px] text-primary" strokeWidth={2.25} />
      ) : (
        <span className="size-1.5 rounded-full bg-line-strong" aria-hidden />
      )}
    </button>
  );
}

function withCurrent(options: { value: string; label: string }[], current: string | null) {
  if (!current || options.some((o) => o.value === current)) return options;
  return [...options, { value: current, label: capitalise(current) }];
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
