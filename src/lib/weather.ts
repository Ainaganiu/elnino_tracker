import { z } from "zod";

export interface Hour { time: string; temperature: number; feelsLike: number }
export interface Day { date: string; high: number; low: number; feelsLikeHigh: number }
export interface Forecast {
  source: "Open-Meteo" | "WeatherAPI.com";
  timezone: string;
  current: { time: string; temperature: number; feelsLike: number; humidity: number };
  hours: Hour[];
  days: Day[];
}

const numbers = z.array(z.number());
const openMeteoSchema = z.object({
  timezone: z.string(),
  current: z.object({ time: z.string(), temperature_2m: z.number(), apparent_temperature: z.number(), relative_humidity_2m: z.number() }),
  hourly: z.object({ time: z.array(z.string()), temperature_2m: numbers, apparent_temperature: numbers }),
  daily: z.object({ time: z.array(z.string()), temperature_2m_max: numbers, temperature_2m_min: numbers, apparent_temperature_max: numbers }),
});

export function parseOpenMeteo(json: unknown): Forecast {
  const { timezone, current, hourly, daily } = openMeteoSchema.parse(json);
  return {
    source: "Open-Meteo",
    timezone,
    current: {
      time: current.time,
      temperature: current.temperature_2m,
      feelsLike: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
    },
    hours: hourly.time.map((time, i) => ({ time, temperature: hourly.temperature_2m[i], feelsLike: hourly.apparent_temperature[i] })),
    days: daily.time.map((date, i) => ({
      date, high: daily.temperature_2m_max[i], low: daily.temperature_2m_min[i], feelsLikeHigh: daily.apparent_temperature_max[i],
    })),
  };
}

const weatherApiSchema = z.object({
  location: z.object({ tz_id: z.string(), localtime: z.string() }),
  current: z.object({ temp_c: z.number(), feelslike_c: z.number(), humidity: z.number() }),
  forecast: z.object({
    forecastday: z.array(z.object({
      date: z.string(),
      day: z.object({ maxtemp_c: z.number(), mintemp_c: z.number() }),
      hour: z.array(z.object({ time: z.string(), temp_c: z.number(), feelslike_c: z.number() })).min(1),
    })).min(1),
  }),
});

/** WeatherAPI writes local times as "2026-12-27 9:05"; the app uses "2026-12-27T09:05" everywhere. */
function toIsoLocal(time: string): string {
  const [date, clock] = time.split(" ");
  return `${date}T${clock.padStart(5, "0")}`;
}

export function parseWeatherApi(json: unknown): Forecast {
  const { location, current, forecast } = weatherApiSchema.parse(json);
  return {
    source: "WeatherAPI.com",
    timezone: location.tz_id,
    current: { time: toIsoLocal(location.localtime), temperature: current.temp_c, feelsLike: current.feelslike_c, humidity: current.humidity },
    hours: forecast.forecastday.flatMap((d) => d.hour.map((h) => ({ time: toIsoLocal(h.time), temperature: h.temp_c, feelsLike: h.feelslike_c }))),
    days: forecast.forecastday.map(({ date, day, hour }) => ({
      date, high: day.maxtemp_c, low: day.mintemp_c, feelsLikeHigh: Math.max(...hour.map((h) => h.feelslike_c)),
    })),
  };
}

async function getJson(url: string, revalidate: number): Promise<unknown> {
  const res = await fetch(url, { next: { revalidate }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

const ONE_HOUR = 3600;

/** Seven days from Open-Meteo, or up to three from WeatherAPI.com when Open-Meteo fails and a key is set. A `maxAge` of 0 skips the cache. */
export async function getForecast(lat: number, lon: number, maxAge = ONE_HOUR): Promise<Forecast> {
  const query = new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lon.toFixed(2), timezone: "auto", forecast_days: "7",
    current: "temperature_2m,relative_humidity_2m,apparent_temperature",
    hourly: "temperature_2m,apparent_temperature",
    daily: "temperature_2m_max,temperature_2m_min,apparent_temperature_max",
  });
  try {
    return parseOpenMeteo(await getJson(`https://api.open-meteo.com/v1/forecast?${query}`, maxAge));
  } catch (error) {
    const key = process.env.WEATHERAPI_KEY;
    if (!key) throw error;
    console.warn("Open-Meteo failed, using WeatherAPI.com:", error instanceof Error ? error.message : error);
    const fallback = new URLSearchParams({ key, q: `${lat.toFixed(2)},${lon.toFixed(2)}`, days: "3" });
    return parseWeatherApi(await getJson(`https://api.weatherapi.com/v1/forecast.json?${fallback}`, maxAge));
  }
}
