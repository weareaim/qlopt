import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Qlopt, de kwaliteitsassistent voor de (pet-)food" },
      { name: "description", content: "Elke dag auditklaar. Qlopt controleert registraties, jaagt leveranciers na, ziet afwijkingen vroeg en zet je auditdossier klaar. Jij houdt de regie." },
      { property: "og:title", content: "Qlopt, de kwaliteitsassistent voor de (pet-)food" },
      { property: "og:description", content: "Elke dag auditklaar. Qlopt controleert registraties, jaagt leveranciers na, ziet afwijkingen vroeg en zet je auditdossier klaar. Jij houdt de regie." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <h1>Elke dag auditklaar.</h1>
            <p className="lede">Qlopt is de kwaliteitsassistent voor producenten, handelaren en dienstverleners binnen de (pet-)food. Hij leest elke registratie, jaagt leveranciers na en ziet een afwijking voordat de auditor dat doet. Jij beslist.</p>
            <div className="btns">
              <a className="btn" href="/auditklaar-scan">Doe de Auditklaar-scan</a>
              <a className="btn btn--line" href="/product">Bekijk hoe het werkt</a>
            </div>
          </div>

          <div className="hero-visual" role="group" aria-label="Voorbeelden van wat Qlopt op een ochtend doet">
            <div className="panel" aria-hidden="true"></div>

            <article className="ai ai--doc">
              <div className="ai-head">
                <img src="/favicon.svg" alt="" width="30" height="30" />
                <div><div className="ai-title">Certificaat gelezen</div><div className="ai-sub">Uit de mail van de meelleverancier</div></div>
              </div>
              <div className="ai-body">
                <dl className="kv">
                  <dt>Norm</dt><dd>IFS Food versie 8</dd>
                  <dt>Geldig tot</dt><dd>12 maart 2027</dd>
                  <dt>Scope</dt><dd>Meel en bloem</dd>
                </dl>
                <span className="flag flag--green">Gearchiveerd, herinnering gepland</span>
              </div>
            </article>

            <article className="ai ai--main">
              <div className="ai-head">
                <img src="/favicon.svg" alt="" width="30" height="30" />
                <div><div className="ai-title">Qlopt, ochtendronde</div><div className="ai-sub">Vandaag 07:00, 46 registraties gecontroleerd</div></div>
              </div>
              <div className="ai-body">
                <div className="ai-item"><span className="ai-dot ai-dot--red"></span><div>Koelcel 2: zeven dagen op rij exact 3,0&nbsp;°C, steeds om 07:00 en met dezelfde paraaf. Gemeten of ingevuld?<div className="ai-actions"><span className="ai-btn ai-btn--solid">Vraag de ploegleider</span><span className="ai-btn">Bekijk de lijst</span></div></div></div>
                <div className="ai-item"><span className="ai-dot ai-dot--blue"></span><div>Analysecertificaat van het lab verwerkt: salmonella niet aangetoond in 25&nbsp;g. Gekoppeld aan batch 24-118.</div></div>
                <div className="ai-item"><span className="ai-dot"></span><div>Klacht uit de mail gehaald: haar in brood. Batch en twee eerdere klachten gevonden, een conceptantwoord staat klaar.<div className="ai-actions"><span className="ai-btn">Lees het concept</span></div></div></div>
              </div>
            </article>

            <article className="ai ai--label">
              <div className="ai-head">
                <img src="/favicon.svg" alt="" width="30" height="30" />
                <div><div className="ai-title">Etiket gecontroleerd</div><div className="ai-sub">Foto van lijn 2, kruidenbrood</div></div>
              </div>
              <div className="ai-body"><p style={{"margin": ".4rem 0 .5rem"}}>Selderij staat in de receptuur, maar niet vet in de ingrediëntenlijst.</p><span className="flag flag--red">Afwijking, ter beoordeling</span></div>
            </article>
          </div>
        </div>
      </section>

      <section className="block">
        <div className="wrap split">
          <div>
            <h2>Kwaliteit hangt nu aan Excel, papier en één persoon.</h2>
            <p className="lede">Dat werkt, tot de auditor komt of die ene persoon ziek is.</p>
          </div>
          <dl className="rows">
            <div><dt>Dubbel invoeren</dt><dd>Gegevens die al in het ERP, bij het lab of in de mail staan, worden opnieuw overgetypt.</dd></div>
            <div><dt>Achter de feiten aan</dt><dd>Een afwijking valt pas op als de grens al is overschreden of de klant belt.</dd></div>
            <div><dt>Weken auditstress</dt><dd>Het dossier wordt elk jaar opnieuw bij elkaar gezocht, in de weken voor de audit.</dd></div>
            <div><dt>Geen QA-manager te vinden</dt><dd>Goede kwaliteitsmensen zijn schaars. De vacature blijft open, het werk blijft liggen.</dd></div>
          </dl>
        </div>
      </section>

      <section className="block block--dark">
        <div className="wrap">
          <div className="head">
            <h2>Een assistent die elke dag zijn ronde loopt.</h2>
            <p className="lede">Geen vraagbaak die wacht tot je iets vraagt. Qlopt doet het coördinatiewerk dat nu blijft liggen, en laat je alleen zien wat aandacht vraagt.</p>
          </div>
          <div className="day">
            <div><time>07:00</time><h3>Ochtendronde</h3><p>Controleert alle registraties, metingen en documenten van gisteren en zet de uitzonderingen klaar.</p></div>
            <div><time>09:00</time><h3>Alles verwerken</h3><p>Leest analysecertificaten, klachten en mails die binnenkomen, en zet ze op de juiste plek.</p></div>
            <div><time>14:00</time><h3>Opvolgen</h3><p>Herinnert actie-eigenaren, mailt leveranciers en zit achter ontbrekende registraties aan.</p></div>
            <div><time>17:00</time><h3>Samenvatting</h3><p>Laat zien wat Qlopt zelf heeft gedaan, zodat jij kunt meelezen en terugdraaien.</p></div>
          </div>
        </div>
      </section>

      <section className="block">
        <div className="wrap">
          <div className="head">
            <h2>Wat Qlopt doet, en wat jij blijft doen.</h2>
            <p className="lede">Per taak is afgesproken wie wat doet. Een greep uit de taakcatalogus.</p>
          </div>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Taakverdeling tussen Qlopt en jou">
            <table className="spec">
              <thead><tr><th scope="col">Taak</th><th scope="col">Qlopt</th><th scope="col">Jij</th></tr></thead>
              <tbody>
                <tr><th scope="row">Registraties controleren</th><td>Leest alles van gisteren, meldt gaten aan de verantwoordelijke, toetst op echtheid</td><td className="you">Ziet alleen de uitzonderingen</td></tr>
                <tr><th scope="row">Trends in CCP- en labmetingen</th><td>Regelkaarten per meting, meldt een verschuiving voordat er een overschrijding is</td><td className="you">Besluit over de maatregel</td></tr>
                <tr><th scope="row">Leverancierscertificaten</th><td>Leest ze uit, bewaakt geldigheid en scope, vraagt verlopen documenten zelf op</td><td className="you">Belt als mailen niet werkt</td></tr>
                <tr><th scope="row">Labelcontrole</th><td>Toetst een foto van het etiket aan specificatie, allergenen en wetgeving</td><td className="you">Beslist bij een afwijking</td></tr>
                <tr><th scope="row">Klachten</th><td>Registreert met batch en historie, zoekt clusters, rekent tijd en kosten uit</td><td className="you">Beoordeelt en verstuurt het antwoord</td></tr>
                <tr><th scope="row">Externe audit</th><td>Bouwt het dossier per normeis en zet de auditmodus klaar voor het grote scherm</td><td className="you">Voert het gesprek</td></tr>
              </tbody>
            </table>
          </div>
          <p style={{"marginTop": "1.5rem"}}><a href="/product">Alle taken bekijken</a></p>
        </div>
      </section>

      <section className="block block--rvs">
        <div className="wrap">
          <div className="head">
            <h2>Begint als stagiair. Krijgt pas ruimte als hij laat zien dat hij het kan.</h2>
            <p className="lede">Net als een arts in opleiding krijgt Qlopt per taak een niveau. Jij ziet hoe goed hij presteert, en keurt elke stap omhoog goed.</p>
          </div>
          <div className="scale" role="list">
            <div role="listitem"><b>1</b><h3>Meekijken</h3><p>Doet het parallel. Alleen jouw werk telt.</p></div>
            <div role="listitem"><b>2</b><h3>Voorstellen</h3><p>Zet alles klaar, jij bevestigt.</p></div>
            <div role="listitem"><b>3</b><h3>Doen</h3><p>Voert uit en meldt het in de dagsamenvatting.</p></div>
            <div role="listitem"><b>4</b><h3>Zelfstandig</h3><p>Jij beoordeelt een steekproef van 10%.</p></div>
            <div role="listitem"><b>5</b><h3>Begeleiden</h3><p>Je ziet alleen de uitzonderingen.</p></div>
          </div>
          <div className="never"><p><strong>Nooit zelf, op geen enkel niveau:</strong> product vrijgeven, documenten goedkeuren, afwijkingen of klachten sluiten en grenswaarden wijzigen. Dat is technisch afgedwongen, niet alleen afgesproken.</p></div>
        </div>
      </section>

      <section className="block">
        <div className="wrap">
          <div className="head">
            <h2>Vier manieren om je kwaliteit te regelen.</h2>
          </div>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Vergelijking van vier manieren om kwaliteit te regelen">
            <table className="compare">
              <thead><tr><th scope="col"><span className="sr-only">Onderwerp</span></th><th scope="col">Excel en papier</th><th scope="col">Adviseur met handboek</th><th scope="col">Zware kwaliteitssoftware</th><th scope="col" className="us">Qlopt</th></tr></thead>
              <tbody>
                <tr><th scope="row">Gegevens</th><td>Met de hand, vaak dubbel</td><td>Met de hand</td><td>Handmatig, naast het ERP</td><td className="us">Komen vanzelf binnen</td></tr>
                <tr><th scope="row">Afwijkingen</th><td>Als het al mis is</td><td>Bij de volgende audit</td><td>Als iemand zoekt</td><td className="us">Elke dag gecontroleerd, trends vooraf gemeld</td></tr>
                <tr><th scope="row">Invoering</th><td>Geen</td><td>Weken, daarna stil</td><td>Een IT-project van maanden</td><td className="us">Ingericht en gekoppeld in weken, door ons</td></tr>
                <tr><th scope="row">Na de start</th><td>Hangt aan één persoon</td><td>Handboek in de kast</td><td>Licentie, verder zelf doen</td><td className="us">Wij leren je het zelf bijstellen, of doen het voor je</td></tr>
                <tr><th scope="row">Auditdossier</th><td>Weken zoeken</td><td>Dagen zoeken</td><td>Exporteren en aanvullen</td><td className="us">Elke dag compleet</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="block block--rvs">
        <div className="wrap split split--mid">
          <h2>Twee kwaliteitsadviseurs en een softwarebouwer.</h2>
          <div>
            <p className="lede">Maarten en Jan richten al meer dan 13 jaar (kwaliteits-)managementsystemen in binnen (pet-)food/non-food bedrijven. Michiel bouwt al twintig jaar software. Samen zorgen we dat het systeem werkt op jouw vloer, niet alleen op papier.</p>
            <p><a href="/team">Maak kennis met het team</a></p>
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="wrap split split--mid">
          <h2>Begin met een kennismaking.</h2>
          <div>
            <p>Je werkt direct met de makers. We richten Qlopt samen in op jouw risico's en werkwijze, en meten vanaf de start wat het oplevert.</p>
            <div className="btns">
              <a className="btn" href="/contact">Plan een kennismaking</a>
              <a className="btn btn--line" href="/auditklaar-scan">Eerst de scan doen</a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
