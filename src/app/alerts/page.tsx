import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertsView } from "@/components/alerts-view";

export const metadata: Metadata = { title: "Heat alerts" };

export default function AlertsPage() {
  const digits = process.env.WHATSAPP_NUMBER?.replace(/\D/g, "");
  return <Suspense><AlertsView number={digits || null} email={Boolean(process.env.EMAIL_FROM)} /></Suspense>;
}
