import { createFileRoute } from "@tanstack/react-router";
import { ContactForm } from "@/components/site/ContactForm";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact en pilotplek, Q-alina" },
      { name: "description", content: "Vraag een pilotplek of kennismaking aan. We starten met een kleine groep voedingsbedrijven en werken direct met de makers." },
      { property: "og:title", content: "Contact en pilotplek, Q-alina" },
      { property: "og:description", content: "Vraag een pilotplek of kennismaking aan. We starten met een kleine groep voedingsbedrijven en werken direct met de makers." },
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap split split--top">
          <div>
            <h1>Laten we kennismaken.</h1>
            <p className="lede">We starten met een kleine groep pilotbedrijven in de voedingsindustrie. Je werkt direct met de makers, en we meten vanaf dag één wat Q-alina je oplevert.</p>
            <ul className="check" style={{"maxWidth": "460px", "marginTop": "1.5rem"}}>
              <li>Reactie binnen één werkdag</li>
              <li>Kennismaking op locatie of online</li>
              <li>Eerlijk advies, ook als Q-alina niet past</li>
            </ul>
            <p style={{"marginTop": "2rem"}}>Liever direct mailen? <a href="mailto:hallo@q-alina.nl">hallo@q-alina.nl</a></p>
          </div>
          <div className="scan">
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  );
}
