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

const DANGER_SIGNS = [
  /\b(?:faint|pass(?:ed|ing|es)? out|black(?:ed|ing) out|unconscious|unresponsive|collaps|confus|delirious|seizure|convuls|fits\b|heat ?stroke|sun ?stroke|vomit|throwing up|dizz)/,
  /(?:n't|\b(?:not|cannot|cant|wont|isnt|dont|doesnt|didnt|wasnt|arent|couldnt|aint|unable to|never|no longer|stopped|barely|hardly|hard to|trouble|difficulty|struggling to))(?: \w+){0,2} (?:wak|respond|breath|sweat|mov)/,
  /(?:\b(?:feel(?:s|ing)?|felt|is|are|am|was|looks?|got|getting|fell|fallen)|'s|'m|'re) (?:(?:very|really|so|quite|seriously) )?(?:ill|sick|unwell)\b/,
];

/** Danger signs get the fixed answer above and never reach the AI. It is better to show it too often than too rarely. */
export function isEmergency(question: string): boolean {
  const text = question.toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, " ");
  return DANGER_SIGNS.some((sign) => sign.test(text));
}

const AMOUNT = "(?:\\d+(?:\\.\\d+)?|an?|one|two|three|four|five|six|half an?|some|several)";
const UNSAFE = [
  new RegExp(`\\b${AMOUNT}[ -]?(?:mg|mcg|ml|milli\\w+|tablets?|pills?|capsules?|caplets?|doses?|tea ?spoons?|table ?spoons?)\\b`),
  /\b(?:paracetamol|panadol|acetaminophen|tylenol|ibuprofen|aspirin|diclofenac|emzor|antibiotics?|antimalarials?)\b/,
  // A diagnosis ("you may have heat stroke"), but not prevention ("avoid dehydration") or a condition ("if you have ...").
  /(?<!\b(?:if|when|unless) )\byou(?:'ve| have|(?: may| might| could| must| probably| likely)+ (?:have|be having|be suffering from)| probably have|(?:'re| are)(?: probably| likely)? (?:having|suffering from))(?: got)?(?: a| mild| severe)* (?:heat ?stroke|sun ?stroke|heat exhaustion|malaria|dehydration)\b/,
  /(?<!\b(?:if|when|unless) )\byou(?:'re| are)(?: probably| likely| a bit| very)? dehydrated\b/,
];

/** Catches answers that stray into medicines, doses or diagnosis. */
export function isUnsafeAnswer(answer: string): boolean {
  const text = answer.toLowerCase().replace(/[’‘`]/g, "'");
  return UNSAFE.some((pattern) => pattern.test(text));
}
