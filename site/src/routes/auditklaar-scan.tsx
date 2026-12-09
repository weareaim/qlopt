import { createFileRoute } from "@tanstack/react-router";
import { Scan } from "@/components/site/Scan";

export const Route = createFileRoute("/auditklaar-scan")({
  head: () => ({
    meta: [
      { title: "Auditklaar-scan, hoe auditklaar is jouw voedingsbedrijf? Qlopt" },
      { name: "description", content: "Tien vragen, drie minuten. Zie direct per onderdeel hoe auditklaar je voedingsbedrijf is, met drie concrete adviezen." },
      { property: "og:title", content: "Auditklaar-scan, hoe auditklaar is jouw voedingsbedrijf? Qlopt" },
      { property: "og:description", content: "Tien vragen, drie minuten. Zie direct per onderdeel hoe auditklaar je voedingsbedrijf is, met drie concrete adviezen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuditklaarScanPage,
});

function AuditklaarScanPage() {
  return (
    <>
      <section className="page-hero" style={{"paddingBottom": "2rem"}}>
        <div className="wrap split">
          <h1>Hoe auditklaar ben je vandaag?</h1>
          <p className="lede">Tien vragen, ongeveer drie minuten. Je ziet direct je score per onderdeel en drie adviezen waar je de meeste winst haalt. Je antwoorden blijven in je browser; we slaan niets op.</p>
        </div>
      </section>

      <section className="block" style={{"paddingTop": "0"}}>
        <div className="wrap" style={{"maxWidth": "820px"}}>
          <Scan />
          <p className="small" style={{"marginTop": "1.2rem"}}>De scan geeft een indicatie, geen auditoordeel. De vragen volgen de gangbare eisen uit BRCGS, IFS Food, FSSC 22000 en HACCP.</p>
        </div>
      </section>
    </>
  );
}
