import "server-only";
import { NIGERIAN_PLACES } from "../climate";
import { getHeatReport, type HeatReport } from "../heat-report";
import { type Place, searchPlaces } from "../places";
import { isNearNigeria } from "../visitor";
import { check, db, takeQuota } from "./db";

// Open-Meteo's free plan allows 10,000 calls a day. State capitals and the map can use about 1,800, and the evening
// alerts need their share, so everything else visitors ask for gets this much.
const NEW_FORECASTS_A_DAY = 4000;
const NEW_SEARCHES_A_DAY = 3000;

/** Thrown when the day's allowance for new lookups is used up. */
export class AllowanceError extends Error {}

/**
 * Lets a lookup through if it was already made this period, or if the day's allowance still has room. Only lookups
 * that were let through are recorded, so a flood of made-up ones can neither get past the limit nor fill the table.
 */
async function allow(key: string, counter: string, limit: number): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const known = check(await db().from("usage_counters").select("key").eq("key", key).eq("period", today).limit(1));
  if (known?.length) return true;
  if (!(await takeQuota(counter, limit))) return false;
  await takeQuota(key, 1);
  return true;
}

const snap = (degrees: number) => Math.round(degrees * 20) / 20; // about 5 km, so neighbours share one saved forecast
const cell = (lat: number, lon: number) => `${snap(lat).toFixed(2)},${snap(lon).toFixed(2)}`;
const CAPITALS = new Map(NIGERIAN_PLACES.map((p) => [cell(p.lat, p.lon), p]));

/** The heat report for a visitor. Every route that takes a place from a visitor must use this, not getHeatReport. */
export async function heatForVisitor(lat: number, lon: number): Promise<HeatReport> {
  const key = cell(lat, lon);
  const capital = CAPITALS.get(key);
  if (capital) return getHeatReport(capital.lat, capital.lon); // always available
  const allowed = await allow(`cell:${key}:${new Date().getUTCHours()}`, "forecasts", NEW_FORECASTS_A_DAY).catch((error: unknown) => {
    // Without the database nothing can be counted. Heat advice for Nigeria matters more than the limit.
    console.error("Allowance not checked:", error instanceof Error ? error.message : error);
    if (!isNearNigeria(lat, lon)) throw error;
    return true;
  });
  if (!allowed) throw new AllowanceError();
  return getHeatReport(snap(lat), snap(lon));
}

/** Place search for a visitor. */
export async function searchForVisitor(text: string, limit?: number): Promise<Place[]> {
  const query = text.trim().toLowerCase().slice(0, 80);
  const allowed = await allow(`find:${query}`, "searches", NEW_SEARCHES_A_DAY).catch(() => true);
  if (!allowed) throw new AllowanceError();
  return searchPlaces(query, limit);
}
