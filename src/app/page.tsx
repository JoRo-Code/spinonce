import Link from "next/link";
import { Brand } from "@/components/bits";
import { Wheel } from "@/components/Wheel";
import { buildSlices } from "@/lib/draw";

const demo = [
  { name: "Oscar", weight: 3 },
  { name: "Jonas", weight: 4 },
  { name: "Sophie", weight: 3 },
  { name: "Maja", weight: 2 },
  { name: "Elias", weight: 3 },
];

export default function Home() {
  return (
    <div className="theme-root">
    <main className="shell">
      <header className="topbar">
        <Brand />
        <Link href="/host" className="link">Your draws</Link>
      </header>
      <section className="landing">
        <div className="landing-copy">
          <h1>
            One list. One spin.
            <br />
            <span className="accent">Everyone watching.</span>
          </h1>
          <p className="lead">
            Run a weighted prize draw that people can watch live from their phone, and check afterwards. The list
            is locked and fingerprinted before the spin, the result is drawn on the server, and the wheel can only be
            spun once.
          </p>
          <div className="row">
            <Link href="/host" className="btn btn-primary btn-big">Start a draw</Link>
          </div>
          <ol className="steps">
            <li><strong>Paste your list.</strong> One line per ticket — repeat a name to give it more chances.</li>
            <li><strong>Lock it.</strong> The list is frozen and its SHA-256 hash is published.</li>
            <li><strong>Share the link and spin.</strong> Everyone sees the same spin, live, at the same moment.</li>
          </ol>
        </div>
        <div className="landing-wheel" aria-hidden>
          <Wheel entries={demo} slices={buildSlices(demo)} angle={-14} label="Spin once" />
        </div>
      </section>
    </main>
    </div>
  );
}
