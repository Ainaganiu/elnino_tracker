import assert from "node:assert/strict";
import { test } from "node:test";
import { applyShift, distanceKm, monthlyNormals, nearestPlace, NIGERIAN_PLACES, parseOni } from "../src/lib/climate.ts";
import { readingsAt } from "../src/lib/heat-report.ts";
import { exactTown, searchPlaces } from "../src/lib/places.ts";
import { forecastAge, localTime, parseOpenMeteo, parseWeatherApi } from "../src/lib/weather.ts";

test("Open-Meteo answers are mapped, and malformed ones rejected", () => {
  const json = {
    timezone: "Africa/Lagos",
    current: { time: "2026-12-27T10:00", temperature_2m: 30.5, apparent_temperature: 36, relative_humidity_2m: 71 },
    hourly: { time: ["2026-12-27T00:00"], temperature_2m: [27], apparent_temperature: [31] },
    daily: { time: ["2026-12-27"], temperature_2m_max: [31.7], temperature_2m_min: [27.8], apparent_temperature_max: [36.7] },
  };
  const forecast = parseOpenMeteo(json);
  assert.equal(forecast.current.feelsLike, 36);
  assert.deepEqual(forecast.days, [{ date: "2026-12-27", high: 31.7, low: 27.8, feelsLikeHigh: 36.7 }]);
  assert.throws(() => parseOpenMeteo({ ...json, current: {} }));
});
test("WeatherAPI answers get the same shape and time format", () => {
  const forecast = parseWeatherApi({
    location: { tz_id: "Africa/Lagos", localtime: "2026-12-27 9:05" },
    current: { temp_c: 30, feelslike_c: 35, humidity: 70 },
    forecast: { forecastday: [{ date: "2026-12-27", day: { maxtemp_c: 32, mintemp_c: 27 },
      hour: [{ time: "2026-12-27 00:00", temp_c: 27, feelslike_c: 30 }, { time: "2026-12-27 13:00", temp_c: 32, feelslike_c: 38 }] }] },
  });
  assert.equal(forecast.current.time, "2026-12-27T09:05");
  assert.equal(forecast.hours[1].time, "2026-12-27T13:00");
  assert.equal(forecast.days[0].feelsLikeHigh, 38);
});
test("an old cached forecast still gives today and the current hour", () => {
  const dates = ["2026-12-26", "2026-12-27", "2026-12-28"];
  const forecast = {
    source: "Open-Meteo" as const, timezone: "Africa/Lagos",
    current: { time: "2026-12-26T20:00", temperature: 28, feelsLike: 30, humidity: 70 },
    hours: dates.flatMap((d, i) => Array.from({ length: 24 }, (_, h) => ({ time: `${d}T${String(h).padStart(2, "0")}:00`, temperature: 0, feelsLike: i * 100 + h }))),
    days: dates.map((date) => ({ date, high: 0, low: 0, feelsLikeHigh: 0 })),
  };
  const report = readingsAt(forecast, new Date("2026-12-26T23:30:00Z")); // 00:30 on the 27th in Lagos
  assert.deepEqual(report.now, { date: "2026-12-27", hour: 0, feelsLike: 100 });
  assert.equal(report.hours.length, 24);
  assert.equal(forecastAge(forecast, new Date("2026-12-26T23:30:00Z")), 4 * 3600 * 1000);
  assert.deepEqual(report.days.map((d) => d.date), dates.slice(1));
  assert.throws(() => readingsAt(forecast, new Date("2026-12-30T12:00:00Z")), /no readings/);
  assert.deepEqual(localTime("Asia/Tokyo", new Date("2026-12-26T23:30:00Z")), { date: "2026-12-27", hour: 8 });
});
test("asking for one town never returns another first", async (t) => {
  const result = (name: string, admin1: string, country_code = "NG", country = "Nigeria") => ({ name, admin1, country, country_code, latitude: 5, longitude: 7 });
  const answers: Record<string, object[]> = {
    aba: [result("Abadan", "Khuzestan", "IR", "Iran"), result("Aba", "Abia State")], oyo: [result("Oyo", "Oyo State")],
    kano: [result("Kano", "Kagera", "TZ", "Tanzania")], ikeja: [result("Ikeja", "Lagos")], surul: [{ ...result("Surul", "West Bengal", "IN", "India"), latitude: 23.7, longitude: 87.7 }], aberdeen: [result("Aberdeen", "South Dakota", "US", "United States"), result("Aberdeen", "Scotland", "GB", "United Kingdom")],
  };
  t.mock.method(globalThis, "fetch", async (url: string) => Response.json({ results: answers[new URL(url).searchParams.get("name")!] }));
  const first = async (text: string) => (await searchPlaces(text, 1))[0].name;
  assert.equal(await first("Aba"), "Aba, Abia");
  assert.equal(await first("Oyo"), "Oyo");
  assert.equal(await first("Kano"), "Kano");
  assert.equal(await first("Ikeja, Lagos"), "Ikeja, Lagos");
  assert.equal(await first("Aberdeen, United Kingdom"), "Aberdeen, United Kingdom");
  assert.equal((await searchPlaces("Surul", 5, true))[0].name, "Surulere, Lagos", "half-typed names prefer Nigeria");
  assert.equal(await first("Surul"), "Surul, India", "a single answer must not guess");
  assert.equal(exactTown(await searchPlaces("Surul", 10), "Surul"), undefined, "an alert never goes to a town that only starts the same");
  assert.equal(exactTown(await searchPlaces("ABA, Abia", 10), "ABA, Abia")?.name, "Aba, Abia");
  const alertIn = async (text: string) => exactTown(await searchPlaces(text, 10), text)?.name;
  assert.equal(await alertIn("Ikeja, Kano"), undefined, "a town in another state is not the one asked for");
  assert.deepEqual([await alertIn("Ikeja, Lagos State"), await alertIn("Ikeja, Nigeria"), await alertIn("Kano, Kano")], ["Ikeja, Lagos", "Ikeja, Lagos", "Kano"]);
  assert.ok((await searchPlaces("Aba")).some((p) => p.name === "Abakaliki, Ebonyi"), "still offered as a suggestion");
});
test("places far from a capital get the same source correction", () => {
  assert.deepEqual(applyShift([30, 31.5], [29, 30], [31, 29.5]), [32, 31]);
});
test("NOAA's last row gives the current status", () => {
  assert.deepEqual(parseOni("SEAS YR TOTAL ANOM\n ASO 2026  29.28   2.51\n SON 2026  29.44   2.73\n"),
    { season: "SON", year: 2026, index: 2.73, label: "Very strong El Niño" });
  assert.throws(() => parseOni("<html>error</html>"));
});
test("monthly normals skip missing days", () => {
  const daily = Object.fromEntries(Array.from({ length: 12 }, (_, m) => [`1991${String(m + 1).padStart(2, "0")}01`, 20 + m]));
  assert.deepEqual(monthlyNormals({ ...daily, "19910102": -999, "19910103": 22 }).slice(0, 2), [21, 21]);
});
test("place data covers all 36 states and the FCT with plausible highs", () => {
  assert.equal(new Set(NIGERIAN_PLACES.map((p) => p.state)).size, 37);
  for (const p of NIGERIAN_PLACES) {
    assert.equal(p.normals.length, 12, p.name);
    assert.ok(p.normals.every((t) => t > 20 && t < 45), `${p.name}: ${p.normals}`);
  }
  assert.equal(nearestPlace(6.45, 3.39).place.name, "Ikeja");
  assert.ok(Math.abs(distanceKm(6.6, 3.35, 12, 8.52) - 828) < 15);
});
