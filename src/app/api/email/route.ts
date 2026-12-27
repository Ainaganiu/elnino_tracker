import { emailInput } from "@/lib/email";
import { searchForVisitor } from "@/lib/server/allowance";
import { hashed, takeQuota, visitorKey } from "@/lib/server/db";
import { sendConfirmation } from "@/lib/server/email-client";
import { answer, problem } from "@/lib/server/http";
import { isNearNigeria } from "@/lib/visitor";

const PER_VISITOR = 5;
const PER_ADDRESS = 2; // so nobody can fill someone else's inbox
const PER_DAY = 100; // leaves room for the alerts themselves

/** Sends a link to confirm. Nothing is saved until the person opens it. */
export async function POST(request: Request) {
  const input = emailInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return problem(400, "Check your email address and town.");
  const { email, place, threshold, website } = input.data;
  if (website) return Response.json({ ok: true }); // a hidden field that only bots fill in
  if (!process.env.EMAIL_FROM) return problem(503, "Email alerts are not open yet.");
  return answer(async () => {
    const town = (await searchForVisitor(request, place, 10)).find((p) => isNearNigeria(p.lat, p.lon));
    if (!town) return problem(404, `We could not find "${place}" in Nigeria. Check the spelling or try a bigger town nearby.`);
    const allowed = (await takeQuota(`mail-from:${visitorKey(request)}`, PER_VISITOR)) && (await takeQuota(`mail-to:${hashed(email)}`, PER_ADDRESS)) && (await takeQuota("mail:all", PER_DAY));
    if (!allowed) return problem(429, "Too many confirmation emails were sent today. Look for one in your inbox or spam folder, or try again tomorrow.");
    await sendConfirmation(email, town, threshold);
    return Response.json({ ok: true, place: town.name });
  }, "The email was not sent. Try again in a few minutes.");
}
