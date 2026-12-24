import type { Metadata } from "next";
import { getDrawAdmin } from "@/lib/admin";
import { DrawView } from "@/components/DrawView";
import { SITE_NAME } from "@/lib/site";
import { spinTimeLabel } from "@/lib/ogCard";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const draw = await getDrawAdmin(slug);
  // Drafts are private: never leak their title.
  if (!draw || draw.status === "draft") return { title: "Live draw", robots: { index: false } };
  const title = draw.title || "Untitled draw";
  const label = draw.status === "spun" ? "Winner drawn" : "Live draw";
  const tickets = draw.entries.reduce((a, e) => a + e.weight, 0);
  const winner = draw.status === "spun" && draw.result ? draw.result.name : null;
  // LinkedIn wants at least 100 characters; say something useful with them.
  const description = winner
    ? `${winner} won. The wheel was spun once, live, with the winner picked on the server. See the replay, all ${draw.entries.length} entries and the fingerprinted record.`
    : `${draw.entries.length} entries and ${tickets} tickets, locked and fingerprinted. ${
        draw.scheduledAt ? `The wheel spins live ${spinTimeLabel(draw.scheduledAt, draw.timeZone)}` : "The wheel spins live"
      }, once, and the winner is picked on the server. Watch it here.`;
  return {
    title,
    description,
    openGraph: {
      siteName: SITE_NAME,
      type: "article",
      title: `${title} — ${label}`,
      description,
      url: `/d/${slug}`,
      ...(draw.lockedAt ? { publishedTime: new Date(draw.lockedAt).toISOString() } : {}),
      ...(draw.spunAt ? { modifiedTime: new Date(draw.spunAt).toISOString() } : {}),
    },
    twitter: { card: "summary_large_image", title: `${title} — ${label}`, description },
    alternates: { canonical: `/d/${slug}` },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  // Render the wheel straight away; the browser then subscribes for live updates.
  const draw = await getDrawAdmin(slug);
  return <DrawView id={slug} initial={draw && draw.status !== "draft" ? draw : null} />;
}
