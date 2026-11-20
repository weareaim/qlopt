import { Link } from "@tanstack/react-router";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <Link className="brand" to="/" aria-label="Q-alina, naar de homepage">
              <Logo />
            </Link>
            <p className="footer-line">Elke dag auditklaar.</p>
          </div>
          <div>
            <h2>Q-alina</h2>
            <ul>
              <li><Link to="/product">Product</Link></li>
              <li><Link to="/voedingsindustrie">Voedingsindustrie</Link></li>
              <li><Link to="/aanpak">Aanpak</Link></li>
              <li><Link to="/team">Team</Link></li>
            </ul>
          </div>
          <div>
            <h2>Begin hier</h2>
            <ul>
              <li><Link to="/auditklaar-scan">Auditklaar-scan</Link></li>
              <li><Link to="/contact">Pilotplek aanvragen</Link></li>
              <li><Link to="/aanpak" hash="vragen">Veelgestelde vragen</Link></li>
            </ul>
          </div>
          <div>
            <h2>Contact</h2>
            <ul>
              <li><a href="mailto:hallo@q-alina.nl">hallo@q-alina.nl</a></li>
              <li>Regio Nijmegen</li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 Q-alina B.V. in oprichting</span>
          <span>De assistent bereidt voor, de mens beslist.</span>
        </div>
      </div>
    </footer>
  );
}
