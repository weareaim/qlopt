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
                <li>Kwaliteitsadviseur in de voedingsindustrie</li>
                <li>Opzet en invoering van kwaliteitssystemen</li>
                <li>Eerste aanspreekpunt voor nieuwe klanten</li>
              </ul>
            </article>
            <article className="member">
              <div className="portrait" data-photo="Portret Jan: halflang, daglicht, bij voorkeur aan tafel met een auditdossier">
                <span className="initial" aria-hidden="true">J</span><span className="tag">Foto volgt</span>
              </div>
              <h3>Jan</h3>
              <p className="role">Normen, wetgeving en audits</p>
              <p>Jan is de man van het detail. Hij kent de normen en de wetgeving tot op de clausule, en weet wat een auditor wil zien. Hij zorgt dat wat Qlopt doet inhoudelijk klopt.</p>
              <ul>
                <li>Kwaliteitsadviseur in de voedingsindustrie</li>
                <li>Normen, wetgeving en interne audits</li>
                <li>Inhoud van het voedingspakket</li>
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
