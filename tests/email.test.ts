import assert from "node:assert/strict";
import { test } from "node:test";
import { alertEmail, confirmEmail, confirmLink, emailInput, stopLink } from "../src/lib/email.ts";
import { seal, unseal } from "../src/lib/sealed.ts";

test("a sealed link gives its data back, and hides the address", () => {
  const token = seal({ kind: "stop", email: "ada@example.com" }, "secret");
  assert.match(token, /^[\w-]+$/);
  assert.ok(!Buffer.from(token, "base64url").toString("latin1").includes("ada"));
  assert.deepEqual(unseal(token, "secret"), { kind: "stop", email: "ada@example.com" });
});
test("a changed, short or foreign link is refused", () => {
  const bytes = Buffer.from(seal({ kind: "stop", email: "ada@example.com" }, "secret"), "base64url");
  bytes[bytes.length - 1] ^= 1;
  for (const token of [bytes.toString("base64url"), "", "abc", seal({ a: 1 }, "other")]) assert.equal(unseal(token, "secret"), null);
});
test("a stop link cannot turn alerts on, or the other way round", () => {
  const stop = { kind: "stop", email: "ada@example.com" };
  const confirm = { kind: "confirm", email: "ada@example.com", place: "Kano", lat: 12, lon: 8.52, threshold: 39, until: 1 };
  assert.ok(stopLink.safeParse(stop).success && confirmLink.safeParse(confirm).success);
  assert.ok(!confirmLink.safeParse(stop).success && !stopLink.safeParse(confirm).success);
});
test("addresses are tidied, and bad input is refused", () => {
  assert.equal(emailInput.parse({ email: " Ada@Example.com ", place: "Kano", threshold: 39 }).email, "ada@example.com");
  for (const bad of [{ email: "ada" }, { email: "a@b.co\nBcc: c@d.co" }, { threshold: 10 }, { place: "x" }]) {
    assert.ok(!emailInput.safeParse({ email: "ada@example.com", place: "Kano", threshold: 39, ...bad }).success, JSON.stringify(bad));
  }
});
test("emails escape place names and carry the stop link", () => {
  const alert = alertEmail("<b>Kano</b>", 41, "Rest in shade.", "https://site.test", "https://site.test/stop#stop=x");
  assert.ok(!alert.html.includes("<b>Kano"));
  assert.ok(alert.html.includes("#stop=x") && alert.text.includes("#stop=x") && alert.text.includes("112"));
  assert.ok(confirmEmail("Kano", 39, "https://site.test/#confirm=y").text.includes("#confirm=y"));
});
