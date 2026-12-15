import { useEffect, useRef, useState } from "react";

// Auditklaar-scan: 10 vragen, score per onderdeel, drie adviezen. Alles blijft in de browser.
type Q = { cat: string; q: string; o: [string, string, string, string] };

const QUESTIONS: Q[] = [
  { cat: "Registraties", q: "Hoe worden je dagelijkse registraties (temperaturen, CCP's, schoonmaak) gecontroleerd?",
    o: ["Niet structureel", "Af en toe, als er tijd is", "Wekelijks door de kwaliteitsverantwoordelijke", "Dagelijks, en wat ontbreekt wordt opgevolgd"] },
  { cat: "Registraties", q: "Hoe zeker weet je dat registraties echt gemeten zijn en niet alleen ingevuld?",
    o: ["Daar hebben we geen zicht op", "We vertrouwen erop", "We controleren het soms op de vloer", "We toetsen actief op verdachte patronen"] },
  { cat: "Procesbeheersing", q: "Wanneer zie je dat een meting de verkeerde kant op gaat?",
    o: ["Als een klant of auditor het meldt", "Als de grens al is overschreden", "Als iemand de lijsten doorkijkt", "We zien de trend voordat de grens in zicht komt"] },
  { cat: "Leveranciers", q: "Hoe actueel zijn de certificaten en specificaties van je leveranciers?",
    o: ["Daar is geen overzicht van", "Er is een overzicht, maar we lopen achter", "Bijgehouden in Excel met herinneringen", "Altijd actueel; verlopen documenten worden direct opgevraagd"] },
  { cat: "Leveranciers", q: "Is er per grondstof een risicoanalyse, met bewijs dat de leverancier de risico's beheerst?",
    o: ["Nee", "Voor een paar grondstoffen", "Voor de meeste grondstoffen", "Voor allemaal, en jaarlijks herzien"] },
  { cat: "Traceerbaarheid", q: "Hoe lang duurt een terugroepoefening met sluitende massabalans?",
    o: ["Nog nooit geoefend", "Een dag of langer", "Enkele uren", "Binnen een uur"] },
  { cat: "Klachten en afwijkingen", q: "Hoe worden klachten en afwijkingen afgehandeld?",
    o: ["Per geval, niet vastgelegd", "Vastgelegd, maar de opvolging wisselt", "Vastgelegd met acties, eigenaren en termijnen", "Met oorzaakanalyse, effectiviteitscheck en inzicht in kosten"] },
  { cat: "Documenten", q: "Hoe actueel zijn je procedures en werkinstructies?",
    o: ["Grotendeels verouderd", "Deels actueel", "Meestal actueel", "Actueel, met reviewcyclus en een begrijpelijke versie op de vloer"] },
  { cat: "Auditgereedheid", q: "Hoeveel tijd kost het om je auditdossier compleet te krijgen?",
    o: ["Weken", "Ongeveer een week", "Een paar dagen", "Het staat altijd klaar"] },
  { cat: "Mensen en cultuur", q: "Weet je op elk moment wie welke training of instructie mist?",
    o: ["Nee", "Bij benadering", "Ja, in een lijst die we bijhouden", "Ja, en we meten ook onze voedselveiligheidscultuur"] },
];

const ADVICE: Record<string, string> = {
  Registraties: "Laat registraties elke ochtend automatisch controleren op volledigheid, tijdigheid en echtheid. Qlopt meldt wat ontbreekt aan de verantwoordelijke.",
  Procesbeheersing: "Zet regelkaarten op je CCP- en labmetingen. Dan zie je een verschuiving voordat er een overschrijding is.",
  Leveranciers: "Laat certificaten en specificaties automatisch uitlezen en bewaken, en verlopen documenten zelf opvragen. Koppel een risicoanalyse aan elke grondstof.",
  Traceerbaarheid: "Leg batches en grondstoffen vast in één model. Dan wordt een terugroepoefening een zoekvraag van minuten.",
  "Klachten en afwijkingen": "Registreer klachten met batch en historie, en laat clusters automatisch opsporen. Volg acties tot ze aantoonbaar effect hebben.",
  Documenten: "Laat documentreviews bewaken en werkinstructies op B1-niveau maken, in de talen van je medewerkers.",
  Auditgereedheid: "Koppel elk bewijsstuk aan de normeis waar het bij hoort. Dan staat je dossier elke dag klaar, inclusief auditmodus.",
  "Mensen en cultuur": "Houd training en bevoegdheden per persoon bij en meet je voedselveiligheidscultuur met korte pulsmetingen.",
};

const LEVELS: [number, string, string][] = [
  [90, "Auditklaar", "Sterk. Je kwaliteitssysteem staat. Qlopt kan je vooral tijd besparen, zodat je kwaliteitsmensen meer aan verbeteren toekomen."],
  [70, "Het meeste qlopt", "Je basis staat, maar een deel hangt nog op handwerk en oplettendheid. Daar zit je winst."],
  [40, "Op weg", "Er is een systeem, maar het leunt op een paar mensen. Een onaangekondigde audit of een zieke collega kan het laten wankelen."],
  [0, "Kwetsbaar", "Je kwaliteit hangt nu vooral af van inzet en geluk. Met een paar gerichte stappen ben je snel een stuk verder."],
];

export function Scan() {
  const [answers, setAnswers] = useState<(number | null)[]>(() => QUESTIONS.map(() => null));
  const [i, setI] = useState(0);
  const [done, setDone] = useState(false);
  const [grow, setGrow] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const item = QUESTIONS[i]!;
  const current = answers[i] ?? null;

  const total = Math.round((answers.reduce<number>((a, b) => a + (b ?? 0), 0) / (QUESTIONS.length * 3)) * 100);
  const cats = new Map<string, number[]>();
  QUESTIONS.forEach((q, k) => cats.set(q.cat, [...(cats.get(q.cat) ?? []), answers[k] ?? 0]));
  const scores = [...cats.entries()].map(([c, v]) => [c, Math.round((v.reduce((a, b) => a + b, 0) / (v.length * 3)) * 100)] as const);
  const level = LEVELS.find(([min]) => total >= min)!;
  const weakest = [...scores].sort((a, b) => a[1] - b[1]).slice(0, 3);

  useEffect(() => {
    if (!done) return;
    resultRef.current?.focus({ preventScroll: true });
    resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    const t = setTimeout(() => setGrow(true), 60);
    return () => clearTimeout(t);
  }, [done]);

  const restart = () => {
    setAnswers(QUESTIONS.map(() => null));
    setI(0);
    setDone(false);
    setGrow(false);
  };

  return (
    <div className="scan">
      {!done && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (current === null) return;
            if (i < QUESTIONS.length - 1) setI(i + 1);
            else setDone(true);
          }}
        >
          <div className="scan-meta">
            <span>Vraag {i + 1} van {QUESTIONS.length}</span>
            <span>{item.cat}</span>
          </div>
          <div className="scan-progress" aria-hidden="true">
            <i style={{ width: `${(i / QUESTIONS.length) * 100}%` }} />
          </div>
          <div id="scan-step" aria-live="polite">
            <fieldset className="options" style={{ marginTop: 0 }}>
              <legend><h2>{item.q}</h2></legend>
              {item.o.map((t, k) => (
                <label className="option" key={`${i}-${k}`}>
                  <input
                    type="radio"
                    name={`q${i}`}
                    value={k}
                    checked={current === k}
                    onChange={() => setAnswers((a) => a.map((v, n) => (n === i ? k : v)))}
                  />
                  <span>{t}</span>
                </label>
              ))}
            </fieldset>
          </div>
          <div className="scan-nav">
            <button
              type="button"
              className="btn btn--line"
              style={{ visibility: i === 0 ? "hidden" : "visible" }}
              onClick={() => setI(Math.max(0, i - 1))}
            >
              Ga naar de vorige vraag
            </button>
            <button type="submit" className="btn" disabled={current === null}>
              {i === QUESTIONS.length - 1 ? "Bekijk je resultaat" : "Ga naar de volgende vraag"}
            </button>
          </div>
        </form>
      )}

      {done && (
        <div className="scan-result" ref={resultRef} tabIndex={-1}>
          <div className="big">{total}%</div>
          <h2>{level[1]}</h2>
          <p className="lede">{level[2]}</p>
          <div className="bars">
            {scores.map(([c, s]) => (
              <div className="bar" key={c}>
                <span>{c}</span>
                <span className="track" role="img" aria-label={`${c}: ${s} procent`}>
                  <i className={s < 40 ? "low" : ""} style={{ width: grow ? `${s}%` : 0 }} />
                </span>
                <b>{s}%</b>
              </div>
            ))}
          </div>
          <h3>Waar je de meeste winst haalt</h3>
          <ul className="check">
            {weakest.map(([c]) => (
              <li key={c}>
                <strong>{c}:</strong> {ADVICE[c]}
              </li>
            ))}
          </ul>
          <div className="btns">
            <a className="btn" href={`/contact?score=${total}`}>Bespreek je resultaat</a>
            <button type="button" className="btn btn--line" onClick={restart}>Doe de scan opnieuw</button>
          </div>
        </div>
      )}
    </div>
  );
}
