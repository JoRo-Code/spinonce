import Link from "next/link";
import { Brand } from "@/components/bits";
import { DemoWheel } from "@/components/DemoWheel";

export default function Home() {
  return (
    <main className="shell">
      <header className="topbar">
        <Brand />
        <nav className="nav">
          <Link href="/host" className="btn btn-quiet btn-sm">Your draws</Link>
          <Link href="/host" className="btn btn-primary btn-sm">Start a draw</Link>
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
          <Link href="/host" className="btn btn-primary btn-lg">Start a draw</Link>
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
          <p>One name per line. Repeat a name to give it more tickets.</p>
        </div>
        <div className="step">
          <span className="label">02</span>
          <h3>Lock it</h3>
          <p>The list is frozen and fingerprinted, so nobody can change it afterwards.</p>
        </div>
        <div className="step">
          <span className="label">03</span>
          <h3>Spin, once</h3>
          <p>Everyone with the link sees the same spin at the same moment.</p>
        </div>
      </section>

      <footer className="footer">
        <Brand />
        <span>spinonce.app</span>
      </footer>
    </main>
  );
}
