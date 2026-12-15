import * as React from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { parseTaskList, saveTask } from "@/data/planning-api";
import type { ImportItem } from "@/domain/task-import";
import { useUsers } from "@/app/session";
import { errorMessage, useCompanies, useRefresh } from "@/modules/crm/hooks";

type Row = ImportItem & { key: number; include: boolean; state: "nieuw" | "bezig" | "klaar" | "fout" };

/**
 * Lijst plakken, de AI maakt er taakvoorstellen van, jij controleert ze per regel en maakt ze een voor een aan.
 * Met companyId krijgen regels zonder klant deze klant.
 */
export function ImportSheet({
  open,
  onOpenChange,
  companyId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId?: string;
}) {
  const users = useUsers().data ?? [];
  const companies = useCompanies().data ?? [];
  const refresh = useRefresh();
  const [text, setText] = React.useState("");
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [source, setSource] = React.useState<"ai" | "regels" | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [creating, setCreating] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setRows(null);
    setSource(null);
  }, [open]);

  async function analyse() {
    setBusy(true);
    try {
      const res = await parseTaskList({ data: { text } });
      setSource(res.source);
      if ("warning" in res && res.warning) toast.warning(`${res.warning} Omgezet met vaste regels.`);
      setRows(
        res.items.map((it, i) => ({
          ...it,
          company_id: it.company_id ?? companyId ?? null,
          key: i,
          include: true,
          state: "nieuw",
        })),
      );
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function createAll() {
    if (!rows) return;
    setCreating(true);
    let made = 0;
    for (const r of rows) {
      if (!r.include || r.state === "klaar") continue;
      update(r.key, { state: "bezig" });
      try {
        await saveTask({
          data: {
            title: r.title,
            company_id: r.company_id,
            deal_id: null,
            assignee_id: r.assignee_id,
            planned_on: r.planned_on,
            deadline: r.deadline,
            priority: r.priority,
            estimate_minutes: r.estimate_minutes,
            notes: null,
          },
        });
        update(r.key, { state: "klaar" });
        made++;
      } catch (e) {
        update(r.key, { state: "fout" });
        toast.error(`${r.title}: ${errorMessage(e)}`);
      }
    }
    setCreating(false);
    await refresh();
    if (made) toast.success(made === 1 ? "1 taak aangemaakt" : `${made} taken aangemaakt`);
    setRows((all) => {
      if (all && all.every((r) => !r.include || r.state === "klaar")) {
        setText("");
        onOpenChange(false);
      }
      return all;
    });
  }

  const update = (key: number, patch: Partial<Row>) =>
    setRows((all) => all?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
  const todo = rows?.filter((r) => r.include && r.state !== "klaar" && r.title.trim()).length ?? 0;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="Lijst omzetten naar taken"
      description={
        rows
          ? source === "ai"
            ? "Door AI voorgesteld. Controleer en pas aan waar nodig."
            : "Omgezet met vaste regels. Controleer en pas aan waar nodig."
          : "Eén taak per regel. Noem gerust een dag, datum, persoon (MD, MV, JP of pool), klant of duur."
      }
      footer={
        rows ? (
          <>
            <Button variant="secondary" className="md:mr-auto" disabled={creating} onClick={() => setRows(null)}>
              Terug naar de lijst
            </Button>
            <Button disabled={creating || todo === 0} onClick={createAll}>
              {creating ? "Bezig…" : `${todo} ${todo === 1 ? "taak" : "taken"} aanmaken`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Annuleren
            </Button>
            <Button disabled={busy || !text.trim()} onClick={analyse}>
              <Sparkles /> {busy ? "Verwerken…" : "Verwerken"}
            </Button>
          </>
        )
      }
    >
      {!rows ? (
        <Textarea
          aria-label="Lijst met taken"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="min-h-72 font-mono text-[14px]"
          placeholder={"- Offerte Slagerij Elburg nabellen vrijdag MV\n- ISO 27001 beleid opzetten 17-12 hoog\n- Website teksten nalopen morgen, pool, 30 min\n- Notulen overleg rondsturen"}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) void analyse();
          }}
        />
      ) : rows.length === 0 ? (
        <p className="text-[14.5px] text-muted">Geen taken gevonden in de lijst.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <li
              key={r.key}
              className={cn(
                "rounded-[12px] border p-3",
                r.state === "klaar" ? "border-good/40 bg-good-tint" : r.state === "fout" ? "border-bad/40 bg-bad-tint" : "border-line",
                !r.include && "opacity-50",
              )}
            >
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={`Taak ${i + 1} meenemen`}
                  className="size-5 shrink-0 accent-[var(--petrol)]"
                  checked={r.include}
                  disabled={r.state === "klaar" || creating}
                  onChange={(e) => update(r.key, { include: e.target.checked })}
                />
                <Input
                  aria-label={`Taak ${i + 1}`}
                  value={r.title}
                  disabled={r.state === "klaar" || creating}
                  onChange={(e) => update(r.key, { title: e.target.value })}
                />
                {r.state === "klaar" ? <span className="shrink-0 text-[13px] font-semibold text-good">Aangemaakt</span> : null}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 pl-7 md:grid-cols-4">
                <NativeSelect
                  aria-label={`Klant taak ${i + 1}`}
                  value={r.company_id ?? ""}
                  disabled={r.state === "klaar" || creating}
                  onChange={(e) => update(r.key, { company_id: e.target.value || null })}
                >
                  <option value="">Zonder klant</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
                <NativeSelect
                  aria-label={`Wie taak ${i + 1}`}
                  value={r.assignee_id ?? "pool"}
                  disabled={r.state === "klaar" || creating}
                  onChange={(e) => update(r.key, { assignee_id: e.target.value === "pool" ? null : e.target.value })}
                >
                  <option value="pool">Pool</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </NativeSelect>
                <Input
                  type="date"
                  aria-label={`Deadline taak ${i + 1}`}
                  value={r.deadline ?? ""}
                  disabled={r.state === "klaar" || creating}
                  onChange={(e) => update(r.key, { deadline: e.target.value || null })}
                />
                <NativeSelect
                  aria-label={`Prioriteit taak ${i + 1}`}
                  value={r.priority}
                  disabled={r.state === "klaar" || creating}
                  onChange={(e) => update(r.key, { priority: e.target.value as Row["priority"] })}
                >
                  <option value="laag">Laag</option>
                  <option value="normaal">Normaal</option>
                  <option value="hoog">Hoog</option>
                </NativeSelect>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
