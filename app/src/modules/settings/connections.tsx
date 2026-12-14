import { useReadySession } from "@/app/session";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status";
import { RowList, TabIntro } from "./parts";
import { tr } from "@/lib/i18n";
import { ApiKeysSection } from "./api-keys";

const SOURCES = [
  {
    name: "Exact Online",
    kind: "ERP",
    get text() {
      return tr(
        "Brings in suppliers, purchase orders and batches so goods in and traceability need no retyping.",
      );
    },
  },
  {
    name: "AFAS",
    kind: "ERP",
    get text() {
      return tr("Brings in employees and departments, and keeps suppliers and articles in step.");
    },
  },
  {
    name: "Production planning app",
    kind: "Planning",
    get text() {
      return tr(
        "Tells the agent which lines ran, so missing monitoring records are judged by real production.",
      );
    },
  },
  {
    name: "Laboratory portal",
    kind: "Lab",
    get text() {
      return tr("Imports lab results as soon as the laboratory reports them, ready for checking.");
    },
  },
  {
    name: "Email",
    kind: "Messages",
    get text() {
      return tr("Sends supplier requests, such as renewed certificates, from your own address.");
    },
  },
  {
    name: "AI provider",
    kind: "AI",
    get text() {
      return tr("Lets the agent read certificates and lab reports, and draft summaries for review.");
    },
  },
];

export function ConnectionsTab() {
  const { demo } = useReadySession();
  return (
    <div className="max-w-[760px]">
      <Section title={tr("Data storage")}>
        <RowList>
          <li className="flex items-center justify-between gap-4 px-4 py-3.5 md:px-5">
            <div className="min-w-0">
              <div className="text-[15px] font-medium">
                {demo ? tr("Demo, in this browser") : tr("Database")}
              </div>
              <div className="text-[13.5px] text-muted">
                {demo
                  ? tr(
                      "Sample data lives in this browser's storage only. Nothing is shared with other devices.",
                    )
                  : tr("Records are stored in the Qlopt database, protected per organisation.")}
              </div>
            </div>
            <StatusPill tone={demo ? "warn" : "good"}>{demo ? tr("Demo mode") : tr("Live")}</StatusPill>
          </li>
        </RowList>
      </Section>

      <Section title={tr("Data sources")} className="mt-8">
        <TabIntro>
          {tr("Connections bring data in from the systems you already use, so people do not type it twice.")}
        </TabIntro>
        <RowList>
          {SOURCES.map((s) => (
            <li
              key={s.name}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between md:px-5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[15px] font-medium">{tr(s.name)}</span>
                  <span className="text-[13.5px] text-muted">
                    {tr("{kind}, not connected", { kind: tr(s.kind) })}
                  </span>
                </div>
                <p className="mt-0.5 text-[13.5px] text-muted">{s.text}</p>
              </div>
              <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled
                  aria-label={tr("Connect {name}, available in a later release", { name: tr(s.name) })}
                >
                  {tr("Connect")}
                </Button>
                <span className="text-[12.5px] text-faint">{tr("Available in a later release")}</span>
              </div>
            </li>
          ))}
        </RowList>
      </Section>

      <ApiKeysSection />
    </div>
  );
}
