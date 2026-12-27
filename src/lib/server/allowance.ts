import "server-only";
import { NIGERIAN_PLACES } from "../climate";
import { getHeatReport, type HeatReport } from "../heat-report";
import { cleanSearch, type Place, searchLocal, searchPlaces } from "../places";
import { isNearNigeria } from "../visitor";
import { check, db, takeQuota, visitorKey } from "./db";

// Open-Meteo's free plan allows 10,000 calls a day. State capitals and the map can use about 1,800, and the evening
// alerts need their share, so everything else visitors ask for gets this much.
// One connection's share is generous, because many mobile users in Nigeria share a connection.
interface Pool { name: string; total: number; each: number }
const NIGERIA: Pool = { name: "forecasts", total: 4000, each: 300 };
const ELSEWHERE: Pool = { name: "far-forecasts", total: 500, each: 30 };
const SEARCHES: Pool = { name: "searches", total: 3000, each: 300 };

/** Thrown when the day's allowance for new lookups is used up. */
export class AllowanceError extends Error {}

/**
 * Lets a lookup through if it was already made this period, or if the visitor's share and the day's pool have room.
 * Only lookups that were let through are recorded, so made-up ones can neither get past the limit nor fill the table.
 */
async function allow(request: Request, key: string, pool: Pool): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const known = check(await db().from("usage_counters").select("key").eq("key", key).eq("period", today).limit(1));
  if (known?.length) return true;
  if (!(await takeQuota(`${pool.name}:${visitorKey(request)}`, pool.each))) return false; // first, so a refused visitor costs others nothing
  if (!(await takeQuota(pool.name, pool.total))) return false;
  await takeQuota(key, 1);
  return true;
}

const snap = (degrees: number) => Math.round(degrees * 20) / 20; // about 5 km, so neighbours share one saved forecast
const cell = (lat: number, lon: number) => `${snap(lat).toFixed(2)},${snap(lon).toFixed(2)}`;
const CAPITALS = new Map(NIGERIAN_PLACES.map((p) => [cell(p.lat, p.lon), p]));

/** The heat report for a visitor. Every route that takes a place from a visitor must use this, not getHeatReport. */
export async function heatForVisitor(request: Request, lat: number, lon: number): Promise<HeatReport> {
  const key = cell(lat, lon);
  const capital = CAPITALS.get(key);
  if (capital) return getHeatReport(capital.lat, capital.lon); // always available
  const nearby = isNearNigeria(lat, lon);
  const allowed = await allow(request, `cell:${key}:${new Date().getUTCHours()}`, nearby ? NIGERIA : ELSEWHERE).catch((error: unknown) => {
    // Without the database nothing can be counted. Heat advice for Nigeria matters more than the limit.
    console.error("Allowance not checked:", error instanceof Error ? error.message : error);
    if (!nearby) throw error;
    return true;
  });
  if (!allowed) throw new AllowanceError();
  return getHeatReport(snap(lat), snap(lon));
}

/** Place search for a visitor. */
export async function searchForVisitor(request: Request, text: string, limit?: number, typing = false): Promise<Place[]> {
  const query = cleanSearch(text);
  if (query.length < 2) return [];
  const known = searchLocal(query, limit);
  if (known) return known; // costs nothing, so it is never limited
  const allowed = await allow(request, `find:${query}`, SEARCHES).catch(() => true);
  if (!allowed) throw new AllowanceError();
  return searchPlaces(query, limit, typing);
}
