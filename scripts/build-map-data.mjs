// Builds the map files. Run: node scripts/build-map-data.mjs <states.geojson> <areas.json> <places.json>...
//   states: geoBoundaries NGA ADM1 simplified (GRID3, CC BY 4.0)
// The rest are Overpass "out center tags" answers for Nigeria (OpenStreetMap, ODbL):
//   areas:  named places tagged city, town, suburb, neighbourhood or quarter
//   places: any number of files holding the kinds listed in KINDS below
import { readFile, writeFile } from "node:fs/promises";

const [statesFile, areasFile, ...placeFiles] = process.argv.slice(2);
const SCALE = 58.5, WEST = 2.6, NORTH = 13.95, TOLERANCE = 1.2;

/** Douglas-Peucker line simplification. */
function simplify(points) {
  if (points.length < 3) return points;
  const [[ax, ay], [bx, by]] = [points[0], points.at(-1)];
  const length = Math.hypot(bx - ax, by - ay);
  let worst = 0, index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const distance = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
    if (distance > worst) [worst, index] = [distance, i];
  }
  if (worst <= TOLERANCE) return [points[0], points.at(-1)];
  return [...simplify(points.slice(0, index + 1)).slice(0, -1), ...simplify(points.slice(index))];
}

/** Whether a point is inside a ring of [lon, lat] corners. */
function inside([x, y], ring) {
  let within = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[i], ring[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within;
  }
  return within;
}

const paths = {};
const states = [];
for (const { geometry, properties } of JSON.parse(await readFile(statesFile, "utf8")).features) {
  const polygons = geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates];
  states.push({ name: properties.shapeName.replace("Abuja ", ""), polygons });
  const ring = polygons.map((p) => p[0]).reduce((a, b) => (b.length > a.length ? b : a))
    .map(([lon, lat]) => [(lon - WEST) * SCALE, (NORTH - lat) * SCALE]);
  const middle = ring.length >> 1; // a closed ring has no ends, so simplify its two halves
  const outline = [...simplify(ring.slice(0, middle + 1)).slice(0, -1), ...simplify(ring.slice(middle)).slice(0, -1)];
  paths[properties.shapeName.replace("Abuja ", "")] = `M${outline.map(([x, y]) => `${x.toFixed(0)} ${y.toFixed(0)}`).join("L")}Z`;
}
await writeFile(new URL("../src/data/ng-state-shapes.json", import.meta.url), `${JSON.stringify(paths, null, 1)}\n`);

/** Our kind of place, and the OpenStreetMap values that mean it. */
const KINDS = Object.fromEntries(Object.entries({
  park: "park garden nature_reserve", library: "library", mall: "mall department_store", supermarket: "supermarket",
  culture: "cinema theatre museum gallery arts_centre", community: "community_centre townhall social_facility", pool: "swimming_pool",
  water: "drinking_water water_point water_tap", well: "water_well",
  food: "restaurant fast_food cafe ice_cream food_court", shop: "convenience beverages water",
  health: "hospital clinic doctors health_post primary secondary tertiary centre yes", pharmacy: "pharmacy", emergency: "police fire_station",
  market: "marketplace",
  worship: "place_of_worship", fuel: "fuel", transport: "bus_station", toilets: "toilets", hotel: "hotel", shelter: "shelter",
}).flatMap(([kind, values]) => values.split(" ").map((value) => [value, kind])));
const TAGS = ["amenity", "healthcare", "shop", "leisure", "tourism", "man_made"];
const kindOf = (tags) => TAGS.map((t) => (t !== "healthcare" && tags[t] === "yes" ? undefined : KINDS[tags[t]?.toLowerCase()])).find(Boolean);

// Businesses and mapping notes that are tagged as public water points or malls.
const NOT_PUBLIC = /table water|factory|\(picture\)|chemical|raw water|old water tank|reservoir|dam storage|unknown|medical|doors|boutique|electronics|bussiness/i;
const CLOSED = new Set(["private", "no", "permit", "students", "residents", "military"]);
const FOR_CUSTOMERS = new Set(["food", "shop", "supermarket", "fuel", "hotel", "mall", "culture", "pool"]);
const read = async (file) => JSON.parse(await readFile(file, "utf8")).elements;
const save = (name, rows) => writeFile(new URL(`../src/data/${name}`, import.meta.url), `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`);

const seen = new Set();
const places = [];
for (const { type, id, tags, lat, lon, center } of (await Promise.all(placeFiles.map(read))).flat()) {
  const kind = kindOf(tags);
  const name = tags.name?.trim().slice(0, 80);
  const at = { lat: +(lat ?? center.lat).toFixed(4), lon: +(lon ?? center.lon).toFixed(4) };
  if (!kind || CLOSED.has(tags.access) || (tags.access === "customers" && !FOR_CUSTOMERS.has(kind))) continue;
  if (kind === "pool" && !name) continue; // nearly all are in private homes
  if (["water", "well"].includes(kind) && tags.drinking_water === "no") continue;
  if (["water", "well", "mall"].includes(kind) && NOT_PUBLIC.test(name ?? "")) continue;
  // The same place is often mapped twice, as a point and as a building.
  const near = name ? `${name.toLowerCase()}|${at.lat.toFixed(2)}|${at.lon.toFixed(2)}` : `${at.lat.toFixed(3)}|${at.lon.toFixed(3)}`;
  const keys = [`${type}${id}`, `${kind}|${near}`];
  if (keys.some((k) => seen.has(k))) continue;
  keys.forEach((k) => seen.add(k));
  places.push({ kind, ...(name && { name }), ...at, ...(tags.air_conditioning === "yes" && { ac: true }) });
}
await save("ng-map-places.json", places);

const RANK = { city: 0, town: 1, suburb: 2, quarter: 3, neighbourhood: 4 };
const known = new Set();
const areas = (await read(areasFile)).sort((a, b) => RANK[a.tags.place] - RANK[b.tags.place]).flatMap(({ tags, lat, lon }) => {
  const state = states.find((s) => s.polygons.some((rings) => inside([lon, lat], rings[0])))?.name;
  const name = tags.name.trim();
  const key = `${name.toLowerCase()}|${state}`;
  if (!state || name.length > 60 || known.has(key)) return [];
  known.add(key);
  return [{ name, state, lat: +lat.toFixed(2), lon: +lon.toFixed(2) }];
});
await save("ng-areas.json", areas);
const counts = Object.groupBy(places, (p) => p.kind);
console.info(Object.entries(counts).map(([kind, list]) => `${kind} ${list.length}`).join(", "));
console.info(`${Object.keys(paths).length} states, ${places.length} places, ${areas.length} areas`);
