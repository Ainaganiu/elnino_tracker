import type { Metadata } from "next";
import { MapView } from "@/components/map-view";
import { getStateHeat } from "@/lib/heat-report";

export const metadata: Metadata = { title: "Map" };

export default async function MapPage() {
  const initial = await getStateHeat().catch((error: unknown) => {
    // A build must not fail because the forecast is down. Once live, throwing keeps the last good page.
    if (process.env.NEXT_PHASE === "phase-production-build") return { date: "", states: [] };
    throw error;
  });
  return <MapView initial={initial} />;
}
