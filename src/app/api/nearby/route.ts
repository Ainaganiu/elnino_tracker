import { coolPlacesNear } from "@/lib/places";
import { coordinates } from "@/lib/report-input";
import { problem } from "@/lib/server/http";
import { reportsNear } from "@/lib/server/reports";

/** Cool places and live reports. `reports` is null when the database is down, so cool places still show. */
export async function GET(request: Request) {
  const input = coordinates.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!input.success) return problem(400, "Give a valid lat and lon.");
  const { lat, lon } = input.data;
  const reports = await reportsNear(lat, lon).catch((error: unknown) => {
    console.error("Reports:", error instanceof Error ? error.message : error);
    return null;
  });
  return Response.json({ coolPlaces: coolPlacesNear(lat, lon), reports }, { headers: { "Cache-Control": "no-store" } });
}
