import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

/* Prijsmodel Qlopt (voorstel 11 dec 2026), naar het model van autoboeker.nl.
   Kostprijs plus 25%:
   - Inrichting: 10 adviesdagen x 1150 + 1,5 dag techniek (12 uur x 125) = 13.000, x 1,25 = 16.250.
   - Per jaar: hosting 750 + AI ca. 0,05 per document x 10.000 = 1.250, x 1,25 = 1.562 (130 p/m).
   - Extra document: 0,05 x 1,25 = 0,0625, afgerond 0,07.
   Wijzig de bedragen alleen hier; de voorbeelden en de rekenhulp volgen vanzelf. */
const MAANDPRIJS = 130;
const INBEGREPEN = 1000;
const PER_EXTRA = 0.07;
const ADVIESDAGEN = 10;
const TECHDAGEN = "1,5";
const DAGTARIEF = 1150;
const INRICHTING = 16250;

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
      { name: "description", content: `Eén prijs voor het hele bedrijf: ${euro(MAANDPRIJS)} per maand inclusief ${getal(INBEGREPEN)} verwerkte documenten, alle registraties en onbeperkt gebruikers. Maandelijks opzegbaar.` },
      { property: "og:title", content: "Prijzen, Qlopt" },
      { property: "og:description", content: `Eén prijs voor het hele bedrijf: ${euro(MAANDPRIJS)} per maand inclusief ${getal(INBEGREPEN)} verwerkte documenten. Maandelijks opzegbaar.` },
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
      <input
        id="docs"
        type="range"
        min={0}
        max={5000}
        step={50}
        value={docs}
        onChange={(e) => setDocs(Number(e.target.value))}
      />
      <div className="calc-scale" aria-hidden="true"><span>0</span><span>2.500</span><span>5.000</span></div>
      <dl className="calc-sum">
        <div><dt>Qlopt, inclusief {getal(INBEGREPEN)} documenten</dt><dd>{euro(MAANDPRIJS)}</dd></div>
        <div><dt>{getal(extra)} extra documenten à {euro(PER_EXTRA, 2)}</dt><dd>{euro(extra * PER_EXTRA)}</dd></div>
        <div className="calc-total"><dt>Per maand</dt><dd>{euro(totaal)}</dd></div>
        <div><dt>Per jaar</dt><dd>{euro(totaal * 12)}</dd></div>
        <div><dt>Eenmalig inrichten</dt><dd>{euro(INRICHTING)}</dd></div>
        <div className="calc-total"><dt>Eerste jaar</dt><dd>{euro(INRICHTING + totaal * 12)}</dd></div>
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
          <p className="lede">Je betaalt per maand voor de documenten die Qlopt voor je verwerkt. Gebruikers, registraties en modules rekenen we niet apart.</p>
        </div>
      </section>

      <section className="block" style={{ paddingTop: "0" }}>
        <div className="wrap plans">
          <article className="plan plan--main">
            <h2>Qlopt</h2>
            <p className="plan-for">Voor voedingsbedrijven met één productielocatie</p>
            <p className="price"><b>{euro(MAANDPRIJS)}</b> per maand, excl. btw</p>
            <ul className="check">
              <li>{getal(INBEGREPEN)} verwerkte documenten per maand</li>
              <li>Alle registraties: goederenontvangst, labuitslagen, HACCP, klachten, blokkades, leveranciers, meetmiddelen, systeemonderhoud en QA/MT-overleg</li>
              <li>Acties, documentbeheer en auditmodus</li>
              <li>Dagelijkse bewaking door de assistent</li>
              <li>Onbeperkt gebruikers</li>
              <li>Data in de EU, volledige export wanneer je wilt</li>
            </ul>
            <p className="small">Extra documenten: {euro(PER_EXTRA, 2)} per stuk. Maandelijks opzegbaar.</p>
            <div className="btns"><Link className="btn" to="/contact">Vraag een pilotplek aan</Link></div>
          </article>

          <article className="plan">
            <h2>Meerdere locaties</h2>
            <p className="plan-for">Voor groepen en bedrijven met meer dan één productielocatie</p>
            <p className="price"><b>Op maat</b></p>
            <ul className="check">
              <li>Alles uit Qlopt, per locatie en voor de groep samen</li>
              <li>Koppelingen met ERP en lab</li>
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
            <h2>Inrichten doen we samen.</h2>
            <p className="lede">Qlopt werkt pas als het past bij jouw risico's en werkwijze. Daarom begint elke klant met een vaste inrichting.</p>
          </div>
          <dl className="rows">
            <div><dt>Inrichting</dt><dd>Eenmalig {euro(INRICHTING)} excl. btw, inclusief {ADVIESDAGEN} adviesdagen van onze kwaliteitsadviseurs en {TECHDAGEN} dag technische inrichting: scan, bestaande documenten inlezen, registraties en grenswaarden instellen, je team leren werken met Qlopt.</dd></div>
            <div><dt>Extra adviesdagen</dt><dd>{euro(DAGTARIEF)} per dag excl. btw, voor koppelingen, extra begeleiding of interne audits. We melden meerwerk altijd vooraf.</dd></div>
            <div><dt>Begeleiding</dt><dd>Elk kwartaal bespreken we de resultaten met je. Dat zit in de maandprijs.</dd></div>
          </dl>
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
            <p className="lede">Staat je vraag er niet bij? Mail ons op <a href="mailto:hallo@qlopt.nl">hallo@qlopt.nl</a>.</p>
          </div>
          <div className="faq">
            <details><summary>Betaal ik per gebruiker of per module?</summary><p>Nee. Je betaalt één maandprijs voor het hele bedrijf, met onbeperkt gebruikers en alle registraties. Alleen het aantal verwerkte documenten bepaalt of er iets bij komt.</p></details>
            <details><summary>Wat gebeurt er als ik in een maand meer documenten heb?</summary><p>Dan betaal je {euro(PER_EXTRA, 2)} per extra document. Er is geen limiet en Qlopt blijft gewoon werken. Je ziet in Qlopt hoeveel documenten er die maand verwerkt zijn.</p></details>
            <details><summary>Kan ik maandelijks opzeggen?</summary><p>Ja. Bij opzeggen krijg je een volledige export van je registraties en documenten, zodat je auditdossier compleet blijft.</p></details>
            <details><summary>Waarom betaal ik eenmalig voor de inrichting?</summary><p>Omdat Qlopt geen software is die je zelf maar moet invullen. Onze adviseurs stemmen registraties, grenswaarden en taken af op jouw bedrijf en norm. Daarna draait het zonder dat je er steeds uren voor inkoopt.</p></details>
            <details><summary>Wat kost Qlopt voor meerdere locaties?</summary><p>Dat hangt af van het aantal locaties en de koppelingen die je nodig hebt. We maken een voorstel na een gesprek.</p></details>
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="wrap split split--mid">
          <h2>Weet waar je staat.</h2>
          <div>
            <p>Doe de auditklaar-scan of plan een kennismaking. Maandelijks opzegbaar, data altijd van jou.</p>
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
