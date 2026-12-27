import { z } from "zod";
import areas from "../data/ng-areas.json" with { type: "json" };
import mapPlaces from "../data/ng-map-places.json" with { type: "json" };
import { distanceKm, NIGERIAN_PLACES } from "./climate.ts";
import type { Place } from "./default-place.ts";
import { GROUP_NAMES, groupOf, KIND_LABELS, type MapPlace } from "./place-groups.ts";
import { isNearNigeria } from "./visitor.ts";

export type { Place };

const NEAR_KM = 15;
const FAR_KM = 60;

/** The nearest places of each group, so that many restaurants never push out a water point. Where a group has nothing near, its three nearest within 60 km. */
export function placesNear(lat: number, lon: number, limit = 60): MapPlace[] {
  const all = (mapPlaces as (Omit<MapPlace, "km" | "name"> & { name?: string })[])
    .filter((p) => Math.abs(p.lat - lat) < 0.6)
    .map((p) => ({ ...p, name: p.name ?? KIND_LABELS[p.kind], km: Math.round(distanceKm(lat, lon, p.lat, p.lon) * 10) / 10 }))
    .filter((p) => p.km <= FAR_KM)
    .sort((a, b) => a.km - b.km);
  return GROUP_NAMES.flatMap((group) => {
    const mine = all.filter((p) => groupOf(p.kind) === group);
    const near = mine.filter((p) => p.km <= NEAR_KM);
    return near.length ? near.slice(0, limit) : mine.slice(0, 3);
  }).sort((a, b) => a.km - b.km);
}

interface Area extends Place { state: string }
const AREAS: readonly Area[] = areas;
const areaName = ({ name, state }: { name: string; state: string }) => (name === state ? name : `${name}, ${state}`);

/** A state's towns and local areas, cities first. The data file is already in that order. */
export const areasIn = (state: string): Place[] =>
  AREAS.filter((a) => a.state === state).map(({ name, lat, lon }) => ({ name, lat, lon }));

/** The closest known local area within 20 km, worked out here so that no other service sees the position. */
export function nearestArea(lat: number, lon: number): string | null {
  let best: { area: Area; km: number } | null = null;
  for (const area of AREAS) {
    const km = distanceKm(lat, lon, area.lat, area.lon);
    if (km <= 20 && (!best || km < best.km)) best = { area, km };
  }
  return best && areaName(best.area);
}

const geocodingSchema = z.object({
  results: z.array(z.object({
    name: z.string(), latitude: z.number(), longitude: z.number(), admin1: z.string().optional(), country: z.string().optional(), country_code: z.string().optional(),
  })).optional(),
});

/** Keeps what town names are written with. Anything else, such as hidden characters, could make the limit check fail. */
export const cleanSearch = (text: string) =>
  text.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} ,.'’()/-]+/gu, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80);

/** Splits "Ikeja, Lagos" into a town and the state or country it should be in. */
function parts(text: string): [town: string, region: string] {
  const [town, region = ""] = text.split(",").map((part) => part.trim().toLowerCase());
  return [town, region];
}

/** Matches among the state capitals and local areas that ship with the app. */
function localMatches(town: string) {
  return [
    ...NIGERIAN_PLACES.filter((p) => p.name.toLowerCase().startsWith(town) || p.state.toLowerCase() === town),
    ...AREAS.filter((a) => a.name.toLowerCase().startsWith(town)),
  ].map((p) => ({ name: areaName(p), lat: p.lat, lon: p.lon, exact: p.name.toLowerCase() === town, state: p.state.toLowerCase() }));
}

/** Places found without asking the weather service, or null when it has to be asked. */
export function searchLocal(text: string, limit = 5): Place[] | null {
  const [town, region] = parts(text);
  if (town.length < 2) return [];
  const exact = localMatches(town).filter((p) => p.exact && p.state.startsWith(region));
  if (exact.length === 0) return null;
  return unique([...exact, ...localMatches(town)], limit);
}

function unique(places: Place[], limit: number): Place[] {
  const seen = new Set<string>();
  return places.filter((p) => !seen.has(p.name) && seen.add(p.name)).slice(0, limit).map(({ name, lat, lon }) => ({ name, lat, lon }));
}

/**
 * Towns matching the text, best first: places with exactly that name, Nigerian ones before others, then places that
 * only start with it. "Aba" must never quietly become Abakaliki. "Ikeja, Lagos" searches for Ikeja and prefers Lagos.
 */
export async function searchPlaces(text: string, limit = 5, typing = false): Promise<Place[]> {
  const known = searchLocal(text, limit);
  if (known) return known;
  const [town, region] = parts(text);
  const capitals = localMatches(town);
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
  // Local places with exactly this name and region were returned above, so any left here are in another region.
  const starts = capitals.filter((p) => !p.exact);
  // Someone still typing "Surul" in the search box wants Surulere, not a village abroad.
  const first = typing && !region ? [...found.filter((p) => p.exact && p.score > 0), ...starts] : [];
  const ranked = [...first, ...found.filter((p) => p.exact), ...capitals.filter((p) => p.exact), ...starts, ...found.filter((p) => !p.exact)];
  return unique(ranked, limit);
}

const plain = (text: string) => text.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
/** One spelling for each state, so "Lagos State" is "Lagos" and "FCT" is "Abuja". */
const stateKey = (text: string) => plain(text).replace(/state$/, "").replace(/^(?:fct.*|.*fct|federalcapitalterritory)$/, "abuja");

/** The place in Nigeria with exactly the name asked for, and in the state asked for, for alerts. A near match could warn someone about the wrong town. */
export function exactTown(places: Place[], text: string): Place | undefined {
  const [town, state = ""] = text.split(",");
  const wanted = /^\s*(?:nigeria)?\s*$/i.test(state) ? null : stateKey(state);
  return places.find((p) => {
    const [name, inState = name] = p.name.split(","); // a capital with its state's name is written once: "Kano"
    return isNearNigeria(p.lat, p.lon) && plain(name) === plain(town) && (!wanted || stateKey(inState) === wanted);
  });
}
