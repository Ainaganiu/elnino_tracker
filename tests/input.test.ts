import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import { ALERT_MAX, ALERT_MIN, alertRequest } from "../src/lib/alert-request.ts";
import { clock, dayHeadline } from "../src/lib/heat.ts";
import { GROUP_NAMES, groupOf } from "../src/lib/place-groups.ts";
import { areasIn, cleanSearch, nearestArea, placesNear, searchLocal } from "../src/lib/places.ts";
import { cleanNote, reportInput } from "../src/lib/report-input.ts";
import { hasValidSignature, inboundTexts, isSnsUrl, parseCommand, type SnsEnvelope } from "../src/lib/whatsapp.ts";
import { isNearNigeria, networkOf } from "../src/lib/visitor.ts";

const day = (at: Record<number, number>) => Array.from({ length: 24 }, (_, h) => ({ time: String(h), feelsLike: at[h] ?? 30 }));

test("the headline names the worst hours, and changes once they pass", () => {
  const hot = day({ 11: 35, 12: 40, 13: 39, 14: 35 });
  assert.equal(dayHeadline(hot, 8), "Extreme heat warning from noon to 2 pm");
  assert.equal(dayHeadline(hot, 13), "Extreme heat warning until 2 pm");
  assert.equal(dayHeadline(hot, 14), "Take it slow until 3 pm");
  assert.equal(dayHeadline(hot, 15), "The worst of today's heat has passed");
  assert.equal(dayHeadline(day({ 12: 46, 13: 46, 14: 44, 15: 44 }), 14), "Extreme heat warning until 4 pm");
  assert.equal(dayHeadline(day({}), 8), "Fine to be outside all day");
  assert.equal(dayHeadline(day({ 12: 47 }), 8), "Dangerous heat: stay indoors from noon to 1 pm");
  assert.equal(dayHeadline(Array(24).fill({ time: "", feelsLike: 34 }), 8), "Take it slow all day");
  assert.deepEqual([0, 12, 13, 24].map(clock), ["midnight", "noon", "1 pm", "midnight"]);
});
test("the message the site writes is understood when it comes back", () => {
  assert.deepEqual(parseCommand(alertRequest("Ikeja, Lagos", 39)), { kind: "subscribe", place: "Ikeja, Lagos", threshold: 39 });
  assert.deepEqual(parseCommand(" STOP "), { kind: "stop" });
  assert.deepEqual(parseCommand("hello"), { kind: "help" });
  assert.deepEqual([ALERT_MIN, ALERT_MAX].map((t) => parseCommand(alertRequest("Jos", t)).kind), ["subscribe", "subscribe"]);
  assert.deepEqual(parseCommand("Alert me in Kano when it feels like 99"), { kind: "help" });
});
test("inbound text is read from the nested WhatsApp event, and receipts are ignored", () => {
  const event = (value: object) => JSON.stringify({ whatsAppWebhookEntry: JSON.stringify({ id: "1", changes: [{ field: "messages", value }] }) });
  assert.deepEqual(inboundTexts(event({ messages: [{ from: "2348000000000", id: "x", type: "text", text: { body: "STOP" } }] })), [{ id: "x", from: "2348000000000", text: "STOP" }]);
  assert.deepEqual(inboundTexts(event({ statuses: [{ status: "delivered" }] })), []);
  assert.deepEqual(inboundTexts(event({ messages: [{ id: "y", from: "2348000000000", type: "image", image: {} }] })), []);
});
test("only genuine Amazon SNS addresses and signatures are accepted", () => {
  const topic = "arn:aws:sns:eu-west-2:123456789012:t";
  assert.ok(isSnsUrl("https://sns.eu-west-2.amazonaws.com/cert.pem", topic));
  for (const bad of ["https://sns.s3.amazonaws.com/cert.pem", "https://sns.us-east-1.amazonaws.com/cert.pem", "http://sns.eu-west-2.amazonaws.com/a", "https://sns.eu-west-2.amazonaws.com.evil.test/a", "https://evil.test/sns.eu-west-2.amazonaws.com", "https://sns.eu-west-2.amazonaws.com@evil.test/", undefined]) {
    assert.equal(isSnsUrl(bad, topic), false, String(bad));
  }
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const message: SnsEnvelope = { Type: "Notification", MessageId: "1", TopicArn: "arn", Message: "hi", Timestamp: "t", Signature: "", SignatureVersion: "2", SigningCertURL: "" };
  message.Signature = createSign("RSA-SHA256").update("Message\nhi\nMessageId\n1\nTimestamp\nt\nTopicArn\narn\nType\nNotification\n").sign(privateKey, "base64");
  const key = publicKey.export({ type: "spki", format: "pem" }).toString();
  assert.equal(hasValidSignature(message, key), true);
  assert.equal(hasValidSignature({ ...message, Message: "changed" }, key), false);
});
test("report notes lose links and phone numbers but keep ordinary numbers", () => {
  assert.equal(cleanNote("Call +234 801 234 5678 or  www.x.test/a"), "Call [number removed] or [link removed]");
  assert.equal(cleanNote("No light since 9 am, 40 degrees on 12 streets"), "No light since 9 am, 40 degrees on 12 streets");
  for (const note of ["0803 - 123 - 4567", "0803/123/4567", "(0803) 123-4567", "27/12/2026 08031234567", "0803.12.34.567", "0803-12-11-2026", "0803 12.34 567", "evil.com/x", "a.b@mail.com", "t.me/abc"]) assert.match(cleanNote(note), /^\[(number|link) removed\]$/, note);
  for (const note of ["No light since 27-12-2026", "Since 2026-12-27", "Out since 27/12/2026. No water", "3 days now.No water", "No light since 27/12/2026 9am", "No water 9.00-11.30", "Off 27/12/2026 - 28/12/2026"]) assert.equal(cleanNote(note), note);
  assert.equal(reportInput.safeParse({ category: "power_outage", lat: 6, lon: 3, website: "spam" }).success, false);
});
test("places come back nearest first, and no group pushes out another", () => {
  const near = placesNear(6.5, 3.36, 10);
  assert.deepEqual(near.map((p) => p.km), near.map((p) => p.km).toSorted((a, b) => a - b));
  assert.ok(near.every((p) => p.name), "places without a name get one");
  for (const group of GROUP_NAMES) {
    const count = near.filter((p) => groupOf(p.kind) === group).length;
    assert.ok(count > 0 && count <= 10, `${group}: ${count}`);
  }
});
test("where nothing is near, the three nearest further away are offered", () => {
  const far = placesNear(11.6, 13.4).filter((p) => p.km > 15);
  for (const group of GROUP_NAMES) assert.ok(far.filter((p) => groupOf(p.kind) === group).length <= 3);
  assert.ok(placesNear(11.6, 13.4).every((p) => p.km <= 60));
  assert.deepEqual(placesNear(51.5, -0.12), []);
});
test("local areas are found by name, state and position without asking anyone", () => {
  assert.equal(searchLocal("Surulere")?.[0].name, "Surulere, Lagos");
  assert.equal(searchLocal("yaba, lagos")?.[0].name, "Yaba, Lagos");
  assert.equal(searchLocal("aberdeen, united kingdom"), null, "the weather service has to be asked");
  assert.equal(nearestArea(6.5, 3.36), "Surulere, Lagos");
  assert.equal(nearestArea(51.5, -0.12), null);
  assert.ok(areasIn("Lagos").length > 100 && areasIn("Atlantis").length === 0);
});
test("visitors are counted by network, so one IPv6 customer is one visitor", () => {
  assert.equal(networkOf("2001:db8:1:2:aaaa::1"), networkOf("2001:0db8:0001:0002:bbbb:cccc:dddd:eeee"));
  assert.notEqual(networkOf("2001:db8:1:2::1"), networkOf("2001:db8:1:3::1"));
  assert.equal(networkOf("::1"), "0:0:0:0");
  assert.equal(networkOf("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(networkOf("203.0.113.9"), "203.0.113.9");
  assert.deepEqual([isNearNigeria(6.6, 3.35), isNearNigeria(13.06, 5.24), isNearNigeria(51.5, -0.12)], [true, true, false]);
});
test("searches keep town names and lose hidden characters", () => {
  assert.equal(cleanSearch("  Birnin   Kebbi, Kebbi "), "birnin kebbi, kebbi");
  assert.equal(cleanSearch("Ọ̀yọ́"), "Ọ̀yọ́".normalize("NFC").toLowerCase());
  assert.equal(cleanSearch("a\u0000b\u200b1\n"), "a b 1");
  assert.ok(cleanSearch("x".repeat(500)).length <= 80);
});
