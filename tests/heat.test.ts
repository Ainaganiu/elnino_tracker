import assert from "node:assert/strict";
import { test } from "node:test";
import { anomaly, coolestWindow, outdoorWindows, riskLevel } from "../src/lib/heat.ts";

test("risk levels change exactly at their lower bounds, as shown to the reader", () => {
  assert.deepEqual([31.4, 31.5, 38.4, 38.5, 45.4, 45.5].map((t) => riskLevel(t)),
    ["low", "moderate", "moderate", "high", "high", "extreme"]);
});
test("vulnerable groups are warned earlier", () => {
  assert.equal(riskLevel(37), "moderate");
  assert.equal(riskLevel(37, ["pregnant"]), "high");
});
test("neighbouring hours with the same advice are joined", () => {
  const hours = [30, 31, 35, 40, 41, 33].map((feelsLike, i) => ({ time: `2026-12-27T0${i}:00`, feelsLike }));
  assert.deepEqual(outdoorWindows(hours).map((w) => [w.start.slice(11), w.end.slice(11), w.advice, w.peakFeelsLike]),
    [["00:00", "01:00", "safe", 31], ["02:00", "02:00", "caution", 35], ["03:00", "04:00", "avoid", 41], ["05:00", "05:00", "caution", 33]]);
});
test("coolest window picks the lowest peak and handles short input", () => {
  const hours = [36, 34, 30, 31, 38].map((feelsLike, i) => ({ time: String(i), feelsLike }));
  assert.deepEqual(coolestWindow(hours), { start: "2", end: "3", peakFeelsLike: 31 });
  assert.equal(coolestWindow(hours.slice(0, 1)), null);
});
test("anomaly uses the month of the date", () => {
  const normals = [29.5, 30.1, 29.9, 29.4, 28.9, 27.8, 27, 26.9, 27.4, 28, 29.1, 29.6];
  assert.equal(anomaly(33.8, "2026-12-27", normals), 4.2);
  assert.equal(anomaly(28.5, "2027-01-02", normals), -1);
});
