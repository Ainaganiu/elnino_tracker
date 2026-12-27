import { timingSafeEqual } from "node:crypto";
import { riskLevel } from "@/lib/heat";
import { readingsAt } from "@/lib/heat-report";
import { check, db } from "@/lib/server/db";
import { answer, problem } from "@/lib/server/http";
import { sendHeatAlert } from "@/lib/server/whatsapp-client";
import { getForecast } from "@/lib/weather";

const ADVICE = {
  low: "Drink water often.",
  moderate: "Take it slow outdoors and drink water often.",
  high: "Stay out of the midday sun and drink water often.",
  extreme: "Stay indoors in the coolest room and check on older neighbours.",
};

function isAllowed(request: Request): boolean {
  const secret = process.env.APP_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return Boolean(secret) && given.length === expected.length && timingSafeEqual(given, expected);
}

interface Subscription { phone: string; place_name: string; lat: string; lon: string; threshold: number }
const PAGE = 500;
const AT_ONCE = 10;

/** Marks the person as messaged today. False when another run got there first. */
async function claim(phone: string, today: string): Promise<boolean> {
  const rows = check(await db().from("alert_subscriptions").update({ last_sent_on: today }).eq("phone", phone)
    .or(`last_sent_on.is.null,last_sent_on.lt.${today}`).select("phone"));
  return rows?.length === 1;
}

/** Runs each evening. Messages everyone whose place will reach their temperature tomorrow, at most once a day. */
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

    async function alertOne({ phone, place_name, lat, lon, threshold }: Subscription): Promise<void> {
      try {
        const feelsLike = await tomorrowIn(Number(lat), Number(lon));
        if (feelsLike < threshold || !(await claim(phone, today))) return;
        try {
          await sendHeatAlert(phone, place_name, feelsLike, ADVICE[riskLevel(feelsLike)]);
        } catch (error) {
          check(await db().from("alert_subscriptions").update({ last_sent_on: null }).eq("phone", phone)); // so a second run tries again
          throw error;
        }
        result.sent++;
      } catch (error) {
        result.failed++;
        console.error("Alert not sent:", error instanceof Error ? error.name : "unknown"); // never the number
      }
    }

    for (let after = "", page: Subscription[] | null = null; page === null || page.length === PAGE; after = page.at(-1)?.phone ?? after) {
      page = (check(await db().from("alert_subscriptions").select("phone, place_name, lat, lon, threshold")
        .gt("phone", after).order("phone").limit(PAGE)) ?? []) as Subscription[];
      result.checked += page.length;
      for (let i = 0; i < page.length; i += AT_ONCE) await Promise.all(page.slice(i, i + AT_ONCE).map(alertOne));
    }

    // Reports are hidden the moment they expire; this removes them for good, along with old counters.
    check(await db().from("reports").delete().lt("expires_at", now.toISOString()));
    check(await db().from("usage_counters").delete().lt("period", new Date(now.getTime() - 62 * 86_400_000).toISOString().slice(0, 10)));
    for (const kind of ["cell:%", "find:%"]) check(await db().from("usage_counters").delete().like("key", kind).lt("period", today));
    return Response.json(result, { status: result.failed ? 500 : 200 });
  }, "Alerts did not run.");
}
