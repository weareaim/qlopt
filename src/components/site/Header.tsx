import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Logo } from "./Logo";

const nav = [
  { to: "/product", label: "Product" },
  { to: "/voedingsindustrie", label: "Voedingsindustrie" },
  { to: "/aanpak", label: "Aanpak" },
  { to: "/team", label: "Team" },
  { to: "/contact", label: "Contact" },
] as const;

export function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <nav className="wrap nav" aria-label="Hoofdmenu">
        <Link className="brand" to="/" aria-label="Q-alina, naar de homepage">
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
        </ul>
        <div className="nav-cta">
          <Link className="btn btn--line" to="/auditklaar-scan">
            Doe de scan
          </Link>
          <Link className="btn" to="/contact">
            Pilotplek aanvragen
          </Link>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="nav-links"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Sluiten" : "Menu"}
          </button>
        </div>
      </nav>
    </header>
  );
}
