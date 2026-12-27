import { getStateHeat } from "@/lib/heat-report";
import { answer } from "@/lib/server/http";

export async function GET() {
  return answer(
    async () => Response.json(await getStateHeat(), { headers: { "Cache-Control": "public, max-age=300, s-maxage=900" } }),
    "State readings are not available right now.",
  );
}
