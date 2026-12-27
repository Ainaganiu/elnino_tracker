// Runs the real migrations on an in-process Postgres with stand-ins for the roles Amplify provides.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { before, test } from "node:test";

const db = new PGlite();
const root = new URL("../", import.meta.url);
type Role = "anon" | "authenticated" | "service_role";

async function as<T>(role: Role, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
const denied = /permission denied/;

before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;`);
  for (const file of (await readdir(new URL("migrations/", root))).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(await readFile(new URL(`migrations/${file}`, root), "utf8"));
  }
  await as("service_role", "insert into reports (category, note, lat, lon) values ('water_shortage', 'live', 6.4567, 3.3891)");
  await as("service_role", `insert into reports (category, note, lat, lon, created_at, expires_at)
    values ('power_outage', 'old', 6.4, 3.3, now() - interval '25 hours', now() - interval '1 hour')`);
  await as("service_role", "insert into alert_subscriptions (phone, place_name, lat, lon, threshold) values ('2348000000000', 'Kano', 12, 8.52, 39)");
});

test("every public table has row level security on", async () => {
  const { rows } = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
  assert.deepEqual(rows, []);
});
test("visitors see live reports, rounded, and never expired ones", async () => {
  assert.deepEqual(await as("anon", "select note, lat from reports"), [{ note: "live", lat: "6.457" }]);
});
test("visitors cannot write reports, or read phone numbers, counters or quotas", async () => {
  for (const role of ["anon", "authenticated"] as const) {
    await assert.rejects(as(role, "insert into reports (category, lat, lon) values ('extreme_heat', 1, 1)"), denied);
    await assert.rejects(as(role, "delete from reports"), denied);
    await assert.rejects(as(role, "select phone from alert_subscriptions"), denied);
    await assert.rejects(as(role, "select * from usage_counters"), denied);
    await assert.rejects(as(role, "select take_quota('x', current_date, 1)"), denied);
  }
});
test("bad phone numbers and unknown categories are refused", async () => {
  await assert.rejects(as("service_role", "insert into alert_subscriptions (phone, place_name, lat, lon, threshold) values ('+234 80', 'Kano', 1, 1, 39)"), /check constraint/);
  await assert.rejects(as("service_role", "insert into reports (category, lat, lon) values ('party', 1, 1)"), /check constraint/);
});
test("a quota allows exactly its limit", async () => {
  const take = async () => (await as<{ ok: boolean }>("service_role", "select take_quota('ai:x', '2026-12-27', 2) as ok"))[0].ok;
  assert.deepEqual([await take(), await take(), await take()], [true, true, false]);
});
test("the rollback removes every app table", async () => {
  await db.exec(await readFile(new URL("db/rollback/20261227100000_initial_schema.sql", root), "utf8"));
  const { rows } = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
  assert.deepEqual(rows, []);
});
