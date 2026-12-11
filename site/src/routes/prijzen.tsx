import { createFileRoute, Link } from "@tanstack/react-router";

/* Prijzen staan niet op de site (besluit MD, dec 2026): alles op aanvraag.
   Het interne prijsmodel staat in het Qlopt-projectdocument "positionering en marketing". */

export const Route = createFileRoute("/prijzen")({
  head: () => ({
    meta: [
      { title: "Prijzen, Qlopt" },
      { name: "description", content: "Prijzen op aanvraag. Je betaalt een vaste maandprijs voor het hele bedrijf en eenmalig voor advies, inrichting en borging. Koppelingen en maatwerk op aanvraag." },
      { property: "og:title", content: "Prijzen, Qlopt" },
      { property: "og:description", content: "Prijzen op aanvraag. Een vaste maandprijs voor het hele bedrijf, plus eenmalig advies, inrichting en borging." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PrijzenPage,
});

function PrijzenPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <h1>Prijzen op aanvraag.</h1>
          <p className="lede">Elk bedrijf heeft andere risico's, normen en systemen. Daarom krijg je een voorstel op maat, na de scan of een kennismaking.</p>
        </div>
      </section>

      <section className="block" style={{ paddingTop: "0" }}>
        <div className="wrap plans">
          <article className="plan plan--main">
            <h2>Qlopt</h2>
            <p className="plan-for">Voor voedingsbedrijven met één productielocatie</p>
            <p className="price"><b>Op aanvraag</b> vaste prijs per maand, excl. btw</p>
            <ul className="check">
              <li>Alle registraties: goederenontvangst, labuitslagen, HACCP, klachten, blokkades, leveranciers, meetmiddelen, systeemonderhoud en QA/MT-overleg</li>
              <li>Documenten die Qlopt voor je leest en verwerkt</li>
              <li>Acties, documentbeheer en auditmodus</li>
              <li>Dagelijkse bewaking door de assistent</li>
              <li>Onbeperkt gebruikers</li>
              <li>Data in de EU, volledige export wanneer je wilt</li>
            </ul>
            <p className="small">Maandelijks opzegbaar.</p>
            <div className="btns"><Link className="btn" to="/contact">Vraag een voorstel aan</Link></div>
          </article>

          <article className="plan">
            <h2>Meerdere locaties</h2>
            <p className="plan-for">Voor groepen en bedrijven met meer dan één productielocatie</p>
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
            <h2>Inrichting en koppelingen op aanvraag.</h2>
            <p className="lede">Naast de maandprijs maken we vooraf een voorstel voor wat jouw bedrijf nodig heeft om met Qlopt te starten.</p>
          </div>
          <dl className="rows">
            <div><dt>Inrichting van de software</dt><dd>Op aanvraag. Eenmalig advies, inrichting en borging van de kwaliteit: scan, bestaande documenten inlezen, registraties en grenswaarden instellen, je team leren werken met Qlopt.</dd></div>
            <div><dt>Koppelingen</dt><dd>Op aanvraag. Koppelingen met je ERP, lab of mail, zodat gegevens niet dubbel ingevoerd worden.</dd></div>
            <div><dt>Meerwerk</dt><dd>Op aanvraag. Extra begeleiding of interne audits spreken we vooraf met je af.</dd></div>
          </dl>
        </div>
      </section>

      <section className="block" id="vragen">
        <div className="wrap split">
          <div>
            <h2>Veelgestelde vragen</h2>
            <p className="lede">Staat je vraag er niet bij? Mail ons op <a href="mailto:hallo@qlopt.nl">hallo@qlopt.nl</a>.</p>
          </div>
          <div className="faq">
            <details><summary>Waarom staan er geen prijzen op de site?</summary><p>De prijs hangt af van het aantal documenten dat Qlopt verwerkt, de koppelingen die je nodig hebt en de inrichting die past bij je norm. Na de scan of een kennismaking krijg je een voorstel met vaste bedragen.</p></details>
            <details><summary>Betaal ik per gebruiker of per module?</summary><p>Nee. Je betaalt één maandprijs voor het hele bedrijf, met onbeperkt gebruikers en alle registraties.</p></details>
            <details><summary>Wat zit er in de inrichting?</summary><p>Onze kwaliteitsadviseurs stemmen registraties, grenswaarden en taken af op jouw bedrijf en norm, lezen je bestaande documenten in en leren je team werken met Qlopt. Daarna borgen we samen dat het systeem blijft werken.</p></details>
            <details><summary>Kan ik maandelijks opzeggen?</summary><p>Ja. Bij opzeggen krijg je een volledige export van je registraties en documenten, zodat je auditdossier compleet blijft.</p></details>
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="wrap split split--mid">
          <h2>Vraag een voorstel aan.</h2>
          <div>
            <p>Doe de auditklaar-scan of plan een kennismaking. Daarna krijg je een voorstel op maat.</p>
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
