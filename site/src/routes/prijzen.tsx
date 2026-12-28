import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

/* Maandprijs en prijs per document staan op de site; inrichting, koppelingen en meerwerk op aanvraag (MD, 11 dec 2026).
   Maandprijs = kostprijs plus 25%: hosting 750 + AI ca. 0,05 x 10.000 documenten = 1.250 per jaar, x 1,25 = 1.562 (130 p/m).
   Extra document: 0,05 x 1,25, afgerond 0,07. Wijzig de bedragen alleen hier. */
const MAANDPRIJS = 130;
const INBEGREPEN = 1000;
const PER_EXTRA = 0.07;
const VOORBEELDEN = [500, 1000, 1500, 2500, 5000];

function maandTotaal(documenten: number) {
  return MAANDPRIJS + Math.max(0, documenten - INBEGREPEN) * PER_EXTRA;
}

const euro = (n: number, decimals = 0) =>
  new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);

const getal = (n: number) => new Intl.NumberFormat("nl-NL").format(n);

export const Route = createFileRoute("/prijzen")({
  head: () => ({
    meta: [
      { title: "Prijzen, Qlopt" },
      { name: "description", content: `Eén prijs voor het hele bedrijf: ${euro(MAANDPRIJS)} per maand inclusief ${getal(INBEGREPEN)} verwerkte documenten. Eenmalige kosten op aanvraag.` },
      { property: "og:title", content: "Prijzen, Qlopt" },
      { property: "og:description", content: `Eén prijs voor het hele bedrijf: ${euro(MAANDPRIJS)} per maand inclusief ${getal(INBEGREPEN)} verwerkte documenten. Eenmalige kosten op aanvraag.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PrijzenPage,
});

function Rekenhulp() {
  const [docs, setDocs] = useState(850);
  const extra = Math.max(0, docs - INBEGREPEN);
  const totaal = maandTotaal(docs);
  return (
    <div className="calc">
      <label className="calc-label" htmlFor="docs">
        Documenten per maand <output htmlFor="docs">{getal(docs)}</output>
      </label>
      <input id="docs" type="range" min={0} max={5000} step={50} value={docs} onChange={(e) => setDocs(Number(e.target.value))} />
      <div className="calc-scale" aria-hidden="true"><span>0</span><span>2.500</span><span>5.000</span></div>
      <dl className="calc-sum">
        <div><dt>Qlopt, inclusief {getal(INBEGREPEN)} documenten</dt><dd>{euro(MAANDPRIJS)}</dd></div>
        <div><dt>{getal(extra)} extra documenten à {euro(PER_EXTRA, 2)}</dt><dd>{euro(extra * PER_EXTRA)}</dd></div>
        <div className="calc-total"><dt>Per maand</dt><dd>{euro(totaal)}</dd></div>
        <div><dt>Per jaar</dt><dd>{euro(totaal * 12)}</dd></div>
        <div><dt>Eenmalig: Qlopt, inrichting en koppelingen</dt><dd>Op aanvraag</dd></div>
      </dl>
      <p className="small">Alle bedragen exclusief btw.</p>
    </div>
  );
}

function PrijzenPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <h1>Eén prijs voor het hele bedrijf.</h1>
          <p className="lede">Je betaalt per maand voor de documenten die Qlopt voor je verwerkt. Gebruikers, registraties en modules rekenen we niet apart. De eenmalige kosten voor Qlopt, de inrichting en koppelingen spreken we vooraf met je af.</p>
        </div>
      </section>

      <section className="block" style={{ paddingTop: "0" }}>
        <div className="wrap plans">
          <article className="plan plan--main">
            <h2>Qlopt</h2>
            <p className="plan-for">Voor bedrijven met één locatie</p>
            <p className="price"><b>{euro(MAANDPRIJS)}</b> per maand, excl. btw</p>
            <ul className="check">
              <li>Alle registraties: goederenontvangst, labuitslagen, HACCP, klachten, blokkades, leveranciers, meetmiddelen, systeemonderhoud en QA/MT-overleg</li>
              <li>{getal(INBEGREPEN)} verwerkte documenten per maand</li>
              <li>Acties, documentbeheer en auditmodus</li>
              <li>Dagelijkse bewaking door de assistent</li>
              <li>Onbeperkt gebruikers</li>
              <li>Hosting en back-ups in de EU, volledige export wanneer je wilt</li>
            </ul>
            <p className="small">Extra documenten: {euro(PER_EXTRA, 2)} per stuk. Aanschaf van Qlopt en inrichting: eenmalig, op aanvraag*, bovenop de {euro(MAANDPRIJS)} per maand. Maandelijks opzegbaar.</p>
            <div className="btns"><Link className="btn" to="/contact">Vraag een voorstel aan</Link></div>
          </article>

          <article className="plan">
            <h2>Meerdere locaties</h2>
            <p className="plan-for">Voor groepen en bedrijven met meer dan één locatie</p>
            <p className="price"><b>Op aanvraag</b></p>
            <ul className="check">
              <li>Alles uit Qlopt, per locatie en voor de groep samen</li>
              <li>Eigen normpakket en grenswaarden per locatie</li>
              <li>Verwerkersovereenkomst en afspraken over beschikbaarheid</li>
              <li>Vaste contactpersoon</li>
            </ul>
            <div className="btns"><Link className="btn btn--line" to="/contact">Plan een gesprek</Link></div>
          </article>
        </div>
      </section>

      <section className="block block--dark">
        <div className="wrap split">
          <div>
            <h2>Eenmalige kosten op aanvraag.</h2>
            <p className="lede">Naast de maandprijs maken we vooraf een voorstel voor wat jouw bedrijf nodig heeft om met Qlopt te starten.</p>
          </div>
          <dl className="rows">
            <div><dt>Qlopt*</dt><dd>Op aanvraag. Eenmalig, voor blijvend gebruiksrecht op je eigen versie, met alle huidige modules. Je gegevens, handboek en inrichting zijn van jou. De basis van Qlopt blijft van ons.</dd></div>
            <div><dt>Inrichting van de software*</dt><dd>Op aanvraag. Eenmalig advies, inrichting en borging van de kwaliteit: scan, bestaande documenten inlezen, registraties en grenswaarden instellen, je team leren werken met Qlopt.</dd></div>
            <div><dt>Koppelingen</dt><dd>Op aanvraag. Koppelingen met je ERP, lab of mail, zodat gegevens niet dubbel ingevoerd worden.</dd></div>
            <div><dt>Meerwerk</dt><dd>Op aanvraag. Extra begeleiding of interne audits spreken we vooraf met je af.</dd></div>
          </dl>
        </div>
      </section>

      <section className="block block--rvs" id="agile">
        <div className="wrap">
          <div className="split" style={{ marginBottom: "2.5rem" }}>
            <h2>Je betaalt de dagen die we werken.</h2>
            <div>
              <p>Vooraf spreken we een maximum aantal dagen af. Zijn we eerder klaar, dan betaal je minder. Boven het maximum gaan we alleen verder na jouw akkoord.</p>
              <p>De inrichting doen we agile, in sprints van twee weken. De eisen van je norm liggen vast, de volgorde bepaal jij. We volgen daarbij de waarden van het <a href="https://agilemanifesto.org/iso/nl/manifesto.html" target="_blank" rel="noreferrer">Agile Manifest</a>.</p>
            </div>
          </div>
          <ol className="steps">
            <li><span className="when">Start van de sprint</span><div><h3>Kiezen</h3><p>Jij bepaalt welk onderdeel eerst komt, bijvoorbeeld leveranciers of klachten.</p></div></li>
            <li><span className="when">Twee weken</span><div><h3>Bouwen</h3><p>Wij richten het in, samen met je team en met je eigen registraties.</p></div></li>
            <li><span className="when">Einde van de sprint</span><div><h3>Laten zien</h3><p>Je ziet het werken op de vloer en zegt wat er anders moet.</p></div></li>
            <li><span className="when">Daarna</span><div><h3>Bijstellen</h3><p>Je gaat door, wisselt de volgorde of stopt. Je zit niet vast aan het hele traject.</p></div></li>
          </ol>
        </div>
      </section>

      <section className="block">
        <div className="wrap split">
          <div>
            <h2>Wat telt als document?</h2>
            <p>Een document is een bestand dat Qlopt leest en verwerkt tot een registratie: een pakbon, een leverancierscertificaat, een labrapport, een kalibratiecertificaat of een klachtmail. Eén document telt één keer, ook als er meerdere pagina's in zitten.</p>
            <p>Registraties die je zelf invult, tellen niet mee. Ook de dagelijkse bewaking, acties en de auditmodus rekenen we niet apart.</p>
          </div>
          <div className="table-scroll price-table">
            <table className="spec">
              <caption>Voorbeelden per maand</caption>
              <thead>
                <tr><th scope="col">Documenten</th><th scope="col">Berekening</th><th scope="col">Per maand</th></tr>
              </thead>
              <tbody>
                {VOORBEELDEN.map((n) => (
                  <tr key={n}>
                    <th scope="row">{getal(n)}</th>
                    <td>{n <= INBEGREPEN ? `Binnen de ${getal(INBEGREPEN)} inbegrepen documenten` : `${euro(MAANDPRIJS)} + ${getal(n - INBEGREPEN)} × ${euro(PER_EXTRA, 2)}`}</td>
                    <td className="lvl">{euro(maandTotaal(n))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="block block--rvs">
        <div className="wrap split">
          <div>
            <h2>Reken het uit.</h2>
            <p className="lede">Tel de pakbonnen, certificaten en labrapporten die je per maand ontvangt. Weet je het niet precies, dan tellen we het samen tijdens de scan.</p>
          </div>
          <Rekenhulp />
        </div>
      </section>

      <section className="block" id="vragen">
        <div className="wrap split">
          <div>
            <h2>Veelgestelde vragen</h2>
            <p className="lede">Staat je vraag er niet bij? <Link to="/contact">Neem contact op</Link>.</p>
          </div>
          <div className="faq">
            <details><summary>Waarom is de inrichting op aanvraag?</summary><p>De inrichting hangt af van je norm, je bestaande documenten en de koppelingen die je nodig hebt. Na de scan of een kennismaking krijg je een voorstel met een maximum aantal dagen en het bedrag dat daarbij hoort. Je betaalt alleen de dagen die we werken.</p></details>
            <details><summary>Betaal ik per gebruiker of per module?</summary><p>Nee. Je betaalt één maandprijs voor het hele bedrijf, met onbeperkt gebruikers en alle registraties. Alleen het aantal verwerkte documenten bepaalt of er iets bij komt.</p></details>
            <details><summary>Wat gebeurt er als ik in een maand meer documenten heb?</summary><p>Dan betaal je {euro(PER_EXTRA, 2)} per extra document. Er is geen limiet en Qlopt blijft gewoon werken. Je ziet in Qlopt hoeveel documenten er die maand verwerkt zijn.</p></details>
            <details><summary>Wat zit er in de inrichting?</summary><p>Onze kwaliteitsadviseurs stemmen registraties, grenswaarden en taken af op jouw bedrijf en norm, lezen je bestaande documenten in en leren je team werken met Qlopt. Daarna borgen we samen dat het systeem blijft werken.</p></details>
            <details><summary>Kan ik maandelijks opzeggen?</summary><p>Ja. Bij opzeggen krijg je een volledige export van je registraties en documenten, zodat je auditdossier compleet blijft.</p></details>
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="wrap split split--mid">
          <h2>Weet waar je staat.</h2>
          <div>
            <p>Doe de auditklaar-scan of plan een kennismaking. Daarna krijg je een voorstel voor de inrichting.</p>
            <div className="btns">
              <Link className="btn" to="/auditklaar-scan">Doe de scan</Link>
              <Link className="btn btn--line" to="/contact">Plan een kennismaking</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
