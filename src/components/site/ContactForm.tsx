import { useEffect, useState } from "react";

// Zonder backend: na versturen opent het mailprogramma met de aanvraag.
// Koppel dit later aan Lovable Cloud of een mailservice.
export function ContactForm() {
  const [message, setMessage] = useState("");
  const [interest, setInterest] = useState("pilot");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const score = new URLSearchParams(window.location.search).get("score");
    if (score) {
      setMessage(`Mijn Auditklaar-score is ${score}%. Ik wil graag bespreken waar Q-alina kan helpen.`);
      setInterest("scan");
    }
  }, []);

  return (
    <form
      className="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (!form.reportValidity()) return;
        const body = [...new FormData(form).entries()].map(([k, v]) => `${k}: ${String(v)}`).join("\n");
        setSent(true);
        window.location.href = `mailto:hallo@q-alina.nl?subject=${encodeURIComponent("Aanvraag via de website")}&body=${encodeURIComponent(body)}`;
      }}
    >
      <div className="row">
        <div className="field"><label htmlFor="naam">Naam</label><input type="text" id="naam" name="naam" autoComplete="name" required /></div>
        <div className="field"><label htmlFor="bedrijf">Bedrijf</label><input type="text" id="bedrijf" name="bedrijf" autoComplete="organization" required /></div>
      </div>
      <div className="row">
        <div className="field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" autoComplete="email" required /></div>
        <div className="field"><label htmlFor="telefoon">Telefoon <span className="muted">(optioneel)</span></label><input id="telefoon" name="telefoon" type="tel" autoComplete="tel" /></div>
      </div>
      <div className="row">
        <div className="field">
          <label htmlFor="norm">Norm</label>
          <select id="norm" name="norm" defaultValue="BRCGS Food Safety">
            <option>BRCGS Food Safety</option><option>IFS Food</option><option>FSSC 22000</option><option>HACCP</option><option>Nog geen certificering</option><option>Weet ik niet</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="interesse">Ik wil graag</label>
          <select id="interesse" name="interesse" value={interest} onChange={(e) => setInterest(e.target.value)}>
            <option value="pilot">Een pilotplek</option><option value="kennismaking">Een kennismaking</option><option value="demo">Een demo met onze eigen data</option><option value="scan">Mijn scanresultaat bespreken</option>
          </select>
        </div>
      </div>
      <div className="field"><label htmlFor="bericht">Waar loop je nu tegenaan?</label><textarea id="bericht" name="bericht" value={message} onChange={(e) => setMessage(e.target.value)} /></div>
      <button className="btn" type="submit">Aanvraag versturen</button>
      <p className="small">We gebruiken je gegevens alleen om contact met je op te nemen.</p>
      <div className={sent ? "form-done show" : "form-done"} role="status">
        Je mailprogramma opent met je aanvraag. Verstuur de mail, dan reageren we binnen één werkdag.
      </div>
    </form>
  );
}
