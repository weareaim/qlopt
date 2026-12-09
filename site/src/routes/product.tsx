import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/product")({
  head: () => ({
    meta: [
      { title: "Product, Qlopt kwaliteitsassistent" },
      { name: "description", content: "Hoe Qlopt werkt: de volledige taakcatalogus, auditmodus, AI-intake en verdiende autonomie. De mens beslist altijd." },
      { property: "og:title", content: "Product, Qlopt kwaliteitsassistent" },
      { property: "og:description", content: "Hoe Qlopt werkt: de volledige taakcatalogus, auditmodus, AI-intake en verdiende autonomie. De mens beslist altijd." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProductPage,
});

function ProductPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap split split--mid">
          <div>
            <h1>Van vraagbaak naar regisseur.</h1>
            <p className="lede">Qlopt wacht niet tot iemand iets vraagt. Hij loopt elke dag zijn ronde, zet taken met deadlines klaar en laat je alleen zien wat aandacht vraagt.</p>
            <div className="btns"><a className="btn" href="/contact">Vraag een demo aan</a><a className="btn btn--line" href="/auditklaar-scan">Doe de scan</a></div>
          </div>
          <figure className="sheet" aria-label="Voorbeeld van het takenoverzicht">
            <div className="sheet-top">
              <div><span>Locatie</span><b>Productie</b></div>
              <div><span>Datum</span><b>18 november 2026</b></div>
              <div><span>Auditklaar</span><b>92%</b></div>
            </div>
            <div className="sheet-title">Vandaag</div>
            <table>
              <thead><tr><th scope="col">Taak</th><th scope="col">Wie</th><th scope="col">Wanneer</th></tr></thead>
              <tbody>
                <tr><td><span className="flag flag--red">Besluit</span> Batch 24-118 geblokkeerd na afwijking CCP 2. Bewijs en opties staan klaar.</td><td>Kwaliteit</td><td>Nu</td></tr>
                <tr><td>Traceability test eipoeder, steekproef van 3 batches</td><td>Jan</td><td>14:00</td></tr>
                <tr><td>Nieuw etiket kruidenmix controleren, foto volstaat</td><td>Productie</td><td>Deze week</td></tr>
                <tr><td><span className="flag flag--blue">Gedaan</span> 3 analysecertificaten verwerkt, 2 leveranciers herinnerd</td><td>Qlopt</td><td>08:40</td></tr>
              </tbody>
            </table>
            <div className="sheet-foot"><span>4 taken, 1 besluit</span><span>Voorbeeld</span></div>
          </figure>
        </div>
      </section>

      <section className="block" style={{"paddingTop": "2rem"}}>
        <div className="wrap">
          <div className="head">
            <h2>De taakcatalogus</h2>
            <p className="lede">Alles wat een kwaliteitscoördinator in het MKB doet, met per taak wat Qlopt doet, wat jij doet en hoe ver Qlopt daarin mag groeien.</p>
            <p className="small">Niveau: het startniveau en het hoogste niveau dat de taak kan bereiken, op de schaal van 1 tot 5 hieronder.</p>
          </div>

          <div className="table-scroll" tabIndex={0} role="region" aria-label="Dagelijkse bewaking">
            <table className="spec">
              <caption>Dagelijkse bewaking</caption>
              <thead><tr><th scope="col">Taak</th><th scope="col">Qlopt</th><th scope="col">Jij</th><th scope="col">Niveau</th></tr></thead>
              <tbody>
                <tr><th scope="row">Registraties controleren</th><td>Controleert alles van gisteren op volledigheid en tijdigheid, meldt gaten aan de verantwoordelijke</td><td className="you">Ziet alleen de uitzonderingen</td><td className="lvl">3 tot 5</td></tr>
                <tr><th scope="row">Echtheid van registraties</th><td>Zoekt patronen van invullen zonder meten: steeds dezelfde waarde, alles op dezelfde minuut</td><td className="you">Spreekt de medewerker aan</td><td className="lvl">2 tot 3</td></tr>
                <tr><th scope="row">Trends in metingen</th><td>Regelkaarten op CCP-, temperatuur- en labmetingen, meldt verschuivingen vooraf</td><td className="you">Besluit over de maatregel</td><td className="lvl">3 tot 4</td></tr>
                <tr><th scope="row">Afwijking bij een CCP</th><td>Blokkeert de batch en maakt de afwijking aan met bewijs</td><td className="you">Beslist over de batch</td><td className="lvl">2 tot 2</td></tr>
                <tr><th scope="row">Steekproeven en traceability tests</th><td>Plant de steekproef, kiest batches, zet de tracering klaar</td><td className="you">Voert uit en beoordeelt</td><td className="lvl">2 tot 3</td></tr>
                <tr><th scope="row">Labelcontrole</th><td>Toetst een foto van het etiket aan specificatie, allergenen en wetgeving</td><td className="you">Beslist bij een afwijking</td><td className="lvl">2 tot 3</td></tr>
                <tr><th scope="row">Kalibratie en onderhoud</th><td>Plant, herinnert en verwerkt certificaten</td><td className="you">Laat uitvoeren</td><td className="lvl">3 tot 4</td></tr>
              </tbody>
            </table>
          </div>

          <div className="table-scroll" tabIndex={0} role="region" aria-label="Leveranciers en grondstoffen">
            <table className="spec">
              <caption>Leveranciers en grondstoffen</caption>
              <thead><tr><th scope="col">Taak</th><th scope="col">Qlopt</th><th scope="col">Jij</th><th scope="col">Niveau</th></tr></thead>
              <tbody>
                <tr><th scope="row">Certificaten en specificaties</th><td>Leest ze, controleert geldigheid en scope, archiveert</td><td className="you">Bevestigt bij twijfel</td><td className="lvl">2 tot 4</td></tr>
                <tr><th scope="row">Verlopen documenten</th><td>Mailt de leverancier en volgt op tot het binnen is</td><td className="you">Belt als mailen niet werkt</td><td className="lvl">2 tot 4</td></tr>
                <tr><th scope="row">Risicoanalyse per grondstof</th><td>Brengt gevaren in kaart, zoals salmonella bij ei, en vraagt de leverancier om bewijs van beheersing</td><td className="you">Stelt de analyse vast</td><td className="lvl">2 tot 3</td></tr>
                <tr><th scope="row">Goederenontvangst</th><td>Toetst temperatuur, certificaat en leverancierstatus</td><td className="you">Beslist bij een afwijking</td><td className="lvl">2 tot 3</td></tr>
                <tr><th scope="row">Leveranciersbeoordeling</th><td>Stelt een scorekaart op uit klachten, afkeur en documenten</td><td className="you">Keurt goed of af</td><td className="lvl">2 tot 2</td></tr>
                <tr><th scope="row">Signalen van buiten</th><td>Koppelt meldingen uit RASFF en van de NVWA aan eigen grondstoffen</td><td className="you">Besluit over actie</td><td className="lvl">3 tot 4</td></tr>
              </tbody>
            </table>
          </div>

          <div className="table-scroll" tabIndex={0} role="region" aria-label="Klachten en afwijkingen">
            <table className="spec">
              <caption>Klachten en afwijkingen</caption>
              <thead><tr><th scope="col">Taak</th><th scope="col">Qlopt</th><th scope="col">Jij</th><th scope="col">Niveau</th></tr></thead>
              <tbody>
                <tr><th scope="row">Klacht registreren</th><td>Haalt de klacht uit mail of telefoonnotitie, zoekt batch en eerdere klachten</td><td className="you">Controleert</td><td className="lvl">2 tot 4</td></tr>
                <tr><th scope="row">Analyse en antwoord</th><td>Schrijft een concept-oorzaakanalyse en een conceptantwoord aan de klant</td><td className="you">Beoordeelt en verstuurt</td><td className="lvl">2 tot 3</td></tr>
                <tr><th scope="row">Clusters herkennen</th><td>Groepeert klachten naar batch, grondstof en tijd</td><td className="you">Besluit over onderzoek</td><td className="lvl">3 tot 4</td></tr>
                <tr><th scope="row">Kosten en doorlooptijd</th><td>Legt tijd en kosten per klacht vast en rapporteert ze</td><td className="you">Stuurt bij</td><td className="lvl">3 tot 4</td></tr>
                <tr><th scope="row">Afwijking en CAPA</th><td>Stelt een oorzaak met bewijs voor, en een actie met eigenaar en termijn</td><td className="you">Beslist en sluit af, met vier ogen</td><td className="lvl">2 tot 2</td></tr>
                <tr><th scope="row">Acties bewaken</th><td>Herinnert eigenaren en escaleert bij overschrijding</td><td className="you">Spreekt aan</td><td className="lvl">3 tot 5</td></tr>
              </tbody>
            </table>
          </div>

          <div className="table-scroll" tabIndex={0} role="region" aria-label="Documenten, audits en mensen">
            <table className="spec">
              <caption>Documenten, audits en mensen</caption>
              <thead><tr><th scope="col">Taak</th><th scope="col">Qlopt</th><th scope="col">Jij</th><th scope="col">Niveau</th></tr></thead>
              <tbody>
                <tr><th scope="row">Werkinstructies</th><td>Schrijft een versie op B1-niveau, in de talen van je medewerkers</td><td className="you">Keurt goed</td><td className="lvl">2 tot 2</td></tr>
                <tr><th scope="row">Normwijziging</th><td>Gap-analyse: wat verandert, wat raakt ons, welke documenten moeten mee</td><td className="you">Bepaalt de aanpak</td><td className="lvl">2 tot 2</td></tr>
                <tr><th scope="row">Vragen van medewerkers</th><td>Antwoordt uit je eigen handboek, met bron</td><td className="you">Vult aan als het antwoord ontbreekt</td><td className="lvl">2 tot 4</td></tr>
                <tr><th scope="row">Interne audit</th><td>Checklist per normeis met het bewijs dat er al is, gaten gemarkeerd</td><td className="you">Doet de rondgang en gesprekken</td><td className="lvl">2 tot 3</td></tr>
                <tr><th scope="row">Wekelijks kwaliteitsoverleg</th><td>Legt in 15 minuten de drie besluiten voor die ertoe doen, met bewijs en opties</td><td className="you">Beslist</td><td className="lvl">2 tot 3</td></tr>
                <tr><th scope="row">Directiebeoordeling</th><td>Compleet concept met cijfers, trends en voorstellen</td><td className="you">Bespreekt en besluit</td><td className="lvl">2 tot 2</td></tr>
                <tr><th scope="row">Training en cultuur</th><td>Ziet wie welke instructie mist, doet korte pulsmetingen per afdeling</td><td className="you">Geeft de training, bepaalt acties</td><td className="lvl">2 tot 4</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="block block--dark">
        <div className="wrap split">
          <div>
            <h2>Auditmodus. De auditor leunt achterover.</h2>
            <p className="lede">Op de auditdag staat alles wat de auditor nodig heeft in één presentatie op het grote scherm, per normonderdeel, met het bewijs erbij. Vervolgvragen beantwoordt Qlopt met de bron.</p>
          </div>
          <ul className="check">
            <li>Dossier per normeis, elke dag actueel</li>
            <li>Terugkijken: de situatie zoals die op een gekozen datum was</li>
            <li>Bevindingen worden direct acties met eigenaar en termijn</li>
            <li>Eerder gemelde afwijkingen staan erbij, met wat eraan is gedaan</li>
          </ul>
        </div>
      </section>

      <section className="block">
        <div className="wrap split">
          <div>
            <h2>Gooi het erin.</h2>
            <p className="lede">Eén plek voor alles: uploaden, doorsturen naar een eigen mailadres, of een foto vanaf de vloer. Qlopt herkent het document, leest de velden uit en markeert waar ze staan. Bij twijfel bevestigt een mens.</p>
            <p>Het origineel blijft bewaard als bewijs. Per leverancier leert Qlopt de opmaak, zodat het volgende document sneller gaat.</p>
          </div>
          <table className="intake">
            <thead><tr><td>Wat binnenkomt</td><td></td><td>Wat Qlopt ermee doet</td></tr></thead>
            <tbody>
              <tr><td>Analysecertificaat van het lab, als pdf</td><td aria-hidden="true">›</td><td>Labresultaat bij de juiste batch, getoetst aan de specificatie</td></tr>
              <tr><td>Foto van een ingevulde HACCP-lijst</td><td aria-hidden="true">›</td><td>Registraties ingevoerd, ontbrekende velden gemeld</td></tr>
              <tr><td>Klacht van een afnemer via mail</td><td aria-hidden="true">›</td><td>Klacht met batch, historie en een conceptantwoord</td></tr>
              <tr><td>Spraakbericht van een operator</td><td aria-hidden="true">›</td><td>Bijna-incident geregistreerd en ingedeeld</td></tr>
              <tr><td>Certificaat van een leverancier</td><td aria-hidden="true">›</td><td>Geldigheid en scope gecontroleerd, herinnering gepland</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="block block--rvs">
        <div className="wrap">
          <div className="head">
            <h2>Vertrouwen bouw je per taak op.</h2>
            <p className="lede">Elke taak begint als stagiair. Pas als Qlopt over minstens 50 gevallen 95% overeenstemt met jouw oordeel, zonder kritieke fout, stelt het systeem een hoger niveau voor. Jij keurt dat goed. Gaat het mis, dan zakt de taak automatisch een niveau terug.</p>
          </div>
          <div className="scale" role="list">
            <div role="listitem"><b>1</b><h3>Meekijken</h3><p>Doet de taak parallel. Alleen jouw werk telt; het systeem vergelijkt.</p></div>
            <div role="listitem"><b>2</b><h3>Voorstellen</h3><p>Zet elk resultaat klaar als voorstel. Jij bevestigt.</p></div>
            <div role="listitem"><b>3</b><h3>Doen</h3><p>Voert uit en meldt het in de dagsamenvatting. Jij kunt terugdraaien.</p></div>
            <div role="listitem"><b>4</b><h3>Zelfstandig</h3><p>Voert uit. Een steekproef van 10% gaat langs jou.</p></div>
            <div role="listitem"><b>5</b><h3>Begeleiden</h3><p>Controleert ook het werk van anderen. Jij ziet de uitzonderingen.</p></div>
          </div>
          <div className="split" style={{"marginTop": "3rem"}}>
            <div>
              <h3>Wat altijd bij de mens blijft</h3>
              <ul className="check">
                <li>Besluiten over voedselveiligheid en vrijgave van product</li>
                <li>Goedkeuren van documenten en grenswaarden</li>
                <li>Afsluiten van afwijkingen en klachten</li>
                <li>Het gesprek met de auditor</li>
                <li>Alles wat met mensen te maken heeft: instrueren, aanspreken, belonen</li>
              </ul>
            </div>
            <div className="never"><p>Deze grenzen zijn in de database afgedwongen. Ook op niveau 5 kan Qlopt niets vrijgeven, goedkeuren of sluiten. Elke stap staat in een logboek dat achteraf niet te wijzigen is.</p></div>
          </div>
        </div>
      </section>

      <section className="block">
        <div className="wrap split">
          <div>
            <h2>Werkt met wat je al hebt.</h2>
            <p className="lede">Geen dubbele invoer. Qlopt haalt gegevens op uit de systemen die er al zijn, en je data blijft van jou.</p>
          </div>
          <dl className="rows">
            <div><dt>ERP</dt><dd>Exact Online eerst, daarna AFAS, Business Central en SAP. Grondstoffen, batches, stuklijsten en leveranciers komen vanzelf binnen.</dd></div>
            <div><dt>Microsoft 365 en Google</dt><dd>Inloggen met je bestaande account, een mailbox voor de intake, documenten waar ze al staan.</dd></div>
            <div><dt>Labs</dt><dd>Analysecertificaten uit labportalen en labmail worden gelezen en aan de juiste batch gekoppeld.</dd></div>
            <div><dt>Data in de EU</dt><dd>Hosting, back-ups en AI-verwerking blijven in Europa. Geen training op jouw data, en op elk moment een volledige export.</dd></div>
          </dl>
        </div>
      </section>

      <section className="cta">
        <div className="wrap split split--mid">
          <h2>Een demo met jouw eigen registraties.</h2>
          <div>
            <p>Neem een paar echte lijsten, certificaten of klachten mee. We laten zien wat Qlopt ermee doet.</p>
            <div className="btns"><a className="btn" href="/contact">Vraag een demo aan</a></div>
          </div>
        </div>
      </section>
    </>
  );
}
