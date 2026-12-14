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

function layout(
  hello: string,
  paragraphs: string[],
  button: { label: string; link: string } | null,
  footer: string[],
) {
  const text = [
    hello,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...(button ? [button.link, ""] : []),
    ...footer,
  ].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f2a2a;max-width:520px">
<p>${esc(hello)}</p>
${paragraphs.map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("\n")}
${
  button
    ? `<p><a href="${esc(button.link)}" style="display:inline-block;background:#0e5a61;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none">${esc(button.label)}</a></p>
<p style="font-size:13px;color:#5b6b6b">${esc(button.link)}</p>`
    : ""
}
<p style="font-size:13px;color:#5b6b6b">${footer.map(esc).join("<br>")}</p>
</div>`;
  return { text, html };
}

/** Invitation for a contact of a supplier to the supplier portal (Dutch with "u", or English). */
export function supplierInviteMail(opts: {
  /** The login already has a password: sign in instead of choosing one. */
  existing?: boolean;
  to: string;
  name: string | null;
  organization: string;
  supplier: string;
  link: string;
  days: number;
  locale: string | null;
}): Mail {
  const en = opts.locale === "en";
  const hello = en ? `Dear ${opts.name ?? "supplier"},` : `Beste ${opts.name ?? "leverancier"},`;
  const paragraphs = en
    ? [
        `${opts.organization} invites you to the supplier portal. There you upload the certificates, specifications and declarations that ${opts.organization} asks of ${opts.supplier}, and you see which documents are still missing or expire soon.`,
        opts.existing
          ? `You already have an account for the portal. Sign in with your email address and password, then choose ${opts.organization}.`
          : "Choose a password with this link to sign in:",
      ]
    : [
        `${opts.organization} nodigt u uit voor het leveranciersportaal. Daar levert u de certificaten, specificaties en verklaringen aan die ${opts.organization} van ${opts.supplier} vraagt, en ziet u welke documenten nog ontbreken of bijna verlopen.`,
        opts.existing
          ? `U heeft al een account voor het portaal. Log in met uw e-mailadres en wachtwoord en kies daarna ${opts.organization}.`
          : "Kies via deze link een wachtwoord om in te loggen:",
      ];
  const button = opts.existing
    ? { label: en ? "Sign in" : "Inloggen", link: opts.link }
    : { label: en ? "Choose a password" : "Wachtwoord kiezen", link: opts.link };
  const footer = opts.existing
    ? en
      ? ["Forgot your password? Choose a new one on the sign-in page."]
      : ["Wachtwoord vergeten? Kies een nieuw wachtwoord op de inlogpagina."]
    : en
      ? [
          `The link works once and for ${opts.days} days. After that, ${opts.organization} can send a new invitation.`,
        ]
      : [
          `De link werkt één keer en is ${opts.days} dagen geldig. Daarna kan ${opts.organization} een nieuwe uitnodiging sturen.`,
        ];
  const subject = en
    ? `Invitation to the supplier portal of ${opts.organization}`
    : `Uitnodiging voor het leveranciersportaal van ${opts.organization}`;
  return { to: opts.to, subject, ...layout(hello, paragraphs, button, footer) };
}

/** Reminder of documents to upload in the supplier portal. */
export function supplierReminderMail(opts: {
  to: string;
  name: string | null;
  organization: string;
  supplier: string;
  items: string[];
  link: string;
  locale: string | null;
}): Mail {
  const en = opts.locale === "en";
  const shown = opts.items.slice(0, 10);
  const more = opts.items.length - shown.length;
  const list =
    shown.map((i) => `- ${i}`).join("\n") +
    (more > 0 ? (en ? `\n- and ${more} more` : `\n- en nog ${more}`) : "");
  const hello = en ? `Dear ${opts.name ?? "supplier"},` : `Beste ${opts.name ?? "leverancier"},`;
  const paragraphs = en
    ? [
        `${opts.organization} still needs these documents from ${opts.supplier}, because they are missing, expired, expire within three months or were rejected:`,
        list,
        "Upload them in the supplier portal:",
      ]
    : [
        `${opts.organization} heeft van ${opts.supplier} nog deze documenten nodig, omdat ze ontbreken, verlopen zijn, binnen drie maanden verlopen of zijn afgekeurd:`,
        list,
        "Upload ze in het leveranciersportaal:",
      ];
  const button = { label: en ? "Open the supplier portal" : "Leveranciersportaal openen", link: opts.link };
  const footer = en
    ? ["Forgot your password? Choose a new one on the sign-in page."]
    : ["Wachtwoord vergeten? Kies een nieuw wachtwoord op de inlogpagina."];
  const subject = en
    ? `Documents for ${opts.organization}: ${opts.items.length} to upload`
    : `Documenten voor ${opts.organization}: ${opts.items.length} aan te leveren`;
  return { to: opts.to, subject, ...layout(hello, paragraphs, button, footer) };
}
