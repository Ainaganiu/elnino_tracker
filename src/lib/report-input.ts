import { z } from "zod";

export const REPORT_CATEGORIES = ["power_outage", "water_shortage", "extreme_heat"] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];
export interface Report { id: string; category: ReportCategory; note: string; lat: number; lon: number; createdAt: string }

const LINK = /(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|\b(?:[a-z0-9-]+\.)+(?:com|ng|net|org|info|io|co|me|link|xyz|app|site|online|shop|biz|ly|gl)\b(?:\/\S*)?/gi;
const LONG_NUMBER = /[+(]{0,2}\d(?:[\s().\/-]{0,4}\d){6,}/g;
// Only when they stand alone, so that a piece of a phone number is never taken for a date.
const DATE_OR_TIME = /(?<!\d[-/.]?)(?:\d{1,2}([-/.])\d{1,2}\1\d{2,4}|\d{4}([-/.])\d{1,2}\2\d{1,2})(?![-/.]?\d)|(?<!\d[/.:]?)\d{1,2}[.:]\d{2}(?![/.:]?\d)/g;
const digitsBeyondDates = (text: string) => text.replace(DATE_OR_TIME, " ").replace(/\D/g, "").length;

/** Notes are public, so links, addresses and anything that looks like a phone number are taken out. Dates stay. */
export function cleanNote(note: string): string {
  return note
    .replace(LINK, "[link removed]")
    .replace(LONG_NUMBER, (number) => (digitsBeyondDates(number) < 5 ? number : "[number removed]"))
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
