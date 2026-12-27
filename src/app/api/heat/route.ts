import { coordinates } from "@/lib/report-input";
import { heatForVisitor } from "@/lib/server/allowance";
import { answer, problem } from "@/lib/server/http";

export async function GET(request: Request) {
  const input = coordinates.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!input.success) return problem(400, "Give a valid lat and lon.");
  return answer(
    async () => Response.json(await heatForVisitor(request, input.data.lat, input.data.lon), { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } }),
    "The forecast is not available right now. Try again in a few minutes.",
  );
}
