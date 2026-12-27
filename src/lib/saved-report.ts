import { localTime } from "./heat.ts";
import type { HeatReport } from "./heat-report.ts";

/** A forecast kept on the phone, brought up to the current hour. Null once its day is over: yesterday's heat must never look like today's. */
export function reviveReport(report: HeatReport, at: Date): HeatReport | null {
  if (!report.timezone) return null; // saved by an older version of the app
  const { date, hour } = localTime(report.timezone, at);
  return atClock(report, date, hour);
}

/** The same for a date and hour already read from the clock. */
export function atClock(report: HeatReport, date: string, hour: number): HeatReport | null {
  const reading = report.hours[hour];
  return date === report.now.date && reading ? { ...report, now: { date, hour, feelsLike: reading.feelsLike } } : null;
}
