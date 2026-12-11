// Outgoing mail. Never import in client code.
// On Cubli the app gets SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASSWORD from Cubli Mail
// (port 587 inside Cubli, no TLS). Optional:
//   MAIL_FROM   sender, default "Qlopt <noreply@qlopt-kwaliteit.nl>". Until the domain is verified
//               for mail at Cubli, Cubli sends from its own address and uses this as reply-to.
// Without SMTP_HOST the mail is written to the server log in development, and fails in production.
import nodemailer from "nodemailer";

let transport: nodemailer.Transporter | undefined;

function getTransport(): nodemailer.Transporter | null {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  if (!transport) {
    const port = Number(process.env.SMTP_PORT ?? 587);
    transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
    });
  }
  return transport;
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendMail(mail: Mail): Promise<void> {
  const t = getTransport();
  const from = process.env.MAIL_FROM || "Qlopt <noreply@qlopt-kwaliteit.nl>";
  if (!t) {
    // In production a missing mail setup is an error: the log may not hold reset links.
    if (process.env.NODE_ENV === "production") throw new Error("SMTP_HOST is not set");
    console.log(
      `[mail] SMTP_HOST is not set; not sent. To: ${mail.to}\nSubject: ${mail.subject}\n${mail.text}`,
    );
    return;
  }
  await t.sendMail({ from, ...mail });
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The reset mail, in the person's language (Dutch unless they chose English). */
export function passwordResetMail(opts: {
  to: string;
  name: string | null;
  link: string;
  minutes: number;
  locale: string | null;
}): Mail {
  const en = opts.locale === "en";
  const hello = en ? `Hi${opts.name ? ` ${opts.name}` : ""},` : `Hoi${opts.name ? ` ${opts.name}` : ""},`;
  const lines = en
    ? [
        "Someone asked to reset the password of your Qlopt account. Choose a new password with this link:",
        `The link works once and for ${opts.minutes} minutes.`,
        "Did you not ask for this? Then ignore this mail; your password stays the same.",
      ]
    : [
        "Er is gevraagd om het wachtwoord van je Qlopt-account opnieuw in te stellen. Kies een nieuw wachtwoord via deze link:",
        `De link werkt één keer en is ${opts.minutes} minuten geldig.`,
        "Heb je dit niet aangevraagd? Negeer dan deze mail; je wachtwoord blijft hetzelfde.",
      ];
  const button = en ? "Choose a new password" : "Nieuw wachtwoord kiezen";
  const subject = en ? "Reset your Qlopt password" : "Je Qlopt-wachtwoord opnieuw instellen";
  const text = [hello, "", lines[0], opts.link, "", lines[1], lines[2]].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f2a2a;max-width:520px">
<p>${esc(hello)}</p>
<p>${esc(lines[0])}</p>
<p><a href="${esc(opts.link)}" style="display:inline-block;background:#0e5a61;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none">${esc(button)}</a></p>
<p style="font-size:13px;color:#5b6b6b">${esc(opts.link)}</p>
<p>${esc(lines[1])}<br>${esc(lines[2])}</p>
</div>`;
  return { to: opts.to, subject, text, html };
}
