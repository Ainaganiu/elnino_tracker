import places from "../data/ng-places.json" with { type: "json" };

export interface NigerianPlace { name: string; state: string; lat: number; lon: number; normals: number[] }
export const NIGERIAN_PLACES: readonly NigerianPlace[] = places;

export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * rad) / 2) ** 2
    + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLon - aLon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function nearestPlace(lat: number, lon: number): { place: NigerianPlace; km: number } {
  return NIGERIAN_PLACES
    .map((place) => ({ place, km: distanceKm(lat, lon, place.lat, place.lon) }))
    .reduce((best, next) => (next.km < best.km ? next : best));
}

const MISSING = -900;

/** Average daily high per calendar month from NASA POWER's { "19910101": 31.2, ... }. */
export function monthlyNormals(daily: Record<string, number>): number[] {
  const months = Array.from({ length: 12 }, () => ({ sum: 0, count: 0 }));
  for (const [day, value] of Object.entries(daily)) {
    if (value <= MISSING) continue;
    const month = months[Number(day.slice(4, 6)) - 1];
    month.sum += value;
    month.count += 1;
  }
  if (months.some((m) => m.count === 0)) throw new Error("NASA POWER is missing whole months");
  return months.map((m) => Math.round((m.sum / m.count) * 10) / 10);
}

const NEARBY_KM = 60;
const THIRTY_DAYS = 30 * 24 * 3600;

/**
 * 1991-2020 average highs: prebuilt near Nigeria's state capitals, otherwise worked out from NASA POWER.
 * NASA's highs run differently from Open-Meteo's, which the app shows. The prebuilt averages already allow for that,
 * so the nearest capital's allowance (its prebuilt average minus NASA's own) is applied here too.
 */
export async function getNormals(lat: number, lon: number): Promise<number[]> {
  const { place, km } = nearestPlace(lat, lon);
  if (km <= NEARBY_KM) return place.normals;
  const [here, capital] = await Promise.all([nasaNormals(lat, lon), nasaNormals(place.lat, place.lon)]);
  return applyShift(here, capital, place.normals);
}

export const applyShift = (nasaHere: number[], nasaCapital: number[], adjustedCapital: number[]) =>
  nasaHere.map((value, m) => Math.round((value + adjustedCapital[m] - nasaCapital[m]) * 10) / 10);

async function nasaNormals(lat: number, lon: number): Promise<number[]> {
  // NASA's grid is about 50 km, so one decimal loses nothing and lets neighbours share the cache.
  const url = `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MAX&community=AG&format=JSON&start=19910101&end=20201231&latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}`;
  const res = await fetch(url, { next: { revalidate: THIRTY_DAYS }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`NASA POWER answered ${res.status}`);
  const json = (await res.json()) as { properties: { parameter: { T2M_MAX: Record<string, number> } } };
  return monthlyNormals(json.properties.parameter.T2M_MAX);
}

export interface ElNinoStatus { season: string; year: number; index: number; label: string }

/** Reads the last row of NOAA's table, e.g. " SON 2026  29.44   2.73". */
export function parseOni(text: string): ElNinoStatus {
  const [season, year, , value] = text.trim().split("\n").at(-1)!.trim().split(/\s+/);
  const index = Number(value);
  if (!/^[A-Z]{3}$/.test(season) || !Number.isFinite(index)) throw new Error("Unexpected NOAA ONI format");
  return { season, year: Number(year), index, label: oniLabel(index) };
}

function oniLabel(index: number): string {
  if (index <= -0.5) return "La Niña";
  if (index < 0.5) return "Neutral";
  if (index < 1) return "Weak El Niño";
  if (index < 1.5) return "Moderate El Niño";
  return index < 2 ? "Strong El Niño" : "Very strong El Niño";
}

export async function getElNinoStatus(): Promise<ElNinoStatus> {
  const res = await fetch("https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt", {
    next: { revalidate: 24 * 3600 }, signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`NOAA answered ${res.status}`);
  return parseOni(await res.text());
}
