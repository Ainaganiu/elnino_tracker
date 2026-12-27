import "server-only";
import { SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";
import { alertEmail, confirmEmail, type Email } from "../email";
import { seal, unseal } from "../sealed";

// Fixed here, never read from the request: a forged Host header must not put another site's address in our emails.
const SITE = process.env.APP_URL ?? "https://elnino-tracker.amplify.app";
// New accounts may send one email a second, so refused ones are tried again with growing gaps.
const client = new SESv2Client({ maxAttempts: 6, retryMode: "adaptive" });

function secret(): string {
  const value = process.env.APP_SECRET;
  if (!value) throw new Error("APP_SECRET is not set");
  return value;
}
export const readLink = (token: string) => unseal(token, secret());

async function send(to: string, { subject, text, html }: Email, stopApi?: string): Promise<void> {
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM is not set");
  const part = (Data: string) => ({ Data, Charset: "UTF-8" });
  await client.send(new SendEmailCommand({
    FromEmailAddress: `Heatwave <${from}>`,
    Destination: { ToAddresses: [to] },
    Content: {
      Simple: {
        Subject: part(subject), Body: { Text: part(text), Html: part(html) },
        // Gives people a stop button in the mail app itself.
        Headers: stopApi ? [{ Name: "List-Unsubscribe", Value: `<${stopApi}>` }, { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" }] : undefined,
      },
    },
  })).catch((error: unknown) => {
    // Amazon's message can name the address it refused, and errors are logged, so only the kind of error goes on.
    throw new Error(`Email not sent: ${error instanceof Error ? error.name : "unknown"}`);
  });
}

/** The link's data sits after "#", so it never reaches server logs. Opening it changes nothing until a button is pressed. */
export function sendConfirmation(email: string, place: { name: string; lat: number; lon: number }, threshold: number): Promise<void> {
  const token = seal({ kind: "confirm", email, place: place.name, lat: place.lat, lon: place.lon, threshold, until: Date.now() + 24 * 3600 * 1000 }, secret());
  return send(email, confirmEmail(place.name, threshold, `${SITE}/alerts/email#confirm=${token}`));
}

export function sendAlertEmail(email: string, place: string, feelsLike: number, advice: string): Promise<void> {
  const token = seal({ kind: "stop", email }, secret());
  return send(email, alertEmail(place, feelsLike, advice, SITE, `${SITE}/alerts/email#stop=${token}`), `${SITE}/api/email/stop?t=${token}`);
}
