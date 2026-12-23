import { getDrawAdmin } from "@/lib/admin";
import { drawCard, OG_SIZE } from "@/lib/ogCard";

export const alt = "Live draw on SpinOnce";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return drawCard(await getDrawAdmin(slug));
}
