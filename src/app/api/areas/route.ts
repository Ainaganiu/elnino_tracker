import { NIGERIAN_PLACES } from "@/lib/climate";
import { areasIn, nearestArea } from "@/lib/places";
import { coordinates } from "@/lib/report-input";
import { problem } from "@/lib/server/http";

/** The local areas of a state (`?state=Lagos`), or the one nearest a point (`?lat=6.5&lon=3.4`). Uses only data in the app. */
export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  if (query.state) {
    if (!NIGERIAN_PLACES.some((p) => p.state === query.state)) return problem(404, "Not a state in Nigeria.");
    return Response.json({ areas: areasIn(query.state) }, { headers: { "Cache-Control": "public, max-age=86400" } });
  }
  const point = coordinates.safeParse(query);
  if (!point.success) return problem(400, "Give a state, or a valid lat and lon.");
  return Response.json({ area: nearestArea(point.data.lat, point.data.lon) }, { headers: { "Cache-Control": "no-store" } });
}
