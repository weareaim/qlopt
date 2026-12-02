import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/voedingsindustrie")({
  head: () => ({
    meta: [
      { title: "Voor de voedingsindustrie, Qlopt" },
      { name: "description", content: "Qlopt is ingericht op BRCGS, IFS Food, FSSC 22000 en HACCP. Voor voedingsproducenten die elke dag auditklaar willen zijn en aan retail willen leveren." },
      { property: "og:title", content: "Voor de voedingsindustrie, Qlopt" },
      { property: "og:description", content: "Qlopt is ingericht op BRCGS, IFS Food, FSSC 22000 en HACCP. Voor voedingsproducenten die elke dag auditklaar willen zijn en aan retail willen leveren." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VoedingsindustriePage,
});

function VoedingsindustriePage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap split split--mid">
          <div>
            <h1>Gemaakt voor de productievloer.</h1>
            <p className="lede">Voedselveiligheid is geen papierwerk, maar het moet wel aantoonbaar zijn. Qlopt kent de normen, de risico's en het ritme van een voedingsbedrijf, van bakkerij tot zuivel.</p>
          </div>
          <figure className="sheet" aria-label="Voorbeeld: Qlopt controleert een etiket">
            <div className="sheet-top">
              <div><span>Product</span><b>Kruidenbrood 400 g</b></div>
              <div><span>Etiketversie</span><b>v7</b></div>
              <div><span>Bron</span><b>Foto lijn 2</b></div>
            </div>
            <div className="sheet-title">Etiketcontrole</div>
            <table>
              <thead><tr><th scope="col">Controle</th><th scope="col">Uitkomst</th></tr></thead>
              <tbody>
                <tr><td>Productnaam en netto-inhoud</td><td><span className="flag flag--green">Klopt</span></td></tr>
                <tr><td>Ingrediënten in volgorde van gewicht</td><td><span className="flag flag--green">Klopt</span></td></tr>
                <tr><td>Allergenen benadrukt in de ingrediëntenlijst</td><td><span className="flag flag--red">Selderij niet vet</span></td></tr>
                <tr><td>Houdbaarheid en lotcode leesbaar</td><td><span className="flag flag--green">Klopt</span></td></tr>
                <tr><td>Voedingswaardetabel volgens specificatie</td><td><span className="flag flag--green">Klopt</span></td></tr>
              </tbody>
            </table>
            <div className="sheet-foot"><span>1 afwijking, ter beoordeling bij kwaliteit</span><span>Voorbeeld</span></div>
          </figure>
        </div>
      </section>

      <section className="block" style={{"paddingTop": "2rem"}}>
        <div className="wrap">
          <div className="head">
            <h2>Ingericht op jouw norm, gebouwd op ISO 9001.</h2>
            <p className="lede">De kern volgt de hoofdstructuur die alle ISO-managementnormen delen. Daarbovenop zit het voedingspakket met de registraties, regels en normkoppelingen die jouw certificering vraagt.</p>
          </div>
          <div className="norm-list">
            <div><h3>BRCGS Food Safety</h3><p>Ontstaan bij de Britse retail en wereldwijd erkend. Elk bewijsstuk hangt aan de clausule waar het bij hoort.</p></div>
            <div><h3>IFS Food</h3><p>Ontstaan bij de Duitse en Franse retail en breed geaccepteerd in Europa. Ook klaar voor een onaangekondigde audit.</p></div>
            <div><h3>FSSC 22000</h3><p>ISO 22000 met aanvullende eisen. Qlopt sluit aan op de managementsysteemstructuur die je al hebt.</p></div>
            <div><h3>HACCP</h3><p>Gevarenanalyse, CCP-bewaking en verificatie, elke dag gecontroleerd.</p></div>
            <div><h3>ISO 9001</h3><p>De basis. Van hieruit groeit Qlopt mee naar milieu, arbo of informatiebeveiliging.</p></div>
            <div><h3>Voedselveiligheidscultuur</h3><p>Een GFSI-eis die je moet kunnen meten, met korte pulsmetingen per afdeling.</p></div>
          </div>
        </div>
      </section>

      <section className="block block--dark">
        <div className="wrap split">
          <div>
            <h2>Klaar om aan de supermarkt te leveren.</h2>
            <p className="lede">Wil je als kleinere producent aan een supermarkt leveren? Dan moet je kwaliteitssysteem op orde zijn en aantoonbaar blijven, ook zonder kwaliteitsafdeling.</p>
            <p>Onze adviseurs begeleiden de stap naar een certificering die bij je omvang past. Qlopt houdt je daarna elke dag op niveau.</p>
            <div className="btns"><a className="btn" href="/contact">Bespreek je situatie</a></div>
          </div>
          <div>
            <h3>Wat retail van je verwacht</h3>
            <ul className="check">
              <li>Een gecertificeerd voedselveiligheidssysteem</li>
              <li>Volledige tracering, op en neer in de keten</li>
              <li>Een terugroepprocedure die je hebt geoefend</li>
              <li>Correcte etiketten en allergeneninformatie</li>
              <li>Leveranciers die aantoonbaar beheerst zijn</li>
              <li>Klachten die je snel en navolgbaar afhandelt</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="block">
        <div className="wrap split">
          <div>
            <h2>Methoden van vakgebieden die dit al decennia doen.</h2>
            <p className="lede">Een goede kwaliteitsmanager kijkt naar het verloop van metingen, niet alleen naar de grens. Qlopt neemt de methode over, niet alleen de woorden.</p>
          </div>
          <dl className="rows">
            <div><dt>Procesbeheersing</dt><dd>Zoals een statisticus: regelkaarten en Western Electric-regels per CCP en labparameter. Een trend valt op voordat er een overschrijding is.</dd></div>
            <div><dt>Echtheid van registraties</dt><dd>Zoals een forensisch accountant: vooraf ingevulde lijsten, steeds dezelfde of ronde waarden, alles op dezelfde minuut.</dd></div>
            <div><dt>Klachten terugzoeken</dt><dd>Zoals een epidemioloog: clusteren naar batch, grondstof en tijd, en via de batchgegevens terug naar de bron.</dd></div>
            <div><dt>Signalen van buiten</dt><dd>Meldingen uit RASFF en van de NVWA worden direct gekoppeld aan jouw grondstoffen en leveranciers.</dd></div>
          </dl>
        </div>
      </section>

      <section className="block block--rvs">
        <div className="wrap">
          <div className="head">
            <h2>Harde doelen, eerlijk gemeten.</h2>
            <p className="lede">Dit zijn de doelen waarop we Qlopt bouwen en toetsen. Bij elke pilot meten we vanaf dag één, zodat de waarde zichtbaar is en niet beweerd.</p>
          </div>
          <div className="targets">
            <div><b>10 min</b><p>Doel voor een volledige terugroepoefening met sluitende massabalans.</p></div>
            <div><b>50%</b><p>Doel voor het aandeel uren kwaliteitswerk dat Qlopt na drie maanden overneemt.</p></div>
            <div><b>0</b><p>Besluiten over voedselveiligheid zonder mens. Dat is een grens, geen doel.</p></div>
            <div><b>1 dag</b><p>Doel om een nieuwe klant live te zetten met eigen data.</p></div>
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="wrap split split--mid">
          <h2>Hoe auditklaar ben je vandaag?</h2>
          <div>
            <p>Tien vragen, drie minuten. Je ziet je score per onderdeel en drie adviezen waar je de meeste winst haalt.</p>
            <div className="btns"><a className="btn" href="/auditklaar-scan">Doe de Auditklaar-scan</a></div>
          </div>
        </div>
      </section>
    </>
  );
}
