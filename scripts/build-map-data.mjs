// Builds the map files from two downloads. Run: node scripts/build-map-data.mjs <states.geojson> <osm.json>
//   states: geoBoundaries NGA ADM1 simplified (GRID3, CC BY 4.0)
//   osm:    Overpass "out center tags" for parks, libraries, malls and water points in Nigeria (OpenStreetMap, ODbL)
import { readFile, writeFile } from "node:fs/promises";

const [statesFile, osmFile] = process.argv.slice(2);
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

const paths = {};
for (const { geometry, properties } of JSON.parse(await readFile(statesFile, "utf8")).features) {
  const polygons = geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates];
  const ring = polygons.map((p) => p[0]).reduce((a, b) => (b.length > a.length ? b : a))
    .map(([lon, lat]) => [(lon - WEST) * SCALE, (NORTH - lat) * SCALE]);
  const middle = ring.length >> 1; // a closed ring has no ends, so simplify its two halves
  const outline = [...simplify(ring.slice(0, middle + 1)).slice(0, -1), ...simplify(ring.slice(middle)).slice(0, -1)];
  paths[properties.shapeName.replace("Abuja ", "")] = `M${outline.map(([x, y]) => `${x.toFixed(0)} ${y.toFixed(0)}`).join("L")}Z`;
}
await writeFile(new URL("../src/data/ng-state-shapes.json", import.meta.url), `${JSON.stringify(paths, null, 1)}\n`);

const KINDS = { park: "park", library: "library", mall: "mall", drinking_water: "water", water_point: "water" };
const NAMES = { park: "Park", library: "Library", mall: "Shopping mall", water: "Water point" };
// Businesses and mapping notes that are tagged as public water points or malls.
const NOT_PUBLIC = /table water|factory|\(picture\)|chemical|raw water|old water tank|reservoir|dam storage|unknown|medical|doors|boutique|electronics|bussiness/i;
const CLOSED = new Set(["private", "no", "permit", "students", "customers"]);
const places = JSON.parse(await readFile(osmFile, "utf8")).elements.filter(({ tags }) => !CLOSED.has(tags.access)).map(({ tags, lat, lon, center }) => {
  const kind = KINDS[tags.leisure ?? tags.shop ?? tags.amenity] ?? KINDS[tags.amenity];
  return { kind, name: tags.name ?? NAMES[kind], lat: +(lat ?? center.lat).toFixed(4), lon: +(lon ?? center.lon).toFixed(4) };
}).filter((p) => p.kind && !(["water", "mall"].includes(p.kind) && NOT_PUBLIC.test(p.name)));
await writeFile(new URL("../src/data/ng-cool-places.json", import.meta.url), `[\n${places.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`);
console.info(`${Object.keys(paths).length} states, ${places.length} places`);
