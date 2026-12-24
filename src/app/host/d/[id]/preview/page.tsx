import type { Metadata } from "next";
import { DrawPreview } from "@/components/DrawPreview";

export const metadata: Metadata = { title: "Preview", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DrawPreview id={id} />;
}
