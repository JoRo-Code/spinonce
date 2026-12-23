import type { Metadata } from "next";
import { getDrawAdmin } from "@/lib/admin";
import { DrawView } from "@/components/DrawView";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const draw = await getDrawAdmin(slug);
  // Drafts are private: never leak their title.
  if (!draw || draw.status === "draft") return { title: "Live draw", robots: { index: false } };
  const title = draw.title || "Live draw";
  const description =
    draw.status === "spun"
      ? `The wheel has been spun. See the winner and the full audit log.`
      : `${draw.entries.length} entries, list locked. Watch the wheel spin live.`;
  return {
    title,
    description,
    openGraph: { title: `${title} — Live draw`, description, url: `/d/${slug}` },
    twitter: { card: "summary_large_image", title: `${title} — Live draw`, description },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  // Render the wheel straight away; the browser then subscribes for live updates.
  const draw = await getDrawAdmin(slug);
  return <DrawView id={slug} initial={draw && draw.status !== "draft" ? draw : null} />;
}
