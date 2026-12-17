import { createFileRoute } from "@tanstack/react-router";
import { ContactForm } from "@/components/site/ContactForm";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact, Qlopt" },
      { name: "description", content: "Plan een kennismaking of vraag een demo aan. Voor producenten, handelaren en dienstverleners in de (pet-)food. Je werkt direct met de makers." },
      { property: "og:title", content: "Contact, Qlopt" },
      { property: "og:description", content: "Plan een kennismaking of vraag een demo aan. Voor producenten, handelaren en dienstverleners in de (pet-)food. Je werkt direct met de makers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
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
            <p className="lede">Qlopt is er voor producenten, handelaren en dienstverleners in de (pet-)food. Je werkt direct met de makers, en we meten vanaf de start wat Qlopt je oplevert.</p>
            <ul className="check" style={{"maxWidth": "460px", "marginTop": "1.5rem"}}>
              <li>Reactie binnen één werkdag</li>
              <li>Kennismaking op locatie of online</li>
              <li>Eerlijk advies, ook als Qlopt niet past</li>
            </ul>
            <p style={{"marginTop": "2rem"}}>Liever direct mailen? <a href="mailto:hallo@qlopt.nl">hallo@qlopt.nl</a></p>
          </div>
          <div className="scan">
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  );
}
