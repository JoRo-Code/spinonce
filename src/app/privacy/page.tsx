import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/bits";
import { CONTACT_EMAIL, CONTACT_URL, SOURCE_URL, SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What SpinOnce stores, who can see it, and how to get something removed.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <main className="shell">
      <header className="topbar">
        <Brand />
        <nav className="nav">
          <Link href="/host" className="btn btn-quiet btn-sm">Your draws</Link>
        </nav>
      </header>
      <article className="prose">
        <h1>Privacy</h1>
        <p className="muted">Short version: no accounts, no cookies, no tracking. A draw’s list is public to anyone with its link once it’s locked.</p>

        <h2>Who runs SpinOnce</h2>
        <p>
          SpinOnce is run by Jonas Rosengren, Stockholm, Sweden. Contact: <a href={CONTACT_URL}>{CONTACT_EMAIL}</a>. Technical
          questions are also welcome on <a href={SOURCE_URL}>GitHub</a>.
        </p>

        <h2>Before you add names</h2>
        <p>
          You’re usually entering other people’s names. Only add people who know they’re in the draw, prefer first names or
          nicknames, and only add a picture of someone who’s fine with it. A locked draw can’t be edited, so check the list
          before you lock it.
        </p>

        <h2>What we store</h2>
        <ul>
          <li>What you enter in a draw: title, names, ticket counts, pictures, logo and colours, plus when it was created, locked and spun, and the result.</li>
          <li>A one-way fingerprint of your host key, so only you can edit the draft. The key itself stays in your browser.</li>
          <li>For rate limiting, a one-way hash of your IP address in an hourly counter. We don’t keep the address itself.</li>
          <li>While you watch a draw, an anonymous connection id for the “watching” count. It’s removed when you leave.</li>
        </ul>
        <p>No cookies, no analytics and no ads. Fonts are served from this site, not from Google.</p>

        <h2>Who can see it</h2>
        <p>
          A draft is visible only through its host link. Once locked, the list, pictures, record and result are visible to anyone
          with the draw’s link. Draw pages aren’t listed anywhere, but links can be passed on.
        </p>

        <h2>Where it’s kept</h2>
        <p>
          Draws are stored in Google Firebase in the EU (Finland), the watching count in Firebase in Belgium. The site runs on
          Vercel, with servers in Stockholm; Vercel keeps short-lived request logs.
        </p>

        <h2>Removing something</h2>
        <p>
          The host can delete a draft at any time. Locked draws can’t be changed from the site, because that’s what makes them
          trustworthy. If you’re in a draw and want your name or picture removed, email{" "}
          <a href={CONTACT_URL}>{CONTACT_EMAIL}</a> with the draw link and we’ll take it down.
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
