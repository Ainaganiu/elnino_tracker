import { getHeatReport } from "@/lib/heat-report";
import { coordinates } from "@/lib/report-input";
import { takeQuota, visitorKey } from "@/lib/server/db";
import { isNearNigeria } from "@/lib/visitor";
import { answer, problem } from "@/lib/server/http";

export async function GET(request: Request) {
  const input = coordinates.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!input.success) return problem(400, "Give a valid lat and lon.");
  const { lat, lon } = input.data;
  return answer(
    async () => {
      // The free weather allowance is kept for Nigeria. Elsewhere works too, within limits.
      if (!isNearNigeria(lat, lon) && !((await takeQuota(`far:${visitorKey(request)}`, 20)) && (await takeQuota("far:all", 500)))) {
        return problem(429, "Forecasts outside Nigeria are limited. Choose a place in Nigeria.");
      }
      return Response.json(await getHeatReport(lat, lon), { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } });
    },
    "The forecast is not available right now. Try again in a few minutes.",
  );
}
