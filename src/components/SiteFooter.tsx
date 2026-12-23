import Link from "next/link";
import { Brand } from "./bits";

export const SOURCE_URL = "https://github.com/JoRo-Code/spinonce";
export const CONTACT_URL = "https://github.com/JoRo-Code/spinonce/issues";

/** Same footer on every page. With a host logo in the top bar, it credits SpinOnce instead. */
export function SiteFooter({ poweredBy = false }: { poweredBy?: boolean }) {
  return (
    <footer className="footer">
      <span className="footer-brand">
        {poweredBy && <span>Runs on</span>}
        <Brand />
      </span>
      <nav className="footer-links" aria-label="Site">
        <Link href="/privacy">Privacy</Link>
        <a href={SOURCE_URL} target="_blank" rel="noreferrer">Source</a>
        <a href={CONTACT_URL} target="_blank" rel="noreferrer">Contact</a>
      </nav>
    </footer>
  );
}
