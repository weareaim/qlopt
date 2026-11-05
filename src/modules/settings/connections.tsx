import { useReadySession } from "@/app/session";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status";
import { RowList, TabIntro } from "./parts";

const SOURCES = [
  {
    name: "Exact Online",
    kind: "ERP",
    text: "Brings in suppliers, purchase orders and batches so goods in and traceability need no retyping.",
  },
  {
    name: "AFAS",
    kind: "ERP",
    text: "Brings in employees and departments, and keeps suppliers and articles in step.",
  },
  {
    name: "Production planning app",
    kind: "Planning",
    text: "Tells the agent which lines ran, so missing monitoring records are judged against real production.",
  },
  {
    name: "Laboratory portal",
    kind: "Lab",
    text: "Imports lab results as soon as the laboratory reports them, ready for checking.",
  },
  {
    name: "Email",
    kind: "Messages",
    text: "Sends supplier requests, such as renewed certificates, from your own address.",
  },
  {
    name: "AI provider",
    kind: "AI",
    text: "Lets the agent read certificates and lab reports, and draft summaries for review.",
  },
];

export function ConnectionsTab() {
  const { demo } = useReadySession();
  return (
    <div className="max-w-[760px]">
      <Section title="Data storage">
        <RowList>
          <li className="flex items-center justify-between gap-4 px-4 py-3.5 md:px-5">
            <div className="min-w-0">
              <div className="text-[15px] font-medium">{demo ? "Demo, in this browser" : "Supabase"}</div>
              <div className="text-[13.5px] text-muted">
                {demo
                  ? "Sample data lives in this browser's storage only. Nothing is shared with other devices."
                  : "Records are stored in your organisation's Supabase database, protected per organisation."}
              </div>
            </div>
            <StatusPill tone={demo ? "warn" : "good"}>{demo ? "Demo mode" : "Live"}</StatusPill>
          </li>
        </RowList>
      </Section>

      <Section title="Data sources" className="mt-8">
        <TabIntro>
          Connections bring data in from the systems you already use, so people do not type it twice.
        </TabIntro>
        <RowList>
          {SOURCES.map((s) => (
            <li
              key={s.name}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between md:px-5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[15px] font-medium">{s.name}</span>
                  <span className="text-[13.5px] text-muted">{s.kind}, not connected</span>
                </div>
                <p className="mt-0.5 text-[13.5px] text-muted">{s.text}</p>
              </div>
              <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled
                  aria-label={`Connect ${s.name}, available in a later release`}
                >
                  Connect
                </Button>
                <span className="text-[12.5px] text-faint">Available in a later release</span>
              </div>
            </li>
          ))}
        </RowList>
      </Section>
    </div>
  );
}
