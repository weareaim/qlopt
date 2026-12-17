import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/food")({
  head: () => ({
    meta: [
      { title: "Voor de (pet-)food, Qlopt" },
      { name: "description", content: "Qlopt is ingericht op de GFSI-normen, ISO 9001, ISO 22000 en de levensmiddelenwetgeving. Voor producenten, handelaren en dienstverleners in de (pet-)food die elke dag auditklaar willen zijn." },
      { property: "og:title", content: "Voor de (pet-)food, Qlopt" },
      { property: "og:description", content: "Qlopt is ingericht op de GFSI-normen, ISO 9001, ISO 22000 en de levensmiddelenwetgeving. Voor producenten, handelaren en dienstverleners in de (pet-)food die elke dag auditklaar willen zijn." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FoodPage,
});

function FoodPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap split split--mid">
          <div>
            <h1>Gemaakt voor de werkvloer.</h1>
            <p className="lede">Voedselveiligheid en kwaliteit is geen papierwerk, maar het moet wel aantoonbaar zijn. Qlopt kent de normen, de risico's en het ritme van een bedrijf, van afbakkerij tot zuivel en alle schakels binnen die keten.</p>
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
                <tr><td>Productnaam en netto-inhoud</td><td><span className="flag flag--green">Qlopt</span></td></tr>
                <tr><td>Ingrediënten in volgorde van gewicht</td><td><span className="flag flag--green">Qlopt</span></td></tr>
                <tr><td>Allergenen benadrukt in de ingrediëntenlijst</td><td><span className="flag flag--red">Selderij niet vet</span></td></tr>
                <tr><td>Houdbaarheid en lotcode leesbaar</td><td><span className="flag flag--green">Qlopt</span></td></tr>
                <tr><td>Voedingswaardetabel volgens specificatie</td><td><span className="flag flag--green">Qlopt</span></td></tr>
              </tbody>
            </table>
            <div className="sheet-foot"><span>1 afwijking, ter beoordeling bij kwaliteit</span><span>Voorbeeld</span></div>
          </figure>
        </div>
      </section>

      <section className="block" style={{"paddingTop": "2rem"}}>
        <div className="wrap">
          <div className="head">
            <h2>Ingericht op jouw norm, gebouwd op de ISO-structuur.</h2>
            <p className="lede">De kern volgt de hoofdstructuur die alle ISO-managementnormen delen. Daarbovenop zit het pakket met de registraties, regels en normkoppelingen die jouw normen en wetgeving vragen.</p>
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

      <section className="block block--rvs">
        <div className="wrap">
          <div className="head">
            <h2>Harde doelen, eerlijk gemeten.</h2>
            <p className="lede">Dit zijn de doelen waarop we Qlopt bouwen en toetsen. Bij elke klant meten we vanaf dag één, zodat de waarde zichtbaar is en niet beweerd.</p>
          </div>
          <div className="targets">
            <div><b>10 min</b><p>Doel voor een volledige recalltest met sluitende massabalans.</p></div>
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
