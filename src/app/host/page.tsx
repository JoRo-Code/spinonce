import type { Metadata } from "next";
import { Dashboard } from "@/components/Dashboard";

export const metadata: Metadata = { title: "Your draws", robots: { index: false } };

export default function Page() {
  return <Dashboard />;
}
