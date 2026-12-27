import { z } from "zod";
import { confirmLink } from "@/lib/email";
import { check, db } from "@/lib/server/db";
import { readLink } from "@/lib/server/email-client";
import { answer, problem } from "@/lib/server/http";

const body = z.object({ token: z.string().max(2000) });

export async function POST(request: Request) {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) return problem(400, "This link is not complete. Open it from the email again.");
  return answer(async () => {
    const link = confirmLink.safeParse(readLink(input.data.token));
    if (!link.success || link.data.until < Date.now()) return problem(410, "This link no longer works. Ask for a new one on the Alerts page.");
    const { email, place, lat, lon, threshold } = link.data;
    check(await db().from("email_subscriptions").upsert({ email, place_name: place, lat, lon, threshold }, { onConflict: "email" }));
    return Response.json({ place, threshold });
  }, "Alerts were not turned on. Try again in a few minutes.");
}
