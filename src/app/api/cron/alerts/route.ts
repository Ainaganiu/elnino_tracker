import { timingSafeEqual } from "node:crypto";
import { riskLevel } from "@/lib/heat";
import { readingsAt } from "@/lib/heat-report";
import { check, db } from "@/lib/server/db";
import { sendAlertEmail } from "@/lib/server/email-client";
import { answer, problem } from "@/lib/server/http";
import { sendHeatAlert } from "@/lib/server/whatsapp-client";
import { getForecast } from "@/lib/weather";

const ADVICE = {
  low: "Drink water often.",
  moderate: "Take it slow outdoors and drink water often.",
  high: "Extreme heat warning: rest in shade at midday and drink water often.",
  extreme: "Stay indoors in the coolest room and check on older neighbours.",
};

function isAllowed(request: Request): boolean {
  const secret = process.env.APP_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return Boolean(secret) && given.length === expected.length && timingSafeEqual(given, expected);
}

interface Channel {
  table: "alert_subscriptions" | "email_subscriptions";
  id: "phone" | "email";
  atOnce: number;
  send: (to: string, place: string, feelsLike: number, advice: string) => Promise<void>;
}
const CHANNELS: Channel[] = [
  { table: "alert_subscriptions", id: "phone", atOnce: 10, send: sendHeatAlert },
  { table: "email_subscriptions", id: "email", atOnce: 2, send: sendAlertEmail }, // new accounts may send one a second
];
interface Subscription { to: string; place_name: string; lat: string; lon: string; threshold: number }
const PAGE = 500;

/** Marks the person as messaged today. False when another run got there first. */
async function claim({ table, id }: Channel, to: string, today: string): Promise<boolean> {
  const rows = check(await db().from(table).update({ last_sent_on: today }).eq(id, to)
    .or(`last_sent_on.is.null,last_sent_on.lt.${today}`).select("place_name"));
  return rows?.length === 1;
}

/** Runs each evening. Messages everyone whose place will reach their temperature tomorrow, at most once a day per channel. */
export async function POST(request: Request) {
  if (!isAllowed(request)) return problem(401, "Not allowed.");
  return answer(async () => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const result = { checked: 0, sent: 0, failed: 0 };
    const forecasts = new Map<string, Promise<number>>(); // one fresh forecast per place
    const tomorrowIn = (lat: number, lon: number) => {
      const key = `${lat},${lon}`;
      const known = forecasts.get(key) ?? getForecast(lat, lon, 0).then((f) => Math.round(readingsAt(f, now).days[1].feelsLikeHigh));
      forecasts.set(key, known);
      return known;
    };

    async function alertOne(channel: Channel, { to, place_name, lat, lon, threshold }: Subscription): Promise<void> {
      try {
        const feelsLike = await tomorrowIn(Number(lat), Number(lon));
        if (feelsLike < threshold || !(await claim(channel, to, today))) return;
        try {
          await channel.send(to, place_name, feelsLike, ADVICE[riskLevel(feelsLike)]);
        } catch (error) {
          check(await db().from(channel.table).update({ last_sent_on: null }).eq(channel.id, to)); // so a second run tries again
          throw error;
        }
        result.sent++;
      } catch (error) {
        result.failed++;
        console.error(`Alert not sent by ${channel.id}:`, error instanceof Error ? error.name : "unknown"); // never the number or address
      }
    }

    // One channel failing, WhatsApp say, must not stop the other.
    for (const channel of CHANNELS) {
      try {
        for (let after = "", page: Subscription[] | null = null; page === null || page.length === PAGE; after = page.at(-1)?.to ?? after) {
          page = (check(await db().from(channel.table).select(`to:${channel.id}, place_name, lat, lon, threshold`)
            .gt(channel.id, after).order(channel.id).limit(PAGE)) ?? []) as unknown as Subscription[];
          result.checked += page.length;
          for (let i = 0; i < page.length; i += channel.atOnce) await Promise.all(page.slice(i, i + channel.atOnce).map((s) => alertOne(channel, s)));
        }
      } catch (error) {
        result.failed++;
        console.error(`Alerts by ${channel.id} stopped:`, error instanceof Error ? error.message : "unknown");
      }
    }

    // Reports are hidden the moment they expire; this removes them for good, along with old counters.
    check(await db().from("reports").delete().lt("expires_at", now.toISOString()));
    check(await db().from("usage_counters").delete().lt("period", new Date(now.getTime() - 62 * 86_400_000).toISOString().slice(0, 10)));
    for (const kind of ["cell:%", "find:%"]) check(await db().from("usage_counters").delete().like("key", kind).lt("period", today));
    return Response.json(result, { status: result.failed ? 500 : 200 });
  }, "Alerts did not run.");
}
