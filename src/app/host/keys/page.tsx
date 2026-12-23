import type { Metadata } from "next";
import { ApiKeys } from "@/components/ApiKeys";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { title: "API keys", robots: { index: false } };

export default function Page() {
  return <ApiKeys mcpUrl={`${SITE_URL}/api/mcp`} />;
}
