// Settings, Machine validation: the organisation's own checklist (machine_validation_templates, 0021).
// Starts as a copy of the standard checklist; groups and checks can be added, changed and removed, and the
// classification questions reworded. A dossier keeps its own copy when it is created, so changes here never
// alter an existing dossier. Standard texts are English source texts (tr); own texts stay as typed.
import * as React from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { STANDARD_TEMPLATE, MV_CLASSES } from "@/domain/machine-validation";
import type { MachineValidationTemplateRow, MvAssignment, MvClass, MvTemplate } from "@/domain/types";
import { RolePills } from "@/modules/machine-validation/roles";
import { tr, trn } from "@/lib/i18n";
import { ReadOnlyNote, RowList, TabIntro } from "./parts";

type Group = MvTemplate["groups"][number];

/** Keep a standard text when it was shown translated and not changed; otherwise store what was typed. */
const keep = (shown: string, stored: string) => (shown === tr(stored) ? stored : shown.trim());

export function nextKey(base: string, taken: string[]): string {
  let n = 1;
  while (taken.includes(`${base}${n}`)) n++;
  return `${base}${n}`;
}

export function MachineValidationSetupTab({ part = "all" }: { part?: "all" | "questions" | "checks" }) {
  const { can } = useReadySession();
  const editable = can("equipment.release");
  const row = (useRows("machine_validation_templates").data ?? [])[0] as
    MachineValidationTemplateRow | undefined;
  const { insert, update } = useTable("machine_validation_templates");
  const t = row?.template ?? STANDARD_TEMPLATE;
  const [editGroup, setEditGroup] = React.useState<Group | "new" | null>(null);
  const [editQuestion, setEditQuestion] = React.useState<string | null>(null);

  const save = async (next: MvTemplate) => {
    const template = { ...next, version: `own-${new Date().toISOString().slice(0, 10)}` };
    try {
      if (row) await update.mutateAsync({ id: row.id, patch: { template } });
      else await insert.mutateAsync({ template });
      toast.success(tr("Checklist saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  const move = (i: number, d: -1 | 1) => {
    const groups = [...t.groups];
    const j = i + d;
    if (j < 0 || j >= groups.length) return;
    [groups[i], groups[j]] = [groups[j], groups[i]];
    void save({ ...t, groups });
  };

  return (
    <div className="max-w-[860px]">
      {part === "all" ? (
        <TabIntro>
          {tr(
            "The checklist for releasing a machine. A new dossier gets a copy of it; existing dossiers keep the checklist they started with.",
          )}
        </TabIntro>
      ) : null}
      {!editable ? (
        <ReadOnlyNote>{tr("Only people who may release equipment can change the checklist.")}</ReadOnlyNote>
      ) : null}

      {part !== "checks" ? (
        <Section
          title={part === "all" ? tr("Classification questions") : undefined}
          aside={
            editable && row ? (
              <Button
                variant="quiet"
                size="sm"
                onClick={() => {
                  if (window.confirm(tr("Replace your checklist by the standard checklist?")))
                    void save(STANDARD_TEMPLATE);
                }}
              >
                <RotateCcw />
                {tr("Back to standard")}
              </Button>
            ) : undefined
          }
        >
          <p className="mb-3 text-[14px] text-muted">
            {tr(
              "A yes on a class A question makes the machine class A; otherwise a yes on a class B question makes it class B.",
            )}
          </p>
          <RowList>
            {t.questions.map((q) => (
              <li key={q.key} className="flex items-start gap-3 px-4 py-3 md:px-5">
                <span className="mt-0.5 w-6 shrink-0 text-[13px] font-medium text-muted">{q.class}</span>
                <p className="min-w-0 flex-1 text-[14.5px]">{tr(q.text)}</p>
                {editable ? (
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-label={tr("Edit")}
                    onClick={() => setEditQuestion(q.key)}
                  >
                    <Pencil />
                  </Button>
                ) : null}
              </li>
            ))}
          </RowList>
        </Section>
      ) : null}

      {part !== "questions" ? (
        <Section
          title={part === "all" ? tr("Checks") : undefined}
          aside={
            editable ? (
              <Button variant="quiet" size="sm" onClick={() => setEditGroup("new")}>
                <Plus />
                {tr("Add group")}
              </Button>
            ) : undefined
          }
        >
          <RowList>
            {t.groups.map((g, i) => (
              <li key={g.key} className="flex items-start gap-3 px-4 py-3 md:px-5">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium">{tr(g.title)}</p>
                  <p className="text-[13px] text-muted">
                    {g.classes?.length
                      ? tr("Classes {classes}", { classes: g.classes.join(", ") })
                      : tr("All classes")}
                    {" · "}
                    {trn(g.items.length, "{n} check", "{n} checks")}
                  </p>
                </div>
                {editable ? (
                  <div className="flex shrink-0 gap-1">
                    <Button
                      variant="quiet"
                      size="sm"
                      aria-label={tr("Move up")}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="quiet"
                      size="sm"
                      aria-label={tr("Move down")}
                      disabled={i === t.groups.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button variant="quiet" size="sm" aria-label={tr("Edit")} onClick={() => setEditGroup(g)}>
                      <Pencil />
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </RowList>
        </Section>
      ) : null}

      <GroupSheet
        value={editGroup}
        template={t}
        onClose={() => setEditGroup(null)}
        onSave={(g, remove) => {
          const old = editGroup && editGroup !== "new" ? editGroup.key : null;
          const groups = remove
            ? t.groups.filter((x) => x.key !== old)
            : old
              ? t.groups.map((x) => (x.key === old ? g : x))
              : [...t.groups, g];
          if (!groups.length) return toast.error(tr("Keep at least one group."));
          void save({ ...t, groups });
          setEditGroup(null);
        }}
      />
      <QuestionSheet
        question={t.questions.find((q) => q.key === editQuestion) ?? null}
        onClose={() => setEditQuestion(null)}
        onSave={(text) => {
          void save({
            ...t,
            questions: t.questions.map((q) => (q.key === editQuestion ? { ...q, text } : q)),
          });
          setEditQuestion(null);
        }}
      />
    </div>
  );
}

function QuestionSheet({
  question,
  onClose,
  onSave,
}: {
  question: MvTemplate["questions"][number] | null;
  onClose: () => void;
  onSave: (text: string) => void;
}) {
  const [text, setText] = React.useState("");
  React.useEffect(() => setText(question ? tr(question.text) : ""), [question]);
  if (!question) return null;
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={tr("Class {c} question", { c: question.class })}
      footer={<Button onClick={() => text.trim() && onSave(keep(text, question.text))}>{tr("Save")}</Button>}
    >
      <Field label={tr("Question")} htmlFor="mvq-text">
        <Textarea id="mvq-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
    </Sheet>
  );
}

function GroupSheet({
  value,
  template,
  onClose,
  onSave,
}: {
  value: Group | "new" | null;
  template: MvTemplate;
  onClose: () => void;
  onSave: (g: Group, remove?: boolean) => void;
}) {
  const [title, setTitle] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [classes, setClasses] = React.useState<MvClass[]>([]);
  const [items, setItems] = React.useState<{ key: string | null; text: string; stored: string | null }[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!value) return;
    setError(null);
    const g = value === "new" ? null : value;
    setTitle(g ? tr(g.title) : "");
    setNotice(g?.notice ? tr(g.notice) : "");
    setClasses(g?.classes ?? []);
    setItems(
      g
        ? g.items.map((i) => ({ key: i.key, text: tr(i.text), stored: i.text }))
        : [{ key: null, text: "", stored: null }],
    );
  }, [value]);
  if (!value) return null;
  const old = value === "new" ? null : value;

  const submit = () => {
    const list = items.filter((i) => i.text.trim());
    if (!title.trim()) return setError(tr("Fill in the title."));
    if (!list.length) return setError(tr("Add at least one check."));
    const key =
      old?.key ??
      nextKey(
        "own",
        template.groups.map((g) => g.key),
      );
    const taken = list.map((i) => i.key).filter((k): k is string => !!k);
    const done: Group["items"] = [];
    for (const i of list) {
      const k = i.key ?? nextKey(`${key}.c`, [...taken, ...done.map((d) => d.key)]);
      done.push({ key: k, text: i.stored ? keep(i.text, i.stored) : i.text.trim() });
    }
    onSave({
      key,
      title: old ? keep(title, old.title) : title.trim(),
      ...(notice.trim() ? { notice: old?.notice ? keep(notice, old.notice) : notice.trim() } : {}),
      ...(classes.length && classes.length < 3 ? { classes } : {}),
      items: done,
    });
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={old ? tr("Edit group") : tr("Add group")}
      footer={
        <>
          {old ? (
            <Button
              variant="secondary"
              onClick={() => {
                if (window.confirm(tr("Remove this group from the checklist?"))) onSave(old, true);
              }}
            >
              <Trash2 />
              {tr("Remove")}
            </Button>
          ) : null}
          <Button onClick={submit}>{tr("Save")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={tr("Title")} htmlFor="mvg-title">
          <Input id="mvg-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={tr("Note")} htmlFor="mvg-notice">
          <Input id="mvg-notice" value={notice} onChange={(e) => setNotice(e.target.value)} />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[13.5px] font-medium">{tr("Applies to")}</legend>
          <div className="flex gap-4">
            {MV_CLASSES.map((c) => (
              <label key={c} className="flex items-center gap-2 text-[14px]">
                <input
                  type="checkbox"
                  checked={!classes.length || classes.includes(c)}
                  onChange={(e) => {
                    const all = classes.length ? classes : [...MV_CLASSES];
                    const next = e.target.checked ? [...all, c] : all.filter((x) => x !== c);
                    setClasses(MV_CLASSES.filter((x) => next.includes(x)));
                  }}
                />
                {tr("Class {c}", { c })}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={tr("Checks")} error={error ?? undefined}>
          <div className="flex flex-col gap-2">
            {items.map((i, n) => (
              <div key={n} className="flex items-start gap-2">
                <Textarea
                  aria-label={tr("Check {n}", { n: String(n + 1) })}
                  rows={2}
                  value={i.text}
                  onChange={(e) =>
                    setItems(items.map((x, m) => (m === n ? { ...x, text: e.target.value } : x)))
                  }
                />
                <Button
                  variant="quiet"
                  size="sm"
                  aria-label={tr("Remove")}
                  onClick={() => setItems(items.filter((_, m) => m !== n))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              variant="quiet"
              size="sm"
              onClick={() => setItems([...items, { key: null, text: "", stored: null }])}
            >
              <Plus />
              {tr("Add check")}
            </Button>
          </div>
        </Field>
      </div>
    </Sheet>
  );
}

type Part = "fields" | "questions" | "checks";

/** Settings, Machine validation: per field, question and check which role fills it in and whether it is required. */
export function MachineValidationRolesPanel() {
  const { can } = useReadySession();
  const editable = can("equipment.release");
  const row = (useRows("machine_validation_templates").data ?? [])[0] as
    MachineValidationTemplateRow | undefined;
  const { insert, update } = useTable("machine_validation_templates");
  const stored = row?.template ?? STANDARD_TEMPLATE;
  const [draft, setDraft] = React.useState<MvTemplate | null>(null);
  const t = draft ?? stored;
  const [saving, setSaving] = React.useState(false);

  const patch = (part: Part, key: string, p: MvAssignment) => {
    const set = <T extends { key: string }>(list: T[]) =>
      list.map((x) => (x.key === key ? { ...x, ...p } : x));
    setDraft({
      ...t,
      fields: part === "fields" ? set(t.fields) : t.fields,
      questions: part === "questions" ? set(t.questions) : t.questions,
      groups: part === "checks" ? t.groups.map((g) => ({ ...g, items: set(g.items) })) : t.groups,
    });
  };
  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const template = { ...draft, version: `own-${new Date().toISOString().slice(0, 10)}` };
    try {
      if (row) await update.mutateAsync({ id: row.id, patch: { template } });
      else await insert.mutateAsync({ template });
      setDraft(null);
      toast.success(tr("Checklist saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const fieldGroups = [...new Set(t.fields.map((f) => f.group))];
  const blocks: {
    key: string;
    title: string;
    part: Part;
    items: (MvAssignment & { key: string; label: string })[];
  }[] = [
    ...fieldGroups.map((g) => ({
      key: `fields-${g}`,
      title: tr("Machine data: {group}", { group: tr(g) }),
      part: "fields" as const,
      items: t.fields.filter((f) => f.group === g).map((f) => ({ ...f, label: f.label })),
    })),
    {
      key: "questions",
      title: tr("Classification questions"),
      part: "questions" as const,
      items: t.questions.map((q) => ({ ...q, label: q.text })),
    },
    ...t.groups.map((g, i) => ({
      key: `group-${g.key}`,
      title: `${i + 1}. ${tr(g.title)}`,
      part: "checks" as const,
      items: g.items.map((it) => ({ ...it, label: it.text })),
    })),
  ];

  return (
    <div className="max-w-[860px]">
      {!editable ? (
        <ReadOnlyNote>{tr("Only people who may release equipment can change the checklist.")}</ReadOnlyNote>
      ) : null}
      <p className="mb-2 text-[14px] text-muted">
        {tr(
          "Click per question the roles that fill it in. It is a guide: everyone can still fill it in, and people can filter on their own questions in the dossier.",
        )}
      </p>
      <p className="mb-4 text-[14px] text-muted">
        {tr(
          "Required: the dossier cannot be released until these are filled in. For a check this means a remark or an attachment as evidence.",
        )}
      </p>
      <div className="flex flex-col gap-2">
        {blocks.map((b) => {
          const required = b.items.filter((i) => i.required).length;
          return (
            <details key={b.key} className="rounded-[var(--radius-panel)] border border-line bg-surface">
              <summary className="flex cursor-pointer items-center gap-3 px-4 py-3 text-[14.5px] font-medium md:px-5">
                <span className="min-w-0 flex-1">{b.title}</span>
                {required ? (
                  <span className="text-[12.5px] text-bad">
                    {trn(required, "{n} required", "{n} required")}
                  </span>
                ) : null}
                <span className="text-[12.5px] text-muted">
                  {trn(b.items.length, "{n} question", "{n} questions")}
                </span>
              </summary>
              <ul className="border-t border-line">
                {b.items.map((i) => (
                  <li
                    key={i.key}
                    className="flex flex-col gap-2 border-t border-line px-4 py-2.5 first:border-t-0 md:flex-row md:items-center md:px-5"
                  >
                    <span className="min-w-0 flex-1 text-[14px]">{tr(i.label)}</span>
                    <RolePills
                      template={t}
                      value={i.roles}
                      disabled={!editable}
                      onChange={(roles) => patch(b.part, i.key, { roles })}
                    />
                    <label className="flex shrink-0 items-center gap-1.5 text-[13px]">
                      <input
                        type="checkbox"
                        disabled={!editable}
                        checked={Boolean(i.required)}
                        onChange={(e) => patch(b.part, i.key, { required: e.target.checked })}
                      />
                      {tr("Mandatory")}
                    </label>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
      {editable && draft ? (
        <div className="sticky bottom-0 mt-4 flex justify-end gap-2 border-t border-line bg-background py-3">
          <Button variant="quiet" onClick={() => setDraft(null)} disabled={saving}>
            {tr("Cancel")}
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {tr("Save")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
