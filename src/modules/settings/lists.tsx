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
import { tr } from "@/lib/i18n";

export const LISTS: { key: string; label: string; hint: string }[] = [
  {
    key: "complaint_category",
    get label() {
      return tr("Complaint categories");
    },
    get hint() {
      return tr("Used when registering and reporting complaints.");
    },
  },
  {
    key: "hold_reason",
    get label() {
      return tr("Hold reasons");
    },
    get hint() {
      return tr("Why product is placed on hold.");
    },
  },
  {
    key: "equipment_type",
    get label() {
      return tr("Equipment types");
    },
    get hint() {
      return tr("Kinds of measuring equipment.");
    },
  },
  {
    key: "maintenance_type",
    get label() {
      return tr("Maintenance types");
    },
    get hint() {
      return tr("Kinds of system maintenance.");
    },
  },
  {
    key: "sample_type",
    get label() {
      return tr("Sample types");
    },
    get hint() {
      return tr("Kinds of lab samples, linked to specifications.");
    },
  },
  {
    key: "activity_type",
    get label() {
      return tr("Activity types");
    },
    get hint() {
      return tr("Planned quality activities in the schedule.");
    },
  },
  {
    key: "department",
    get label() {
      return tr("Departments");
    },
    get hint() {
      return tr("Where people work and where records belong.");
    },
  },
  {
    key: "supplier_kind",
    get label() {
      return tr("Supplier kinds");
    },
    get hint() {
      return tr("How suppliers are grouped.");
    },
  },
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
      toast.error(tr('"{label}" is already in this list', { label }));
      return;
    }
    void run(
      async () => {
        await insert.mutateAsync({
          list_key: listKey,
          label,
          value: slug(label),
          sort: items.length,
          active: true,
        });
        setNewLabel("");
      },
      tr("{label} added", { label }),
    );
  };

  return (
    <div className="max-w-[720px]">
      {!editable ? (
        <ReadOnlyNote>{tr("Only people who manage organisation settings can change lists.")}</ReadOnlyNote>
      ) : null}
      <TabIntro>
        {tr(
          "The choices people pick from in forms. Deactivated items stay on existing records but are no longer offered.",
        )}
      </TabIntro>
      <Field label={tr("List")} htmlFor="list-key" hint={meta.hint}>
        <NativeSelect id="list-key" value={listKey} onChange={(e) => setListKey(e.target.value)}>
          {LISTS.map((l) => (
            <option key={l.key} value={l.key}>
              {l.label}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <Section
        title={meta.label}
        aside={tr("{n} active", { n: items.filter((i) => i.active).length })}
        className="mt-6"
      >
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
                  run(() => update.mutateAsync({ id: item.id, patch: { label } }), tr("Renamed"))
                }
                onActive={(active) =>
                  run(
                    () => update.mutateAsync({ id: item.id, patch: { active } }),
                    active
                      ? tr("{label} active again", { label: item.label })
                      : tr("{label} deactivated", { label: item.label }),
                  )
                }
              />
            ))}
          </RowList>
        ) : (
          <EmptyState title={tr("This list is empty")} text={tr("Add the first item below.")} />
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
              placeholder={tr("New item")}
              aria-label={tr("New item")}
            />
            <Button
              type="submit"
              variant="secondary"
              className="h-11 shrink-0"
              disabled={busy || !newLabel.trim()}
            >
              <Plus />
              {tr("Add")}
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
            aria-label={tr("Rename {label}", { label: item.label })}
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
              aria-label={tr("Move {label} up", { label: item.label })}
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={last || busy}
              onClick={() => onMove(1)}
              aria-label={tr("Move {label} down", { label: item.label })}
            >
              <ArrowDown />
            </Button>
          </div>
          <Switch
            checked={item.active}
            disabled={busy}
            onCheckedChange={(c) => void onActive(c)}
            aria-label={tr("{label} active", { label: item.label })}
          />
        </>
      ) : (
        <span className={cn("flex h-10 flex-1 items-center px-2 text-[15px]", !item.active && "text-muted")}>
          {item.label}
          {!item.active ? <span className="ml-2 text-[13px]">{tr("Inactive")}</span> : null}
        </span>
      )}
    </li>
  );
}
