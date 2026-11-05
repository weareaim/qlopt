import * as React from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ListItem } from "@/domain/types";
import { useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { EmptyState, Loading, Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ReadOnlyNote, RowList, TabIntro } from "./parts";

export const LISTS: { key: string; label: string; hint: string }[] = [
  {
    key: "complaint_category",
    label: "Complaint categories",
    hint: "Used when registering and reporting complaints.",
  },
  { key: "hold_reason", label: "Hold reasons", hint: "Why product is placed on hold." },
  { key: "equipment_type", label: "Equipment types", hint: "Kinds of measuring equipment." },
  { key: "sample_type", label: "Sample types", hint: "Kinds of lab samples, linked to specifications." },
  { key: "activity_type", label: "Activity types", hint: "Planned quality activities in the schedule." },
  { key: "department", label: "Departments", hint: "Where people work and where records belong." },
  { key: "supplier_kind", label: "Supplier kinds", hint: "How suppliers are grouped." },
];

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

export function ListsTab() {
  const { can } = useReadySession();
  const editable = can("settings.manage");
  const [listKey, setListKey] = React.useState(LISTS[0].key);
  const q = useRows("list_items", { eq: { list_key: listKey }, order: { column: "sort" } });
  const { insert, update } = useTable("list_items");
  const [newLabel, setNewLabel] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const items = q.data ?? [];
  const meta = LISTS.find((l) => l.key === listKey)!;

  const run = async (fn: () => Promise<unknown>, message?: string) => {
    setBusy(true);
    try {
      await fn();
      if (message) toast.success(message);
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, dir: -1 | 1) => {
    const other = items[index + dir];
    const item = items[index];
    if (!other) return;
    // Write positions from the visible order, so duplicate sort values sort themselves out.
    void run(async () => {
      await update.mutateAsync({ id: item.id, patch: { sort: index + dir } });
      await update.mutateAsync({ id: other.id, patch: { sort: index } });
    });
  };

  const add = () => {
    const label = newLabel.trim();
    if (!label) return;
    if (items.some((i) => i.label.toLowerCase() === label.toLowerCase())) {
      toast.error(`"${label}" is already in this list`);
      return;
    }
    void run(async () => {
      await insert.mutateAsync({
        list_key: listKey,
        label,
        value: slug(label),
        sort: items.length,
        active: true,
      });
      setNewLabel("");
    }, `${label} added`);
  };

  return (
    <div className="max-w-[720px]">
      {!editable ? (
        <ReadOnlyNote>Only people who manage organisation settings can change lists.</ReadOnlyNote>
      ) : null}
      <TabIntro>
        The choices people pick from in forms. Deactivated items stay on existing records but are no longer
        offered.
      </TabIntro>
      <Field label="List" htmlFor="list-key" hint={meta.hint}>
        <NativeSelect id="list-key" value={listKey} onChange={(e) => setListKey(e.target.value)}>
          {LISTS.map((l) => (
            <option key={l.key} value={l.key}>
              {l.label}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <Section title={meta.label} aside={`${items.filter((i) => i.active).length} active`} className="mt-6">
        {q.isLoading ? (
          <Loading />
        ) : items.length ? (
          <RowList>
            {items.map((item, i) => (
              <ListRow
                key={item.id}
                item={item}
                first={i === 0}
                last={i === items.length - 1}
                editable={editable}
                busy={busy}
                onMove={(dir) => move(i, dir)}
                onRename={(label) =>
                  run(() => update.mutateAsync({ id: item.id, patch: { label } }), "Renamed")
                }
                onActive={(active) =>
                  run(
                    () => update.mutateAsync({ id: item.id, patch: { active } }),
                    active ? `${item.label} active again` : `${item.label} deactivated`,
                  )
                }
              />
            ))}
          </RowList>
        ) : (
          <EmptyState title="This list is empty" text="Add the first item below." />
        )}
        {editable ? (
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="New item"
              aria-label="New item"
            />
            <Button
              type="submit"
              variant="secondary"
              className="h-11 shrink-0"
              disabled={busy || !newLabel.trim()}
            >
              <Plus />
              Add
            </Button>
          </form>
        ) : null}
      </Section>
    </div>
  );
}

function ListRow({
  item,
  first,
  last,
  editable,
  busy,
  onMove,
  onRename,
  onActive,
}: {
  item: ListItem;
  first: boolean;
  last: boolean;
  editable: boolean;
  busy: boolean;
  onMove: (dir: -1 | 1) => void;
  onRename: (label: string) => Promise<void>;
  onActive: (active: boolean) => Promise<void>;
}) {
  const [label, setLabel] = React.useState(item.label);
  React.useEffect(() => setLabel(item.label), [item.label]);
  const commit = () => {
    const next = label.trim();
    if (!next) return setLabel(item.label);
    if (next !== item.label) void onRename(next);
  };

  return (
    <li className="flex items-center gap-2 py-1.5 pl-2 pr-3 md:pl-3 md:pr-4">
      {editable ? (
        <>
          <input
            value={label}
            aria-label={`Rename ${item.label}`}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") setLabel(item.label);
            }}
            className={cn(
              "h-10 min-w-0 flex-1 rounded-[8px] border border-transparent bg-transparent px-2 text-[15px] hover:border-line focus:border-primary focus:bg-surface focus:outline-none",
              !item.active && "text-muted line-through decoration-faint",
            )}
          />
          <div className="flex shrink-0 items-center">
            <Button
              variant="ghost"
              size="icon"
              disabled={first || busy}
              onClick={() => onMove(-1)}
              aria-label={`Move ${item.label} up`}
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={last || busy}
              onClick={() => onMove(1)}
              aria-label={`Move ${item.label} down`}
            >
              <ArrowDown />
            </Button>
          </div>
          <Switch
            checked={item.active}
            disabled={busy}
            onCheckedChange={(c) => void onActive(c)}
            aria-label={`${item.label} active`}
          />
        </>
      ) : (
        <span className={cn("flex h-10 flex-1 items-center px-2 text-[15px]", !item.active && "text-muted")}>
          {item.label}
          {!item.active ? <span className="ml-2 text-[13px]">Inactive</span> : null}
        </span>
      )}
    </li>
  );
}
