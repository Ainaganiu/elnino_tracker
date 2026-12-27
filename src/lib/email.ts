import { z } from "zod";
import { ALERT_MAX, ALERT_MIN } from "./alert-request.ts";

const address = z.string().trim().toLowerCase().max(254).pipe(z.email());
const threshold = z.number().int().min(ALERT_MIN).max(ALERT_MAX);

export const emailInput = z.object({ email: address, place: z.string().trim().min(2).max(80), threshold, website: z.string().max(200).default("") });

/** What the links in our emails carry, encrypted. A "stop" link never runs out. */
export const confirmLink = z.object({
  kind: z.literal("confirm"), email: address, place: z.string().min(1).max(120), lat: z.number(), lon: z.number(), threshold, until: z.number(),
});
export const stopLink = z.object({ kind: z.literal("stop"), email: address });

export interface Email { subject: string; text: string; html: string }

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function layout(subject: string, lines: string[], button: { label: string; url: string }, foot: string, stopUrl?: string): Email {
  const p = (text: string, style = "font-size:17px") => `<p style="margin:0 0 16px;line-height:1.5;${style}">${escape(text)}</p>`;
  return {
    subject,
    text: [...lines, `${button.label}: ${button.url}`, foot, ...(stopUrl ? [`Stop these emails: ${stopUrl}`] : [])].join("\n\n"),
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:32px 20px;background:#fff;color:#000;font-family:Arial,sans-serif"><div style="max-width:520px;margin:auto">`
      + p(lines[0], "font-family:Georgia,serif;font-size:30px") + lines.slice(1).map((l) => p(l)).join("")
      + `<p style="margin:28px 0"><a href="${escape(button.url)}" style="background:#1433d6;color:#fff;padding:14px 26px;border-radius:99px;text-decoration:none;font-size:17px">${escape(button.label)}</a></p>`
      + p(foot, "font-size:14px") + (stopUrl ? `<p style="font-size:14px"><a href="${escape(stopUrl)}" style="color:#000">Stop these emails</a></p>` : "")
      + `</div></body></html>`,
  };
}

export const confirmEmail = (place: string, limit: number, url: string): Email =>
  layout("Confirm your heat alerts", [
    `Turn on heat alerts for ${place}?`,
    `We will email you the evening before it will feel like ${limit}° or more.`,
  ], { label: "Turn on alerts", url }, "The link works for 24 hours. If you did not ask for this, ignore this email. Your address has not been saved.");

export const alertEmail = (place: string, feelsLike: number, advice: string, site: string, stopUrl: string): Email =>
  layout(`Heat alert for ${place}: ${feelsLike}° tomorrow`, [
    `Tomorrow it will feel like ${feelsLike}° in ${place}.`,
    advice,
    "If someone faints, is confused or stops sweating, call 112.",
  ], { label: "See the safest hours", url: site }, "General advice, not medical care. You asked for these alerts on the Heatwave site.", stopUrl);
