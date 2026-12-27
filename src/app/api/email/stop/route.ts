import { stopLink } from "@/lib/email";
import { check, db } from "@/lib/server/db";
import { readLink } from "@/lib/server/email-client";
import { answer, problem } from "@/lib/server/http";

/** Deletes the address. Mail apps call this from their own stop button, and our page calls it too. */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  return answer(async () => {
    const link = stopLink.safeParse(readLink(token.slice(0, 2000)));
    if (!link.success) return problem(400, "This link is not complete. Open it from the email again.");
    check(await db().from("email_subscriptions").delete().eq("email", link.data.email));
    return Response.json({ ok: true });
  }, "Alerts were not stopped. Try again in a few minutes.");
}
