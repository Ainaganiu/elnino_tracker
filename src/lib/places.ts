import { z } from "zod";
import coolPlaces from "../data/ng-cool-places.json" with { type: "json" };
import { distanceKm, NIGERIAN_PLACES } from "./climate.ts";
import type { Place } from "./default-place.ts";

export type { Place };


export type CoolPlaceKind = "park" | "library" | "mall" | "water";
export interface CoolPlace extends Place { kind: CoolPlaceKind; km: number }

export function coolPlacesNear(lat: number, lon: number, radiusKm = 15, limit = 60): CoolPlace[] {
  return coolPlaces
    .map((p) => ({ ...p, kind: p.kind as CoolPlaceKind, km: Math.round(distanceKm(lat, lon, p.lat, p.lon) * 10) / 10 }))
    .filter((p) => p.km <= radiusKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

const geocodingSchema = z.object({
  results: z.array(z.object({
    name: z.string(), latitude: z.number(), longitude: z.number(), admin1: z.string().optional(), country: z.string().optional(), country_code: z.string().optional(),
  })).optional(),
});

/** Towns matching the text, Nigerian ones first. "Ikeja, Lagos" searches for Ikeja and prefers Lagos. */
export async function searchPlaces(text: string, limit = 5): Promise<Place[]> {
  const [town, region = ""] = text.split(",").map((part) => part.trim().toLowerCase());
  if (town.length < 2) return [];
  const known = NIGERIAN_PLACES
    .filter((p) => p.name.toLowerCase().startsWith(town) || p.state.toLowerCase() === town)
    .map(({ name, state, lat, lon }) => ({ name: name === state ? name : `${name}, ${state}`, lat, lon }));
  const url = `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: town, count: "10", language: "en" })}`;
  const res = await fetch(url, { next: { revalidate: 7 * 24 * 3600 }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`Place search answered ${res.status}`);
  const score = (r: { admin1?: string; country_code?: string }) =>
    (region && r.admin1?.toLowerCase().startsWith(region) ? 2 : 0) + (r.country_code === "NG" ? 1 : 0);
  const found = (geocodingSchema.parse(await res.json()).results ?? [])
    .sort((a, b) => score(b) - score(a))
    .map((r) => ({
      name: [...new Set([r.name, r.country_code === "NG" ? r.admin1?.replace(/ State$/, "") : r.country])].filter(Boolean).join(", "),
      lat: Math.round(r.latitude * 100) / 100, lon: Math.round(r.longitude * 100) / 100,
    }));
  const seen = new Set<string>();
  return [...known, ...found].filter((p) => !seen.has(p.name) && seen.add(p.name)).slice(0, limit);
}
