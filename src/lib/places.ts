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

/** Keeps what town names are written with. Anything else, such as hidden characters, could make the limit check fail. */
export const cleanSearch = (text: string) =>
  text.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} ,.'’()/-]+/gu, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80);

const capitalName = ({ name, state }: { name: string; state: string }) => (name === state ? name : `${name}, ${state}`);

/**
 * Towns matching the text, best first: towns with exactly that name, Nigerian ones before others, then towns that
 * only start with it. "Aba" must never quietly become Abakaliki. "Ikeja, Lagos" searches for Ikeja and prefers Lagos.
 */
export async function searchPlaces(text: string, limit = 5): Promise<Place[]> {
  const [town, region = ""] = text.split(",").map((part) => part.trim().toLowerCase());
  if (town.length < 2) return [];
  const capitals = NIGERIAN_PLACES
    .filter((p) => p.name.toLowerCase().startsWith(town) || p.state.toLowerCase() === town)
    .map((p) => ({ name: capitalName(p), lat: p.lat, lon: p.lon, exact: p.name.toLowerCase() === town }));
  const url = `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: town, count: "10", language: "en" })}`;
  const res = await fetch(url, { next: { revalidate: 7 * 24 * 3600 }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`Place search answered ${res.status}`);
  const found = (geocodingSchema.parse(await res.json()).results ?? [])
    .map((r) => {
      const nigerian = r.country_code === "NG";
      const inRegion = region !== "" && [r.admin1, r.country].some((part) => part?.toLowerCase().startsWith(region));
      return {
        name: [...new Set([r.name, nigerian ? r.admin1?.replace(/ State$/, "") : r.country])].filter(Boolean).join(", "),
        lat: Math.round(r.latitude * 100) / 100, lon: Math.round(r.longitude * 100) / 100,
        exact: r.name.toLowerCase() === town, score: (inRegion ? 2 : 0) + (nigerian ? 1 : 0),
      };
    })
    .sort((a, b) => b.score - a.score);
  const wantsOtherRegion = region !== "" && !capitals.some((c) => c.exact && c.name.toLowerCase().endsWith(region));
  const exactCapitals = capitals.filter((p) => p.exact);
  const exactFound = found.filter((p) => p.exact);
  const ranked = [
    ...(wantsOtherRegion ? [...exactFound, ...exactCapitals] : [...exactCapitals, ...exactFound]),
    ...capitals.filter((p) => !p.exact), ...found.filter((p) => !p.exact),
  ];
  const seen = new Set<string>();
  return ranked.filter((p) => !seen.has(p.name) && seen.add(p.name)).slice(0, limit).map(({ name, lat, lon }) => ({ name, lat, lon }));
}
