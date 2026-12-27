import { coolestWindow, type HealthGroup, type HourReading, type RiskLevel, riskLevel } from "./heat.ts";

export const ACTIVITIES = [
  { id: "market", label: "Market trip", hard: false },
  { id: "work", label: "Farm or site work", hard: true },
  { id: "exercise", label: "Exercise", hard: true },
  { id: "school", label: "Walk to school", hard: false },
  { id: "washing", label: "Washing", hard: false },
] as const;
export type ActivityId = (typeof ACTIVITIES)[number]["id"];

export interface Slot { day: "today" | "tomorrow"; from: number; until: number; feelsLike: number; level: RiskLevel }

const FIRST = 6, LAST = 19; // daylight across Nigeria, all year
const hourOf = (h: HourReading) => Number(h.time.slice(11, 13));

/**
 * The coolest daylight slot for an activity. Today wins unless tomorrow carries a lower warning. Hard work is warned as
 * early as vulnerable people are, because the body makes its own heat.
 */
export function bestSlot(today: readonly HourReading[], tomorrow: readonly HourReading[], now: number, id: ActivityId, length: number, groups: readonly HealthGroup[] = []): Slot | null {
  const hard = ACTIVITIES.find((a) => a.id === id)!.hard;
  const pick = (day: Slot["day"], hours: readonly HourReading[], earliest: number): Slot | null => {
    const best = coolestWindow(hours.filter((h) => hourOf(h) >= Math.max(FIRST, earliest) && hourOf(h) < LAST), length);
    if (!best) return null;
    const from = Number(best.start.slice(11, 13));
    return { day, from, until: from + length, feelsLike: Math.round(best.peakFeelsLike), level: riskLevel(best.peakFeelsLike, hard ? [...groups, "outdoor_worker"] : groups) };
  };
  const order: RiskLevel[] = ["low", "moderate", "high", "extreme"];
  const a = pick("today", today, now + 1); // the hour under way may be nearly over
  const b = pick("tomorrow", tomorrow, 0);
  if (!a || !b) return a ?? b;
  return order.indexOf(b.level) < order.indexOf(a.level) ? b : a;
}

export const isSafe = (slot: Slot) => slot.level === "low" || slot.level === "moderate";
