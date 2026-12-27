import { z } from "zod";

export const REPORT_CATEGORIES = ["power_outage", "water_shortage", "extreme_heat"] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];
export interface Report { id: string; category: ReportCategory; note: string; lat: number; lon: number; createdAt: string }

/** Notes are public, so links and anything that looks like a phone number are taken out. */
export function cleanNote(note: string): string {
  return note
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "[link removed]")
    .replace(/\+?\d(?:[\s().-]?\d){6,}/g, "[number removed]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

export const reportInput = z.object({
  category: z.enum(REPORT_CATEGORIES),
  note: z.string().max(200).default("").transform(cleanNote),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  website: z.literal("").default(""), // a field people never see; bots that fill it in are refused
});

export const coordinates = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});
