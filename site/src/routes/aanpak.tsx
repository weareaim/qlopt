import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/aanpak")({
  head: () => ({
    meta: [
      { title: "Aanpak, Qlopt" },
      { name: "description", content: "Geen IT-project. In vier stappen staat Qlopt in je organisatie: scan, koppelen, inrichten en doorlopende begeleiding door kwaliteitsadviseurs." },
      { property: "og:title", content: "Aanpak, Qlopt" },
      { property: "og:description", content: "Geen IT-project. In vier stappen staat Qlopt in je organisatie: scan, koppelen, inrichten en doorlopende begeleiding door kwaliteitsadviseurs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AanpakPage,
});

function AanpakPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <h1>Geen IT-project.</h1>
          <p className="lede">We verkopen geen software die je zelf maar moet invullen. We richten Qlopt samen met je in, koppelen het aan wat je al hebt en blijven erbij tot het draait.</p>
        </div>
      </section>

      <section className="block" style={{"paddingTop": "0"}}>
        <div className="wrap">
          <h2 className="sr-only">Vier stappen</h2>
          <ol className="steps">
            <li><span className="when">Week 1</span><div><h3>Scan</h3><p>We brengen je systemen, processen en normen in kaart. Bestaande documenten en registraties halen we direct binnen, zodat je niet vanaf nul begint.</p></div></li>
            <li><span className="when">Week 2 tot 4</span><div><h3>Koppelen</h3><p>ERP, lab, mail en inloggen worden aangesloten. Vanaf dan komen gegevens vanzelf binnen en vervalt het dubbele invoeren.</p></div></li>
            <li><span className="when">Daarna</span><div><h3>Inrichten</h3><p>Het pakket wordt afgestemd op jouw risico's, grenswaarden en werkwijze. De assistent begint per taak als stagiair. Wil je hem een eigen naam geven? Dat kan.</p></div></li>
            <li><span className="when">Doorlopend</span><div><h3>Begeleiden</h3><p>We volgen wat de assistent vindt, stellen regels bij en voegen koppelingen toe.</p></div></li>
          </ol>
        </div>
      </section>

      <section className="block block--dark">
        <div className="wrap split">
          <div>
            <h2>Een pakket, plus mensen die het laten werken.</h2>
            <p className="lede">Je kiest de basis en de onderdelen die je nodig hebt. Onze adviseurs richten het in en begeleiden de invoering.</p>
          </div>
          <dl className="rows">
            <div><dt>De basis</dt><dd>Handboek of eigen handboek, takenoverzicht, dagelijkse bewaking, documenten en registraties.</dd></div>
            <div><dt>Onderdelen</dt><dd>Optionele aanvullende onderdelen zoals leveranciersportaal, machinevalidatie, productontwikkeling en meer.</dd></div>
            <div><dt>Prijs en implementatie</dt><dd>Qlopt koop je eenmalig: je krijgt blijvend gebruiksrecht op je eigen versie. Je gegevens, handboek en inrichting zijn van jou. De inrichting betaal je per gewerkte dag, het platform per maand op basis van het aantal verwerkte documenten. Meerwerk melden we altijd vooraf. <a href="/prijzen">Zie prijzen</a>.</dd></div>
          </dl>
        </div>
      </section>

      <section className="block">
        <div className="wrap split">
          <div>
            <h2>Wat we bij jou meten.</h2>
            <p className="lede">Vanaf de start, zodat je zwart op wit ziet wat Qlopt oplevert.</p>
          </div>
          <ul className="check">
            <li>Uren kwaliteitswerk per week, voor en na de start</li>
            <li>Het aandeel gegevens dat vanzelf binnenkomt in plaats van met de hand</li>
            <li>De tijd tot een compleet auditdossier</li>
            <li>Bevindingen bij de externe audit, en hoeveel Qlopt daarvan vooraf had gemeld</li>
          </ul>
        </div>
      </section>

      <section className="block block--rvs" id="vragen">
        <div className="wrap split">
          <div>
            <h2>Veelgestelde vragen</h2>
            <p className="lede">Staat je vraag er niet bij? Mail ons, we denken graag mee.</p>
          </div>
          <div className="faq">
            <details><summary>Vervangt Qlopt onze kwaliteitsmanager?</summary><p>Nee. Qlopt neemt het coördinatiewerk over: controleren, opvolgen, verwerken en voorbereiden. Je kwaliteitsmanager houdt de regie en krijgt tijd voor verbeteren. Heb je geen kwaliteitsmanager, dan vullen wij en de assistent samen een groot deel van die rol in, en beslis jij.</p></details>
            <details><summary>Hebben we een IT-afdeling nodig?</summary><p>Nee. Wij nemen de techniek en de koppelingen voor onze rekening. Heb je wel een IT-afdeling of externe IT-partner, dan stemmen we met hen af over inloggen, beveiliging en back-ups.</p></details>
            <details><summary>Wat als de AI een fout maakt?</summary><p>Daarom begint de assistent per taak als stagiair en krijgt hij pas meer ruimte als hij laat zien dat hij het kan. Besluiten over voedselveiligheid, vrijgave en goedkeuring neemt altijd een mens. Elke stap staat in een logboek en is terug te draaien.</p></details>
            <details><summary>Waar staat onze data?</summary><p>Hosting en back-ups staan in de EU. Documenten lezen we met AI van Anthropic, dat kan ook buiten de EU gebeuren. Er worden geen modellen getraind op jouw data. Je kunt op elk moment een volledige export maken.</p></details>
            <details><summary>Welke normen ondersteunen jullie?</summary><p>Qlopt ondersteunt de GFSI-normen, zoals BRCGS, IFS en FSSC 22000, en daarnaast ISO 9001, ISO 22000 en de levensmiddelenwetgeving.</p></details>
            <details><summary>Hoe snel draait het?</summary><p>De scan duurt een week, het koppelen twee tot drie weken. Daarna groeit de assistent per taak in zijn rol.</p></details>
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="wrap split split--mid">
          <h2>Begin met een kennismaking.</h2>
          <div>
            <p>Een uur, bij jou op locatie of online. We kijken samen naar je huidige systeem en zeggen eerlijk of Qlopt past.</p>
            <div className="btns"><a className="btn" href="/contact">Plan een kennismaking</a></div>
          </div>
        </div>
      </section>
    </>
  );
}
