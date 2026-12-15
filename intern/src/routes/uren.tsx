import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Download, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Page, PageHeader, Loading, Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { addTime, deleteTime, getHours } from "@/data/planning-api";
import { addDays, formatMinutes, parseDay, parseMinutes, shortDate, toCsv, weekNumber, weekStart } from "@/domain/planning";
import { useMe, useUsers } from "@/app/session";
import { useAction } from "@/modules/crm/hooks";
import { CompanyPicker } from "@/modules/planning/company-picker";
import { useToday } from "@/modules/planning/hooks";

export const Route = createFileRoute("/uren")({ component: Hours });

function Hours() {
  const today = useToday();
  const me = useMe().data?.user;
  const users = useUsers().data ?? [];
  const [monday, setMonday] = React.useState(() => weekStart(today));
  const sunday = addDays(monday, 6);
  const q = useQuery({ queryKey: ["hours", monday], queryFn: () => getHours({ data: { from: monday, to: sunday } }) });
  const rows = q.data ?? [];
  const remove = useAction((id: string) => deleteTime({ data: { id } }), "Verwijderd");

  const perUser = users.map((u) => ({ u, min: rows.filter((r) => r.user_id === u.id).reduce((s, r) => s + r.minutes, 0) }));
  const perCompany = Object.values(
    rows.reduce<Record<string, { name: string; min: number }>>((acc, r) => {
      const k = r.company_name ?? "Intern";
      acc[k] = { name: k, min: (acc[k]?.min ?? 0) + r.minutes };
      return acc;
    }, {}),
  ).sort((a, b) => b.min - a.min);
  const total = rows.reduce((s, r) => s + r.minutes, 0);

  function exportCsv() {
    const csv = toCsv([
      ["Datum", "Medewerker", "Klant", "Taak", "Minuten", "Uren", "Notitie"],
      ...rows.map((r) => [r.date, r.initials, r.company_name ?? "Intern", r.task_title ?? "", r.minutes, (r.minutes / 60).toFixed(2).replace(".", ","), r.note ?? ""]),
    ]);
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `uren-week-${weekNumber(monday)}-${monday.slice(0, 4)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <Page>
      <PageHeader
        title={`Uren week ${weekNumber(monday)}`}
        description={`${shortDate(monday)} tot en met ${shortDate(sunday)} · samen ${formatMinutes(total)}`}
        actions={
          <>
            <div className="flex">
              <Button variant="secondary" aria-label="Vorige week" onClick={() => setMonday(addDays(monday, -7))}>
                <ChevronLeft />
              </Button>
              <Button variant="quiet" onClick={() => setMonday(weekStart(today))} disabled={monday === weekStart(today)}>
                Deze week
              </Button>
              <Button variant="secondary" aria-label="Volgende week" onClick={() => setMonday(addDays(monday, 7))}>
                <ChevronRight />
              </Button>
            </div>
            <Button variant="secondary" onClick={exportCsv} disabled={!rows.length}>
              <Download /> CSV
            </Button>
          </>
        }
      />

      <AddHours />

      {q.isPending ? (
        <Loading />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Section title="Registraties">
            {rows.length === 0 ? (
              <p className="text-[14px] text-muted">Geen uren deze week.</p>
            ) : (
              <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
                <table className="w-full text-left text-[14px]">
                  <thead className="border-b border-line text-[12.5px] text-muted">
                    <tr>
                      <th className="px-4 py-2 font-semibold">Dag</th>
                      <th className="px-2 py-2 font-semibold">Wie</th>
                      <th className="px-2 py-2 font-semibold">Klant en taak</th>
                      <th className="px-2 py-2 text-right font-semibold">Tijd</th>
                      <th className="w-12" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-b border-line last:border-0">
                        <td className="px-4 py-2.5 capitalize">{parseDay(r.date).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric" })}</td>
                        <td className="px-2 py-2.5 font-semibold">{r.initials}</td>
                        <td className="px-2 py-2.5">
                          <div>{r.company_name ?? "Intern"}</div>
                          {r.task_title || r.note ? <div className="text-[12.5px] text-muted">{[r.task_title, r.note].filter(Boolean).join(" · ")}</div> : null}
                        </td>
                        <td className="num px-2 py-2.5 text-right">{formatMinutes(r.minutes)}</td>
                        <td className="pr-2">
                          {r.user_id === me?.id ? (
                            <button
                              type="button"
                              aria-label="Registratie verwijderen"
                              onClick={() => remove.mutate(r.id)}
                              className="flex size-11 items-center justify-center rounded-full text-muted hover:text-bad"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
          <aside>
            <Section title="Per persoon">
              <Totals items={perUser.map(({ u, min }) => ({ name: u.name, min }))} />
            </Section>
            <Section title="Per klant">
              <Totals items={perCompany} />
            </Section>
          </aside>
        </div>
      )}
    </Page>
  );
}

function Totals({ items }: { items: { name: string; min: number }[] }) {
  if (!items.length) return <p className="text-[14px] text-muted">Nog niets.</p>;
  return (
    <dl className="flex flex-col text-[14px]">
      {items.map((i) => (
        <div key={i.name} className="flex justify-between border-b border-line py-2 last:border-0">
          <dt>{i.name}</dt>
          <dd className="num font-semibold">{formatMinutes(i.min)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Uren schrijven zonder taak (overleg, reistijd). */
function AddHours() {
  const today = useToday();
  const [company, setCompany] = React.useState<string | null>(null);
  const [date, setDate] = React.useState(today);
  const [time, setTime] = React.useState("");
  const [note, setNote] = React.useState("");
  const minutes = parseMinutes(time);
  const save = useAction(() => addTime({ data: { company_id: company, minutes: minutes!, date, note } }), "Uren geschreven");
  return (
    <form
      className="mb-8 grid gap-3 rounded-[var(--radius-panel)] border border-line bg-surface p-4 md:grid-cols-[1.4fr_150px_120px_1fr_auto] md:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        if (minutes && (await save.mutateAsync(undefined).catch(() => null))) {
          setTime("");
          setNote("");
        }
      }}
      noValidate
    >
      <Field label="Klant" htmlFor="h-company">
        <CompanyPicker id="h-company" value={company} onChange={setCompany} />
      </Field>
      <Field label="Datum" htmlFor="h-date">
        <Input id="h-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Tijd" htmlFor="h-time" error={time && !minutes ? "Bijv. 45 of 1,5" : undefined}>
        <Input id="h-time" value={time} onChange={(e) => setTime(e.target.value)} placeholder="min" />
      </Field>
      <Field label="Notitie" htmlFor="h-note">
        <Input id="h-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bijv. overleg MV en JP" />
      </Field>
      <Button type="submit" disabled={!minutes || !date || save.isPending}>
        Schrijven
      </Button>
    </form>
  );
}
