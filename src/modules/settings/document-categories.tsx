import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { DocumentCategory } from "@/domain/types";
import { useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { EmptyState, Loading, Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { CATEGORY_ICONS, CategoryIcon } from "@/modules/documents/category-icon";
import { ReadOnlyNote, RowList, TabIntro } from "./parts";
import { tr, trn } from "@/lib/i18n";

/** "Prerequisite programmes" suggests "PP"; "Hygiene" suggests "HYG". */
export function suggestPrefix(name: string, taken: string[]): string {
  const words = name
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 || /\d/.test(w));
  const base =
    (words.length > 1 ? words.map((w) => w[0]).join("") : (words[0] ?? "DOC").slice(0, 3))
      .toUpperCase()
      .slice(0, 4) || "DOC";
  let candidate = base;
  for (let i = 2; taken.includes(candidate); i++) candidate = `${base}${i}`;
  return candidate;
}

export function DocumentCategoriesTab() {
  const { can } = useReadySession();
  const editable = can("settings.manage");
  const cats = useRows("document_categories", { order: { column: "number" } });
  const docs = useRows("documents").data ?? [];
  const [editing, setEditing] = React.useState<DocumentCategory | "new" | null>(null);
  const all = cats.data ?? [];

  return (
    <div className="max-w-[760px]">
      {!editable ? (
        <ReadOnlyNote>{tr("Only people who manage organisation settings can change this.")}</ReadOnlyNote>
      ) : null}
      <TabIntro>
        {tr(
          "The chapters of the quality manual. Each chapter has a prefix: new documents in it get the code PREFIX-01, PREFIX-02 and so on.",
        )}
      </TabIntro>
      <Section
        title={tr("Chapters")}
        aside={
          editable ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus />
              {tr("Add chapter")}
            </Button>
          ) : (
            all.length
          )
        }
      >
        {cats.isLoading ? (
          <Loading />
        ) : all.length ? (
          <RowList>
            {all.map((c) => {
              const count = docs.filter((d) => d.category_id === c.id).length;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => setEditing(c)}
                    className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors enabled:hover:bg-background md:px-5"
                  >
                    <CategoryIcon name={c.icon} className="size-10" />
                    <div className="min-w-0 flex-1">
                      <div className={cn("flex items-baseline gap-2", !c.active && "text-muted")}>
                        <span className="font-mono text-[13px] text-muted">
                          {String(c.number).padStart(2, "0")}
                        </span>
                        <span className="truncate text-[15px] font-medium">{tr(c.name)}</span>
                      </div>
                      <div className="truncate text-[13.5px] text-muted">
                        <span className="font-mono">{c.prefix}</span>
                        {", "}
                        {trn(count, "{n} document", "{n} documents")}
                      </div>
                    </div>
                    {!c.active ? <StatusPill tone="neutral">{tr("Inactive")}</StatusPill> : null}
                  </button>
                </li>
              );
            })}
          </RowList>
        ) : (
          <EmptyState title={tr("No chapters yet")} />
        )}
      </Section>
      <CategorySheet
        category={editing}
        all={all}
        documentCount={(id) => docs.filter((d) => d.category_id === id).length}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function CategorySheet({
  category,
  all,
  documentCount,
  onClose,
}: {
  category: DocumentCategory | "new" | null;
  all: DocumentCategory[];
  documentCount: (id: string) => number;
  onClose: () => void;
}) {
  const { insert, update } = useTable("document_categories");
  const isNew = category === "new";
  const existing = category && category !== "new" ? category : null;
  const blank = () => ({
    number: existing?.number ?? all.reduce((m, c) => Math.max(m, c.number), 0) + 1,
    name: existing ? tr(existing.name) : "",
    description: existing?.description ? tr(existing.description) : "",
    prefix: existing?.prefix ?? "",
    icon: existing?.icon ?? "folder",
    active: existing?.active ?? true,
  });
  const [v, setV] = React.useState(blank);
  const [prefixTouched, setPrefixTouched] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (category) {
      setV(blank());
      setPrefixTouched(!isNew);
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  const others = all.filter((c) => c.id !== existing?.id);
  const set = (patch: Partial<ReturnType<typeof blank>>) => setV((x) => ({ ...x, ...patch }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const prefix = v.prefix.trim().toUpperCase();
    const errs: Record<string, string> = {};
    if (!v.name.trim()) errs.name = tr("{field} is required", { field: tr("Name") });
    if (!/^[A-Z0-9&]{1,8}$/.test(prefix)) errs.prefix = tr("Use 1 to 8 capital letters or digits.");
    else if (others.some((c) => c.prefix === prefix))
      errs.prefix = tr("{code} is already in use", { code: prefix });
    if (!Number.isInteger(v.number) || v.number < 1) errs.number = tr("Use a whole number from 1.");
    else if (others.some((c) => c.number === v.number))
      errs.number = tr("{code} is already in use", { code: String(v.number) });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    // Keep the stored English default when its translation was left as it was.
    const name = existing && v.name.trim() === tr(existing.name) ? existing.name : v.name.trim();
    const description =
      existing?.description && v.description.trim() === tr(existing.description)
        ? existing.description
        : v.description.trim() || null;
    setBusy(true);
    try {
      const patch = { number: v.number, name, description, prefix, icon: v.icon, active: v.active };
      if (existing) await update.mutateAsync({ id: existing.id, patch });
      else await insert.mutateAsync(patch);
      toast.success(tr("Chapter saved"));
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const count = existing ? documentCount(existing.id) : 0;
  return (
    <Sheet
      open={category !== null}
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? tr("Add chapter") : tr("Edit chapter")}
      description={
        existing && count
          ? tr("Changing the prefix keeps existing codes; only new documents get the new prefix.")
          : undefined
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-[96px_1fr] gap-4">
          <Field label={tr("Number")} htmlFor="cat-number" error={errors.number}>
            <Input
              id="cat-number"
              type="number"
              min={1}
              step={1}
              value={v.number}
              onChange={(e) => set({ number: Number(e.target.value) })}
            />
          </Field>
          <Field label={tr("Name")} htmlFor="cat-name" required error={errors.name}>
            <Input
              id="cat-name"
              value={v.name}
              onChange={(e) =>
                set({
                  name: e.target.value,
                  ...(prefixTouched
                    ? {}
                    : {
                        prefix: suggestPrefix(
                          e.target.value,
                          others.map((c) => c.prefix),
                        ),
                      }),
                })
              }
            />
          </Field>
        </div>
        <Field
          label={tr("Prefix")}
          htmlFor="cat-prefix"
          error={errors.prefix}
          hint={tr("Codes in this chapter: {example}", { example: `${v.prefix || "…"}-01` })}
        >
          <Input
            id="cat-prefix"
            className="font-mono uppercase"
            maxLength={8}
            value={v.prefix}
            onChange={(e) => {
              setPrefixTouched(true);
              set({ prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9&]/g, "") });
            }}
          />
        </Field>
        <Field label={tr("Description")} htmlFor="cat-desc">
          <Textarea
            id="cat-desc"
            rows={2}
            value={v.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        </Field>
        <Field label={tr("Icon")}>
          <div role="radiogroup" aria-label={tr("Icon")} className="grid grid-cols-6 gap-2 sm:grid-cols-9">
            {Object.keys(CATEGORY_ICONS).map((name) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={v.icon === name}
                aria-label={name}
                onClick={() => set({ icon: name })}
                className={cn(
                  "rounded-[10px] border p-0.5 transition-colors",
                  v.icon === name ? "border-primary" : "border-transparent hover:border-line-strong",
                )}
              >
                <CategoryIcon name={name} className="size-10" />
              </button>
            ))}
          </div>
        </Field>
        {existing ? (
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="cat-active" className="text-[14px]">
              <span className="font-medium">{tr("Active")}</span>
              <span className="block text-[13px] text-muted">
                {tr("Inactive chapters are hidden from the overview; their documents stay findable.")}
              </span>
            </label>
            <Switch id="cat-active" checked={v.active} onCheckedChange={(c) => set({ active: c })} />
          </div>
        ) : null}
        <Button type="submit" disabled={busy}>
          {busy ? tr("Saving…") : isNew ? tr("Add chapter") : tr("Save chapter")}
        </Button>
      </form>
    </Sheet>
  );
}
