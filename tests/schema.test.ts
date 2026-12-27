// Runs the real migrations on an in-process Postgres with stand-ins for the roles Amplify provides.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { before, test } from "node:test";

const db = new PGlite();
const root = new URL("../", import.meta.url);
type Role = "anon" | "authenticated" | "service_role";

async function as<T>(role: Role, sql: string, params: unknown[] = [], uid = "") {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [uid]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
const denied = /permission denied/;

before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('test.uid', true), '') $$;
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
    await assert.rejects(as(role, "update reports set note = 'x'"), denied);
    await assert.rejects(as(role, "select phone from alert_subscriptions"), denied);
    await assert.rejects(as(role, "select email from email_subscriptions"), denied);
    await assert.rejects(as(role, "select * from usage_counters"), denied);
    await assert.rejects(as(role, "select take_quota('x', current_date, 1)"), denied);
  }
});
test("only a signed-in moderator can remove a report", async () => {
  await as("service_role", "insert into reports (category, note, lat, lon) values ('extreme_heat', 'false alarm', 9, 7)");
  const remove = "delete from reports where note = 'false alarm' returning note";
  await assert.rejects(as("anon", remove), denied);
  assert.deepEqual(await as("authenticated", remove), [], "no user id, no removal");
  assert.deepEqual(await as("authenticated", remove, [], "moderator-1"), [{ note: "false alarm" }]);
});
test("sign-up stays closed, because every account is a moderator", async () => {
  const { backend: { auth }, env } = JSON.parse(await readFile(new URL("amplify.jsonc", root), "utf8"));
  for (const [name, own] of Object.entries<{ backend?: object }>(env)) assert.equal(own.backend, undefined, `${name} must not replace the shared sign-in settings`);
  assert.equal(auth.emailAndPassword.disableSignUp, true);
  assert.deepEqual(Object.keys(auth).sort(), ["appName", "emailAndPassword"], "no other way to create an account");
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
  for (const file of (await readdir(new URL("db/rollback/", root))).sort().reverse()) await db.exec(await readFile(new URL(`db/rollback/${file}`, root), "utf8"));
  const { rows } = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
  assert.deepEqual(rows, []);
});
