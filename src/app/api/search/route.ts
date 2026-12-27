import { searchForVisitor } from "@/lib/server/allowance";
import { answer } from "@/lib/server/http";

export async function GET(request: Request) {
  const text = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
  return answer(
    async () => Response.json(await searchForVisitor(request, text, 5, true), { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } }),
    "Place search is not available right now.",
  );
}
