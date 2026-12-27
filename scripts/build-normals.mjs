// Builds src/data/ng-places.json: 1991-2020 average daily high per month for Nigeria's state capitals and Abuja.
// NASA POWER supplies the 30 years. Its highs differ slightly from Open-Meteo's, which the app shows, so each month
// is shifted by the gap between the two sources over 2020. Run: node scripts/build-normals.mjs
import { writeFile } from "node:fs/promises";

const PLACES = `Umuahia,Abia,5.53,7.49|Yola,Adamawa,9.21,12.48|Uyo,Akwa Ibom,5.04,7.91|Awka,Anambra,6.21,7.07|Bauchi,Bauchi,10.31,9.84|Yenagoa,Bayelsa,4.93,6.26|Makurdi,Benue,7.73,8.54|Maiduguri,Borno,11.85,13.16|Calabar,Cross River,4.96,8.32|Asaba,Delta,6.20,6.73|Abakaliki,Ebonyi,6.32,8.11|Benin City,Edo,6.34,5.63|Ado-Ekiti,Ekiti,7.62,5.22|Enugu,Enugu,6.44,7.50|Abuja,Federal Capital Territory,9.06,7.49|Gombe,Gombe,10.29,11.17|Owerri,Imo,5.48,7.03|Dutse,Jigawa,11.76,9.34|Kaduna,Kaduna,10.53,7.44|Kano,Kano,12.00,8.52|Katsina,Katsina,12.99,7.60|Birnin Kebbi,Kebbi,12.45,4.20|Lokoja,Kogi,7.80,6.74|Ilorin,Kwara,8.50,4.55|Ikeja,Lagos,6.60,3.35|Lafia,Nasarawa,8.49,8.52|Minna,Niger,9.61,6.56|Abeokuta,Ogun,7.16,3.35|Akure,Ondo,7.25,5.20|Osogbo,Osun,7.77,4.56|Ibadan,Oyo,7.38,3.90|Jos,Plateau,9.92,8.89|Port Harcourt,Rivers,4.82,7.03|Sokoto,Sokoto,13.06,5.24|Jalingo,Taraba,8.89,11.36|Damaturu,Yobe,11.75,11.96|Gusau,Zamfara,12.17,6.66`
  .split("|").map((row) => { const [name, state, lat, lon] = row.split(","); return { name, state, lat: +lat, lon: +lon }; });

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch((error) => ({ ok: false, status: error.name }));
    if (res.ok) return res.json();
    if (attempt === 3) throw new Error(`${res.status} from ${new URL(url).host}`);
    await new Promise((r) => setTimeout(r, res.status === 429 ? 61_000 : 1500 * attempt));
  }
}

function monthlyMeans(entries) {
  const months = Array.from({ length: 12 }, () => []);
  for (const [month, value] of entries) if (value !== null && value > -900) months[month - 1].push(value);
  return months.map((values) => values.reduce((a, b) => a + b, 0) / values.length);
}

async function build(place) {
  const { lat, lon } = place;
  const [nasa, openMeteo] = await Promise.all([
    getJson(`https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MAX&community=AG&longitude=${lon}&latitude=${lat}&start=19910101&end=20201231&format=JSON`),
    getJson(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=2020-01-01&end_date=2020-12-31&daily=temperature_2m_max&timezone=auto`),
  ]);
  const days = Object.entries(nasa.properties.parameter.T2M_MAX);
  const normal = monthlyMeans(days.map(([d, v]) => [+d.slice(4, 6), v]));
  const nasa2020 = monthlyMeans(days.filter(([d]) => d.startsWith("2020")).map(([d, v]) => [+d.slice(4, 6), v]));
  const om2020 = monthlyMeans(openMeteo.daily.time.map((d, i) => [+d.slice(5, 7), openMeteo.daily.temperature_2m_max[i]]));
  const normals = normal.map((v, m) => Math.round((v + om2020[m] - nasa2020[m]) * 10) / 10);
  if (normals.some((v) => !Number.isFinite(v))) throw new Error(`Missing months for ${place.name}`);
  const shift = om2020.reduce((sum, v, m) => sum + v - nasa2020[m], 0) / 12;
  return { ...place, normals, shift };
}

const queue = [...PLACES.entries()];
const out = [];
// One place every 3.5 s: a year of history counts as about 26 calls, and Open-Meteo's free limit is 600 a minute.
for (const [index, place] of queue) {
  const started = Date.now();
  out[index] = await build(place);
  await new Promise((r) => setTimeout(r, Math.max(0, 3500 - (Date.now() - started))));
}
const shifts = out.map((p) => p.shift);
console.info(`${out.length} places; source shift ${Math.min(...shifts).toFixed(1)} to ${Math.max(...shifts).toFixed(1)} °C`);
const rows = out.map(({ name, state, lat, lon, normals }) => ({ name, state, lat, lon, normals }));
await writeFile(new URL("../src/data/ng-places.json", import.meta.url), `[\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n]\n`);
