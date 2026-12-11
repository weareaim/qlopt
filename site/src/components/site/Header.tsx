import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Logo } from "./Logo";

const nav = [
  { to: "/product", label: "Product" },
  { to: "/voedingsindustrie", label: "Voedingsindustrie" },
  { to: "/aanpak", label: "Aanpak" },
  { to: "/prijzen", label: "Prijzen" },
  { to: "/team", label: "Team" },
  { to: "/contact", label: "Contact" },
] as const;

export function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <nav className="wrap nav" aria-label="Hoofdmenu">
        <Link className="brand" to="/" aria-label="Qlopt, naar de homepage">
          <Logo />
        </Link>
        <ul className={open ? "nav-links open" : "nav-links"} id="nav-links">
          {nav.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                activeProps={{ "aria-current": "page" }}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            </li>
          ))}
          <li className="nav-login">
            <a href="https://app.qlopt-kwaliteit.nl">Inloggen</a>
          </li>
        </ul>
        <div className="nav-cta">
          <a className="btn btn--line" href="https://app.qlopt-kwaliteit.nl">
            Inloggen
          </a>
          <Link className="btn" to="/contact">
            Vraag een pilotplek aan
          </Link>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="nav-links"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Sluit menu" : "Open menu"}
          </button>
        </div>
      </nav>
    </header>
  );
}
