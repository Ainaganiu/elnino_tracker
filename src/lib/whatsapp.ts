import { createVerify } from "node:crypto";
import { z } from "zod";
import { ALERT_MAX, ALERT_MIN } from "./alert-request.ts";

export type Command =
  | { kind: "subscribe"; place: string; threshold: number }
  | { kind: "stop" }
  | { kind: "help" };

export function parseCommand(text: string): Command {
  if (/^\s*(stop|unsubscribe|cancel|end)\b/i.test(text)) return { kind: "stop" };
  const match = /alert me in (.{2,80}?) when it (?:will feel|feels) like (\d{2})/i.exec(text);
  if (!match) return { kind: "help" };
  const threshold = Number(match[2]);
  return threshold >= ALERT_MIN && threshold <= ALERT_MAX ? { kind: "subscribe", place: match[1].trim(), threshold } : { kind: "help" };
}

export interface InboundText { id: string; from: string; text: string }

const eventSchema = z.object({ whatsAppWebhookEntry: z.string() });
const entrySchema = z.object({
  changes: z.array(z.object({
    value: z.object({
      messages: z.array(z.object({ id: z.string(), from: z.string(), type: z.string(), text: z.object({ body: z.string() }).optional() })).optional(),
    }),
  })),
});

/** Text messages in one AWS End User Messaging event. Delivery receipts and media give an empty list. */
export function inboundTexts(snsMessage: string): InboundText[] {
  const entry = entrySchema.parse(JSON.parse(eventSchema.parse(JSON.parse(snsMessage)).whatsAppWebhookEntry));
  return entry.changes
    .flatMap((c) => c.value.messages ?? [])
    .flatMap((m) => (m.text ? [{ id: m.id, from: m.from, text: m.text.body }] : []));
}

export const snsEnvelope = z.object({
  Type: z.enum(["Notification", "SubscriptionConfirmation", "UnsubscribeConfirmation"]),
  MessageId: z.string(), TopicArn: z.string(), Message: z.string(), Timestamp: z.string(),
  Signature: z.string(), SignatureVersion: z.enum(["1", "2"]), SigningCertURL: z.string(),
  Subject: z.string().optional(), Token: z.string().optional(), SubscribeURL: z.string().optional(),
});
export type SnsEnvelope = z.infer<typeof snsEnvelope>;

/** True only for Amazon SNS in the topic's own Region, so a forged message cannot point the server elsewhere. */
export function isSnsUrl(value: string | undefined, topicArn: string): value is string {
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.port && !url.username && url.hostname === `sns.${topicArn.split(":")[3]}.amazonaws.com`;
}

/** The exact text that Amazon SNS signs, by message type. */
function signedText(m: SnsEnvelope): string {
  const fields = m.Type === "Notification"
    ? (["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"] as const)
    : (["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"] as const);
  return fields.filter((f) => m[f] !== undefined).map((f) => `${f}\n${m[f]}\n`).join("");
}

export function hasValidSignature(message: SnsEnvelope, certificate: string): boolean {
  return createVerify(message.SignatureVersion === "2" ? "RSA-SHA256" : "RSA-SHA1")
    .update(signedText(message), "utf8")
    .verify(certificate, message.Signature, "base64");
}
