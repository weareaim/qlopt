import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/team")({
  head: () => ({
    meta: [
      { title: "Team, Qlopt" },
      { name: "description", content: "Qlopt is opgericht door kwaliteitsadviseurs Maarten en Jan en softwareondernemer Michiel. Inhoud uit de praktijk, techniek die werkt." },
      { property: "og:title", content: "Team, Qlopt" },
      { property: "og:description", content: "Qlopt is opgericht door kwaliteitsadviseurs Maarten en Jan en softwareondernemer Michiel. Inhoud uit de praktijk, techniek die werkt." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TeamPage,
});

function TeamPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <h1>Inhoud en techniek aan één tafel.</h1>
          <p className="lede">Maarten en Jan zagen bij hun klanten steeds hetzelfde: goede mensen die verdrinken in registraties. Michiel bouwt al twintig jaar software die mensen werk uit handen neemt. Daarom begonnen we Qlopt samen.</p>
        </div>
      </section>

      <section className="block" style={{"paddingTop": "0"}}>
        <div className="wrap">
          <h2 className="sr-only">Het team</h2>
          <div className="team">
            <article className="member">
              <div className="portrait" data-photo="Portret Maarten: halflang, daglicht, bij voorkeur op een productievloer in hygiënekleding">
                <span className="initial" aria-hidden="true">M</span><span className="tag">Foto volgt</span>
              </div>
              <h3>Maarten</h3>
              <p className="role">Kwaliteit, invoering en verkoop</p>
              <p>Maarten ziet de grote lijnen en maakt ze praktisch. Hij weet hoe een kwaliteitssysteem overeind blijft in een drukke productieomgeving, en vertaalt normen naar wat mensen op de vloer echt doen.</p>
              <ul>
                <li>Ruim 13 jaar adviseur in (pet-)food en non-food</li>
                <li>Opzet en invoering van kwaliteitssystemen</li>
                <li>Eerste aanspreekpunt voor nieuwe klanten</li>
              </ul>
            </article>
            <article className="member">
              <div className="portrait portrait--photo">
                <img src="/team/jan.jpg" alt="Jan" width={800} height={1000} loading="lazy" />
              </div>
              <h3>Jan</h3>
              <p className="role">Kwaliteit en voedselveiligheid, deskundig en praktisch</p>
              <p>Jan brengt sinds 2013 managementsystemen in de praktijk en toetst ze, bij tientallen bedrijven. Daarbij zag hij steeds hetzelfde: goede mensen die verdrinken in (onnodig) papierwerk. Hij weet wat een auditor wil én moet zien. Die kennis zit in Qlopt, zodat jij minder tijd kwijt bent aan papier en meer overhoudt voor je bedrijf.</p>
              <ul>
                <li>Ruim 13 jaar adviseur in food, petfood en logistiek</li>
                <li>140+ externe audits begeleid, 150+ interne audits uitgevoerd</li>
                <li>Maakt kwaliteit makkelijker voor de klant</li>
              </ul>
            </article>
            <article className="member">
              <div className="portrait" data-photo="Portret Michiel: halflang, daglicht, in dezelfde stijl als Maarten en Jan">
                <span className="initial" aria-hidden="true">M</span><span className="tag">Foto volgt</span>
              </div>
              <h3>Michiel</h3>
              <p className="role">Techniek, platform en marketing</p>
              <p>Michiel bouwt al twintig jaar digitale producten. Hij richtte HVMP Marketing op, was medeoprichter van evenementenregistratieplatform Invitado, dat hij in 2022 verkocht, en bouwt met we are AIM AI-oplossingen voor het MKB.</p>
              <ul>
                <li>Oprichter van we are AIM</li>
                <li>Medeoprichter van Invitado</li>
                <li>Architectuur, AI en koppelingen van Qlopt</li>
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section className="block block--dark">
        <div className="wrap split">
          <h2>Waar we voor staan.</h2>
          <dl className="rows">
            <div><dt>De mens beslist</dt><dd>De assistent signaleert en bereidt voor. Besluiten over voedselveiligheid nemen mensen, altijd.</dd></div>
            <div><dt>Meten, niet beweren</dt><dd>We meten bij elke klant wat Qlopt oplevert, en zeggen het eerlijk als iets niet werkt.</dd></div>
            <div><dt>Kort en direct</dt><dd>Korte lijnen, snel schakelen, meerwerk vooraf melden. Je werkt met de makers zelf.</dd></div>
          </dl>
        </div>
      </section>

      <section className="cta">
        <div className="wrap split split--mid">
          <h2>Zin om kennis te maken?</h2>
          <div>
            <p>We komen graag langs om je productie te zien. Of we drinken een kop koffie online.</p>
            <div className="btns"><a className="btn" href="/contact">Neem contact op</a></div>
          </div>
        </div>
      </section>
    </>
  );
}
