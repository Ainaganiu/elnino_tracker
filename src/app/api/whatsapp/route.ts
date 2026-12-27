import { searchPlaces } from "@/lib/places";
import { check, db, hashed, takeQuota } from "@/lib/server/db";
import { problem } from "@/lib/server/http";
import { sendText } from "@/lib/server/whatsapp-client";
import { isNearNigeria } from "@/lib/visitor";
import { hasValidSignature, type InboundText, inboundTexts, isSnsUrl, parseCommand, snsEnvelope } from "@/lib/whatsapp";

const PER_PERSON = 20;
const PER_DAY = 1000;
const MAX_AGE = 2 * 3600 * 1000;
const HELP = "To get heat alerts, send: Alert me in Kano when it will feel like 39° or more. To stop them, send STOP.";

async function reply(phone: string, text: string): Promise<string> {
  const command = parseCommand(text);
  if (command.kind === "help") return HELP;
  if (command.kind === "stop") return "Heat alerts are off and your number has been deleted.";
  // Alerts run once each evening on Nigerian time, so they are only for places in and near Nigeria.
  const place = (await searchPlaces(command.place, 10)).find((p) => isNearNigeria(p.lat, p.lon));
  if (!place) return `I could not find "${command.place}" in Nigeria. Send the name of a town, for example: Alert me in Kano when it will feel like 39° or more.`;
  const { name, lat, lon } = place;
  check(await db().from("alert_subscriptions")
    .upsert({ phone, place_name: name, lat, lon, threshold: command.threshold }, { onConflict: "phone" }));
  return `Heat alerts are on for ${name}. I will message you the evening before it will feel like ${command.threshold}° or more. Reply STOP to end.`;
}

/** Handles one message once, however often SNS delivers it. */
async function handle({ id, from, text }: InboundText): Promise<void> {
  // STOP comes before anything that can fail or refuse. If the delete itself fails, SNS sends the message again.
  if (parseCommand(text).kind === "stop") check(await db().from("alert_subscriptions").delete().eq("phone", from));
  // Limits on replies, so two bots cannot talk to each other at our cost.
  if (!(await takeQuota(`wa-from:${hashed(from)}`, PER_PERSON)) || !(await takeQuota("wa:all", PER_DAY))) return;
  // Marked as done last: an error above leaves the message free to be delivered again.
  if (!(await takeQuota(`wa:${hashed(id)}`, 1, "month"))) return;
  let body: string;
  try {
    body = await reply(from, text);
  } catch (error) {
    console.error("WhatsApp message not handled:", error instanceof Error ? error.message : error);
    body = "That did not work. Please send your message again in a few minutes.";
  }
  await sendText(from, body).catch((error: unknown) => console.error("Reply not sent:", error instanceof Error ? error.name : "unknown"));
}

/** Receives WhatsApp messages from Amazon SNS. Nothing is acted on until its topic, age and signature are checked. */
export async function POST(request: Request) {
  const parsed = snsEnvelope.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem(400, "Not an SNS message.");
  const message = parsed.data;
  const topic = process.env.WHATSAPP_TOPIC_ARN;
  const isRecent = Math.abs(Date.now() - Date.parse(message.Timestamp)) < MAX_AGE;
  if (!topic || message.TopicArn !== topic || !isRecent || !isSnsUrl(message.SigningCertURL, topic)) return problem(403, "Not allowed.");
  const certificate = await fetch(message.SigningCertURL, { cache: "force-cache", redirect: "error", signal: AbortSignal.timeout(5000) }).then((r) => r.text());
  if (!hasValidSignature(message, certificate)) return problem(403, "Not allowed.");

  if (message.Type === "SubscriptionConfirmation") {
    if (!isSnsUrl(message.SubscribeURL, topic)) return problem(403, "Not allowed.");
    await fetch(message.SubscribeURL, { redirect: "error", signal: AbortSignal.timeout(5000) });
  } else if (message.Type === "Notification") {
    for (const text of inboundTexts(message.Message)) await handle(text);
  }
  return new Response(null, { status: 204 });
}
