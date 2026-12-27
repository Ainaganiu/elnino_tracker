// Builds the map files from two downloads. Run: node scripts/build-map-data.mjs <states.geojson> <cool.json> <services.json> <areas.json>
//   states: geoBoundaries NGA ADM1 simplified (GRID3, CC BY 4.0)
// The rest are Overpass "out center tags" answers for Nigeria (OpenStreetMap, ODbL):
//   cool:     parks, libraries, malls and water points
//   services: named restaurants, fast food, cafes, hospitals, clinics, doctors, pharmacies and marketplaces
//   areas:    named places tagged city, town, suburb, neighbourhood or quarter
import { readFile, writeFile } from "node:fs/promises";

const [statesFile, coolFile, servicesFile, areasFile] = process.argv.slice(2);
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

const KINDS = {
  park: "park", library: "library", mall: "mall", drinking_water: "water", water_point: "water", restaurant: "food", fast_food: "food", cafe: "food",
  hospital: "health", clinic: "health", doctors: "health", pharmacy: "pharmacy", marketplace: "market",
};
const NAMES = { park: "Park", library: "Library", mall: "Shopping mall", water: "Water point" };
// Businesses and mapping notes that are tagged as public water points or malls.
const NOT_PUBLIC = /table water|factory|\(picture\)|chemical|raw water|old water tank|reservoir|dam storage|unknown|medical|doors|boutique|electronics|bussiness/i;
const CLOSED = new Set(["private", "no", "permit", "students", "customers"]);
const read = async (file) => JSON.parse(await readFile(file, "utf8")).elements;
const save = (name, rows) => writeFile(new URL(`../src/data/${name}`, import.meta.url), `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`);

const seen = new Set();
const places = [...await read(coolFile), ...await read(servicesFile)].filter(({ tags }) => {
  const kind = KINDS[tags.amenity];
  return !CLOSED.has(tags.access) || (tags.access === "customers" && kind === "food");
}).map(({ tags, lat, lon, center }) => {
  const kind = KINDS[tags.leisure ?? tags.shop ?? tags.amenity] ?? KINDS[tags.amenity];
  return {
    kind, name: (tags.name ?? NAMES[kind])?.trim().slice(0, 80), lat: +(lat ?? center.lat).toFixed(4), lon: +(lon ?? center.lon).toFixed(4),
    ...(tags.air_conditioning === "yes" && { ac: true }),
  };
}).filter((p) => p.kind && p.name && !(["water", "mall"].includes(p.kind) && NOT_PUBLIC.test(p.name))).filter((p) => {
  // The same place is often mapped twice, as a point and as a building.
  const key = `${p.kind}|${p.name.toLowerCase()}|${p.lat.toFixed(2)}|${p.lon.toFixed(2)}`;
  return Object.values(NAMES).includes(p.name) || (!seen.has(key) && seen.add(key));
});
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
console.info(`${Object.keys(paths).length} states, ${places.length} places, ${areas.length} areas`);
