import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import { ALERT_MAX, ALERT_MIN } from "@/lib/alert-request";
import { type AssistantAnswer, assistantInput, EMERGENCY_ANSWER, isEmergency, isUnsafeAnswer } from "@/lib/assistant";
import { placeLabel, townOf } from "@/lib/default-place";
import { clock, coolestWindow, dayHeadline } from "@/lib/heat";
import { GROUP_NAMES, groupOf } from "@/lib/place-groups";
import { type Place, placesNear } from "@/lib/places";
import { heatForVisitor, searchForVisitor } from "@/lib/server/allowance";
import { takeQuota, visitorKey } from "@/lib/server/db";
import { problem } from "@/lib/server/http";

const PER_VISITOR_PER_DAY = 15;
const PER_DAY = 200; // so one bad day cannot use up the month
const PER_MONTH = 3000;

const INSTRUCTIONS = `You help people in Nigeria stay safe in the heat. Answer in one to three short, plain sentences, in the language of the question.
Use the tools for any temperature, time or place, and never invent one. Give general heat advice only: no diagnosis, medicines, doses or judging how ill someone is. Send health questions to a health worker, and danger signs to 112.
When someone wants an alert, call proposeAlert. It only prepares the request, which the person then confirms.
If the question is not about heat, weather, water, shade or this app, say what you can help with.`;

async function heatFacts(request: Request, place: Place) {
  const { now, hours, days, anomaly } = await heatForVisitor(request, place.lat, place.lon);
  const daytime = hours.filter((h) => { const hour = Number(h.time.slice(11, 13)); return hour >= Math.max(5, now.hour) && hour <= 20; });
  const coolest = coolestWindow(daytime);
  return {
    place: placeLabel(place),
    today: dayHeadline(hours, now.hour),
    feelsLikeNow: Math.round(now.feelsLike),
    coolestTwoHoursLeft: coolest && `${clock(Number(coolest.start.slice(11, 13)))} to ${clock(Number(coolest.end.slice(11, 13)) + 1)}, feels like ${Math.round(coolest.peakFeelsLike)}°`,
    degreesAboveNormal: anomaly,
    nextDays: days.map((d) => `${d.date}: feels like up to ${Math.round(d.feelsLikeHigh)}°`),
  };
}

/** Used when the AI is off, over its limit or unsafe, so people always get something true. */
async function plainAnswer(request: Request, place: Place): Promise<AssistantAnswer> {
  const facts = await heatFacts(request, place);
  const coolest = facts.coolestTwoHoursLeft ? ` The coolest time left today is ${facts.coolestTwoHoursLeft}.` : "";
  return { text: `${facts.today} in ${placeLabel(place)}.${coolest} Drink water often and rest in shade.` };
}

async function askModel(request: Request, question: string, place: Place, modelId: string): Promise<AssistantAnswer> {
  const bedrock = createAmazonBedrock({ region: process.env.BEDROCK_REGION, credentialProvider: fromNodeProviderChain() });
  let alert: AssistantAnswer["alert"];
  const { text } = await generateText({
    model: bedrock(modelId),
    instructions: INSTRUCTIONS,
    prompt: `The person's place is ${placeLabel(place)}.\nTheir question: ${question}`,
    maxOutputTokens: 300,
    stopWhen: isStepCount(4),
    abortSignal: AbortSignal.timeout(20_000),
    tools: {
      getHeat: tool({
        description: "Today's heat, the coolest hours left today and the next days. Leave town out for the person's own place.",
        inputSchema: z.object({ town: z.string().max(80).optional() }),
        execute: async ({ town }) => {
          const where = town ? (await searchForVisitor(request, town, 1))[0] : place;
          return where ? heatFacts(request, where) : { error: "Town not found" };
        },
      }),
      findPlaces: tool({
        description: "The nearest places to the person, from OpenStreetMap: cool (parks, libraries, malls), water (water points, wells that need treating), eat (restaurants, shops), medical (hospitals, clinics, pharmacies, police, fire), rest (places of worship, fuel and bus stations, hotels, toilets) or market. Opening hours are not known, and air conditioning only where it says so.",
        inputSchema: z.object({ need: z.enum(GROUP_NAMES).default("cool") }),
        execute: async ({ need }) => placesNear(place.lat, place.lon).filter((p) => groupOf(p.kind) === need).slice(0, 6).map(({ name, kind, km, ac }) => ({ name, kind, km, airConditioned: ac })),
      }),
      proposeAlert: tool({
        description: "Prepares a WhatsApp heat alert for the person to confirm. Saves nothing.",
        inputSchema: z.object({ town: z.string().max(80).optional(), feelsLike: z.number().int().min(ALERT_MIN).max(ALERT_MAX).default(39) }),
        execute: async ({ town, feelsLike }) => {
          if (!town && !townOf(place)) return { error: "Ask which town the alert is for." };
          alert = { place: town ?? townOf(place), threshold: feelsLike };
          return { prepared: alert, note: "Ask the person to confirm below." };
        },
      }),
    },
  });
  return text.trim() && !isUnsafeAnswer(text) ? { text: text.trim(), alert } : plainAnswer(request, place);
}

export async function POST(request: Request) {
  const input = assistantInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return problem(400, "Ask a question of up to 300 characters.");
  const { question, place } = input.data;
  if (isEmergency(question)) return Response.json(EMERGENCY_ANSWER);

  const modelId = process.env.BEDROCK_MODEL_ID;
  try {
    // Quotas fail closed: with no database to count in, the AI is not called.
    const allowed = modelId && process.env.ASSISTANT_AI !== "off"
      && (await takeQuota(`ai:${visitorKey(request)}`, PER_VISITOR_PER_DAY)) && (await takeQuota("ai:day", PER_DAY)) && (await takeQuota("ai:all", PER_MONTH, "month"));
    if (allowed) return Response.json(await askModel(request, question, place, modelId));
  } catch (error) {
    console.error("Assistant:", error instanceof Error ? error.message : error);
  }
  return plainAnswer(request, place).then((a) => Response.json(a), () => problem(503, "I cannot check the heat right now. Try again in a few minutes."));
}
