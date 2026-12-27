import "server-only";
import type { Report } from "../report-input";
import { check, db } from "./db";

const NEARBY_DEGREES = 0.2; // about 20 km

export async function reportsNear(lat: number, lon: number): Promise<Report[]> {
  const rows = check(await db().from("reports").select("id, category, note, lat, lon, created_at")
    .gt("expires_at", new Date().toISOString())
    .gte("lat", lat - NEARBY_DEGREES).lte("lat", lat + NEARBY_DEGREES)
    .gte("lon", lon - NEARBY_DEGREES).lte("lon", lon + NEARBY_DEGREES)
    .order("created_at", { ascending: false }).limit(50));
  return (rows ?? []).map((r) => ({ id: r.id, category: r.category, note: r.note, lat: Number(r.lat), lon: Number(r.lon), createdAt: r.created_at }));
}
