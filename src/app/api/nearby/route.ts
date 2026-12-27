import { nearestArea, placesNear } from "@/lib/places";
import { coordinates } from "@/lib/report-input";
import { problem } from "@/lib/server/http";
import { reportsNear } from "@/lib/server/reports";

/** Places and live reports. `reports` is null when the database is down, so places still show. */
export async function GET(request: Request) {
  const input = coordinates.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!input.success) return problem(400, "Give a valid lat and lon.");
  const { lat, lon } = input.data;
  const reports = await reportsNear(lat, lon).catch((error: unknown) => {
    console.error("Reports:", error instanceof Error ? error.message : error);
    return null;
  });
  return Response.json({ area: nearestArea(lat, lon), places: placesNear(lat, lon), reports }, { headers: { "Cache-Control": "no-store" } });
}
