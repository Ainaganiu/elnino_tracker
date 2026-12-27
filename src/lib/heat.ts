export type RiskLevel = "low" | "moderate" | "high" | "extreme";
export const HEALTH_GROUPS = ["outdoor_worker", "older_adult", "pregnant", "athlete", "parent"] as const;
export type HealthGroup = (typeof HEALTH_GROUPS)[number];

/** Lower bound of each level, in feels-like °C. Rounded from the US NWS heat index bands. */
const HIGH_FROM = 39;
const MODERATE_FROM = 32;
const EXTREME_FROM = 46;

/** People in a vulnerable group are warned this many °C earlier. */
const VULNERABLE_MARGIN = 2;

/** Uses the rounded temperature, so two readings shown as the same number never carry different warnings. */
export function riskLevel(feelsLike: number, groups: readonly HealthGroup[] = []): RiskLevel {
  const effective = Math.round(feelsLike) + (groups.length > 0 ? VULNERABLE_MARGIN : 0);
  if (effective >= EXTREME_FROM) return "extreme";
  if (effective >= HIGH_FROM) return "high";
  if (effective >= MODERATE_FROM) return "moderate";
  return "low";
}

export type OutdoorAdvice = "safe" | "caution" | "avoid";

export function outdoorAdvice(level: RiskLevel): OutdoorAdvice {
  if (level === "low") return "safe";
  return level === "moderate" ? "caution" : "avoid";
}

export interface HourReading { time: string; feelsLike: number }
export interface OutdoorWindow { start: string; end: string; advice: OutdoorAdvice; peakFeelsLike: number }

/** Joins neighbouring hours that carry the same advice. `end` is the last hour included. */
export function outdoorWindows(hours: readonly HourReading[], groups: readonly HealthGroup[] = []): OutdoorWindow[] {
  const windows: OutdoorWindow[] = [];
  for (const { time, feelsLike } of hours) {
    const advice = outdoorAdvice(riskLevel(feelsLike, groups));
    const last = windows.at(-1);
    if (last?.advice === advice) {
      last.end = time;
      last.peakFeelsLike = Math.max(last.peakFeelsLike, feelsLike);
    } else {
      windows.push({ start: time, end: time, advice, peakFeelsLike: feelsLike });
    }
  }
  return windows;
}

/** The coolest run of `length` consecutive hours, or null when there are too few hours. */
export function coolestWindow(hours: readonly HourReading[], length = 2): { start: string; end: string; peakFeelsLike: number } | null {
  let best: { start: string; end: string; peakFeelsLike: number } | null = null;
  for (let i = 0; i + length <= hours.length; i++) {
    const run = hours.slice(i, i + length);
    const peakFeelsLike = Math.max(...run.map((h) => h.feelsLike));
    if (!best || peakFeelsLike < best.peakFeelsLike) best = { start: run[0].time, end: run[length - 1].time, peakFeelsLike };
  }
  return best;
}

/** Degrees above (or below) the 1991-2020 average high for that calendar month. `monthlyNormals` starts at January. */
export function anomaly(dailyHigh: number, isoDate: string, monthlyNormals: readonly number[]): number {
  const month = Number(isoDate.slice(5, 7)) - 1;
  const normal = monthlyNormals[month];
  if (normal === undefined) throw new RangeError(`No normal for ${isoDate}`);
  return Math.round((dailyHigh - normal) * 10) / 10;
}

export function clock(hour: number): string {
  const h = hour % 24;
  if (h === 0) return "midnight";
  if (h === 12) return "noon";
  return `${h % 12} ${h < 12 ? "am" : "pm"}`;
}

const SEVERITY: readonly RiskLevel[] = ["low", "moderate", "high", "extreme"];

/** One plain sentence about the rest of the day. `hours` holds the 24 readings from midnight; `now` is the current hour. */
export function dayHeadline(hours: readonly HourReading[], now: number, groups: readonly HealthGroup[] = []): string {
  const levels = hours.map((h) => SEVERITY.indexOf(riskLevel(h.feelsLike, groups)));
  const worst = Math.max(...levels.slice(now));
  if (worst === 0) return levels.some((l) => l > 0) ? "The worst of today's heat has passed" : "Fine to be outside all day";
  const from = levels.indexOf(worst, now);
  const until = levels.lastIndexOf(worst) + 1;
  const allDay = until === 24 && levels.indexOf(worst) === 0;
  const span = allDay ? "all day" : from === now ? `until ${clock(until)}` : `from ${clock(from)} to ${clock(until)}`;
  if (worst === 1) return `Take it slow ${span}`;
  return worst === 2 ? `Extreme heat warning ${span}` : `Dangerous heat: stay indoors ${span}`;
}

/** The date and hour on the wall clock in a time zone. */
export function localTime(timezone: string, at: Date): { date: string; hour: number } {
  const text = at.toLocaleString("sv-SE", { timeZone: timezone }); // "2026-12-27 09:05:00"
  return { date: text.slice(0, 10), hour: Number(text.slice(11, 13)) };
}

/**
 * The lowest it will feel tonight, from 9 pm to 6 am. Before 6 am, the rest of this night. Null when hours are missing.
 * WHO's ideal of 24° indoors at night is out of reach on most nights in Nigeria, so the app does not warn on that. It
 * calls a night hot when it never drops out of the same "take it slow" band that it uses by day.
 */
export function tonightLow(today: readonly HourReading[], tomorrow: readonly HourReading[], now: number): number | null {
  const night = now < 6 ? today.slice(now, 6) : [...today.slice(Math.max(21, now)), ...tomorrow.slice(0, 6)];
  return night.length && (now < 6 || tomorrow.length >= 6) ? Math.round(Math.min(...night.map((h) => h.feelsLike))) : null;
}
