import { anomaly, type HourReading, tonightLow } from "./heat.ts";
import { getNormals, NIGERIAN_PLACES } from "./climate.ts";
import { type Day, type Forecast, getForecast, localTime } from "./weather.ts";

export interface HeatReport {
  source: Forecast["source"];
  asOf: number; // when this was worked out, in milliseconds
  now: { hour: number; date: string; feelsLike: number };
  timezone: string;
  hours: HourReading[]; // today, from midnight
  tomorrow: HourReading[]; // empty when the forecast ends today
  tonight: number | null; // the lowest it will feel overnight
  days: Day[]; // today first
  anomaly: number | null; // today's high against the 1991-2020 average for the month
}

/**
 * Today and now, read from the clock and not from the forecast. A cached forecast can be hours old, or from
 * yesterday, but it still holds the right reading for the current hour.
 */
export function readingsAt(forecast: Forecast, at: Date): Omit<HeatReport, "anomaly"> {
  const { date, hour } = localTime(forecast.timezone, at);
  const hoursOf = (day: string | undefined) => (day ? forecast.hours.filter((h) => h.time.startsWith(day)).map(({ time, feelsLike }) => ({ time, feelsLike })) : []);
  const hours = hoursOf(date);
  const days = forecast.days.filter((d) => d.date >= date);
  if (days[0]?.date !== date || !hours[hour]) throw new Error(`The forecast has no readings for ${date}`);
  const tomorrow = hoursOf(days[1]?.date);
  return { source: forecast.source, asOf: at.getTime(), now: { hour, date, feelsLike: hours[hour].feelsLike }, timezone: forecast.timezone, hours, tomorrow, tonight: tonightLow(hours, tomorrow, hour), days };
}

export async function getHeatReport(lat: number, lon: number): Promise<HeatReport> {
  const [forecast, normals] = await Promise.all([
    getForecast(lat, lon),
    getNormals(lat, lon).catch((error: unknown) => {
      console.warn("No climate normals:", error instanceof Error ? error.message : error);
      return null;
    }),
  ]);
  const readings = readingsAt(forecast, new Date());
  const [today] = readings.days;
  return { ...readings, anomaly: normals && anomaly(today.high, today.date, normals) };
}

export interface StateHeat { state: string; city: string; lat: number; lon: number; high: number; anomaly: number }
export interface StateHeatDay { date: string; states: StateHeat[] }

/** Today's high in every state capital, in one request. Two days are asked for so that a cached answer still holds today. */
export async function getStateHeat(): Promise<StateHeatDay> {
  const query = new URLSearchParams({
    latitude: NIGERIAN_PLACES.map((p) => p.lat).join(), longitude: NIGERIAN_PLACES.map((p) => p.lon).join(),
    daily: "temperature_2m_max", forecast_days: "2", timezone: "Africa/Lagos",
  });
  const load = async (revalidate: number) => {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { next: { revalidate }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}`);
    return (await res.json()) as { daily: { time: string[]; temperature_2m_max: number[] } }[];
  };
  const { date } = localTime("Africa/Lagos", new Date());
  let cities = await load(3600);
  if (!cities[0].daily.time.includes(date)) cities = await load(0); // the cache can hand back an entry of any age
  const states = NIGERIAN_PLACES.map(({ name, state, lat, lon, normals }, i) => {
    const high = cities[i].daily.temperature_2m_max[cities[i].daily.time.indexOf(date)];
    if (high === undefined) throw new Error(`No high for ${name} on ${date}`);
    return { state, city: name, lat, lon, high, anomaly: anomaly(high, date, normals) };
  }).sort((a, b) => a.state.localeCompare(b.state));
  return { date, states };
}
