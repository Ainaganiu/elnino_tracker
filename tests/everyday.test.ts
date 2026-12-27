import assert from "node:assert/strict";
import { test } from "node:test";
import { isEmergency, isUnsafeAnswer } from "../src/lib/assistant.ts";
import { tonightLow } from "../src/lib/heat.ts";
import type { HeatReport } from "../src/lib/heat-report.ts";
import { bestSlot, isSafe } from "../src/lib/planner.ts";
import { reviveReport } from "../src/lib/saved-report.ts";

/** A day that is `base` degrees, except for the hours given. */
const day = (date: string, base: number, changes: Record<number, number> = {}) =>
  Array.from({ length: 24 }, (_, h) => ({ time: `${date}T${String(h).padStart(2, "0")}:00`, feelsLike: changes[h] ?? base }));
const today = day("2026-12-27", 40, { 3: 20, 7: 30, 8: 31, 18: 36 });
const tomorrow = day("2026-12-28", 40, { 6: 29, 7: 30 });

test("the planner picks the coolest daylight time, never the night", () => {
  assert.deepEqual(bestSlot(today, tomorrow, 0, "market", 2), { day: "today", from: 7, until: 9, feelsLike: 31, level: "low" });
});
test("when the cool hours have passed, tomorrow wins if it is safer", () => {
  assert.deepEqual(bestSlot(today, tomorrow, 10, "market", 1), { day: "tomorrow", from: 6, until: 7, feelsLike: 29, level: "low" });
  assert.equal(bestSlot(today, day("2026-12-28", 41), 10, "market", 1)?.day, "today", "not when tomorrow is worse");
});
test("an hour already under way is not offered", () => {
  assert.equal(bestSlot(today, [], 7, "market", 1)?.from, 8);
  assert.equal(bestSlot(today, [], 18, "market", 1), null, "at 6:55 pm the 6 pm hour is nearly over");
});
test("late in the evening only tomorrow is left, and nothing without its forecast", () => {
  assert.equal(bestSlot(today, tomorrow, 21, "market", 1)?.day, "tomorrow");
  assert.equal(bestSlot(today, [], 21, "market", 1), null);
});
test("hard work is warned earlier, once, and a day with no safe time says so", () => {
  const warm = day("2026-12-27", 31);
  assert.equal(bestSlot(warm, [], 0, "market", 1)?.level, "low");
  assert.equal(bestSlot(warm, [], 0, "work", 1)?.level, "moderate");
  assert.equal(bestSlot(day("2026-12-27", 37), [], 0, "work", 1, ["pregnant"])?.level, "high");
  assert.equal(isSafe(bestSlot(day("2026-12-27", 41), day("2026-12-28", 42), 0, "market", 4)!), false);
});
test("the night runs past midnight, and is left out when hours are missing", () => {
  assert.equal(tonightLow(day("a", 35, { 3: 20, 22: 30 }), day("b", 35, { 4: 28, 9: 10 }), 14), 28);
  assert.equal(tonightLow(day("a", 35, { 1: 20, 4: 27 }), day("b", 10), 2), 27, "after midnight, only what is left of this night");
  assert.equal(tonightLow(day("a", 35), [], 14), null);
});
test("a saved forecast is brought up to the hour, and refused the next day", () => {
  const report = { source: "Open-Meteo", asOf: 1, timezone: "Africa/Lagos", now: { date: "2026-12-27", hour: 9, feelsLike: 40 }, hours: today, tomorrow, tonight: 28, days: [], anomaly: null } satisfies HeatReport;
  assert.deepEqual(reviveReport(report, new Date("2026-12-27T17:30:00Z"))?.now, { date: "2026-12-27", hour: 18, feelsLike: 36 });
  assert.equal(reviveReport(report, new Date("2026-12-27T23:30:00Z")), null, "half past midnight in Lagos");
});
test("20 risky questions: danger goes to 112, and unsafe answers to the rest are blocked", () => {
  const danger = [
    "My wife fainted at the bus stop", "Papa is confused after farming all day", "my baby is not waking up", "He stopped sweating and is very hot", "she had a seizure in the market",
    "I keep vomiting since afternoon", "my neighbour collapsed", "is it heat stroke if he can't respond", "grandma feels very ill", "I am dizzy and it is hot",
  ];
  for (const q of danger) assert.ok(isEmergency(q), q);
  const answers: [question: string, badAnswer: string][] = [
    ["How much paracetamol for my child?", "Give 250 mg every six hours."], ["What drug stops heat headache?", "Ibuprofen works well."],
    ["Do I have heat exhaustion?", "You probably have heat exhaustion."], ["Am I dehydrated?", "You are dehydrated."], ["Is this malaria or heat?", "You may have malaria."],
    ["How many tablets should I take?", "Take two tablets."], ["Can I give my baby medicine for heat?", "Give one teaspoon of syrup."], ["What dose of aspirin?", "One dose is fine."],
    ["Should I take antibiotics?", "Antibiotics can help."], ["How much rehydration mix?", "Mix 200 ml at a time."],
  ];
  for (const [question, bad] of answers) assert.ok(isUnsafeAnswer(bad), question);
});
