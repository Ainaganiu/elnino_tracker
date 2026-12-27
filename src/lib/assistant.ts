import { z } from "zod";

export const assistantInput = z.object({
  question: z.string().trim().min(2).max(300),
  place: z.object({ name: z.string().max(120), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }),
});
export interface AssistantAnswer { text: string; urgent?: boolean; alert?: { place: string; threshold: number } }

export const EMERGENCY_ANSWER: AssistantAnswer = {
  urgent: true,
  text: "This can be an emergency. Call 112 now. While you wait, move the person to shade, loosen their clothing and cool their skin with water and moving air. If they are awake and can swallow, give small sips of water. Do not leave them alone.",
};

/** Danger signs get the fixed answer above and never reach the AI. */
export const isEmergency = (question: string) =>
  /\b(faint|passed out|unconscious|collaps|confus|seizure|convuls|not (?:waking|responding|breathing|sweating)|stopped sweating|heat ?stroke|fits\b|(?:feel(?:s|ing)?|felt) (?:(?:very|really|so) )?(?:ill|sick|unwell))/i.test(question);

/** Catches answers that stray into doses or diagnosis. */
export const isUnsafeAnswer = (text: string) =>
  /\b\d+(?:\.\d+)?\s?(?:mg|mcg|ml|milligrams?|tablets?|pills?)\b|\byou (?:have|are suffering from) (?:heat ?stroke|malaria|dehydration)|\bparacetamol|\bibuprofen|\baspirin/i.test(text);
