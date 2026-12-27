import { reportInput } from "@/lib/report-input";
import { check, db, takeQuota, visitorKey } from "@/lib/server/db";
import { answer, problem } from "@/lib/server/http";

const PER_VISITOR = 5;
const PER_DAY = 1000;

export async function POST(request: Request) {
  const input = reportInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return problem(400, "Choose what is happening and keep the note under 200 characters.");
  if (process.env.REPORTS === "off") return problem(503, "New reports are paused for now. You can still read the ones below.");
  return answer(async () => {
    if (!(await takeQuota(`report:${visitorKey(request)}`, PER_VISITOR))) return problem(429, "You have posted 5 reports today. You can post again tomorrow.");
    if (!(await takeQuota("report:all", PER_DAY))) return problem(429, "Too many reports today. Try again tomorrow.");
    const { category, note, lat, lon } = input.data;
    check(await db().from("reports").insert({ category, note, lat, lon }));
    return Response.json({ ok: true }, { status: 201 });
  }, "Your report was not posted. Try again in a few minutes.");
}
