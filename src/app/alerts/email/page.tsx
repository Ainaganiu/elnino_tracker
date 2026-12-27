import type { Metadata } from "next";
import { EmailLinkView } from "@/components/email-link-view";

export const metadata: Metadata = { title: "Email alerts", robots: { index: false, follow: false } };

export default function EmailLinkPage() {
  return <EmailLinkView />;
}
