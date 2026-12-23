import Link from "next/link";
import { Brand } from "@/components/bits";
import { DemoWheel } from "@/components/DemoWheel";
import { SiteFooter } from "@/components/SiteFooter";
import { StartDraw } from "@/components/StartDraw";
import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  openGraph: { siteName: SITE_NAME, type: "website", url: "/" },
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <main className="shell">
      <header className="topbar">
        <Brand />
        <nav className="nav">
          <Link href="/host" className="btn btn-quiet btn-sm">Your draws</Link>
          <StartDraw className="btn btn-primary btn-sm" />
        </nav>
      </header>

      <section className="hero">
        <span className="tag">
          <span className="dot dot-live" aria-hidden />
          Live prize draws
        </span>
        <h1>Spin once. Everyone watches.</h1>
        <p className="lead">
          Paste a list, lock it, and spin the wheel live for everyone with the link. Fair, verifiable, and impossible to redo.
        </p>
        <div className="row" style={{ justifyContent: "center" }}>
          <StartDraw className="btn btn-primary btn-lg" />
        </div>
        <p className="fine">No account needed</p>
      </section>

      <section className="surface demo" aria-label="Example wheel">
        <DemoWheel />
      </section>

      <section className="steps">
        <div className="step">
          <span className="label">01</span>
          <h3>Paste your list</h3>
          <p>One name per line. Write “Amalia, 13” to give someone 13 tickets.</p>
        </div>
        <div className="step">
          <span className="label">02</span>
          <h3>Lock it and share the link</h3>
          <p>The list is frozen and fingerprinted. Share the link before the spin, so everyone sees it hasn’t happened yet.</p>
        </div>
        <div className="step">
          <span className="label">03</span>
          <h3>Spin once, while everyone watches</h3>
          <p>Everyone with the link sees the same spin at the same moment. It can’t be redone.</p>
        </div>
      </section>

      <section className="fair" aria-labelledby="fair-h">
        <h2 id="fair-h">How you can check it</h2>
        <div className="fair-grid">
          <div>
            <h3>Fingerprinted before the spin</h3>
            <p>Locking publishes a SHA-256 fingerprint of the list and the wheel. Any change afterwards would change the fingerprint.</p>
          </div>
          <div>
            <h3>Picked on the server, once</h3>
            <p>The winner comes from a cryptographic random number on our server, not from the host’s browser. A locked draw can’t be edited, respun or deleted.</p>
          </div>
          <div>
            <h3>A public record</h3>
            <p>Every draw page shows when it was created, locked and spun, and lets anyone recheck the fingerprint in their own browser.</p>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
