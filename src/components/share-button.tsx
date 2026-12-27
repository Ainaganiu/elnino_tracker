"use client";

import { useState } from "react";

interface Card { place: string; headline: string; feelsLike: number; color: string }
const SIZE = 1080, EDGE = 90;

function wrap(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && c.measureText(longer).width <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Draws today's advice on the phone, so it costs no server time. */
async function draw({ place, headline, feelsLike, color }: Card): Promise<File | null> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d");
  if (!c) return null;
  const styles = getComputedStyle(document.documentElement);
  const serif = `${styles.getPropertyValue("--font-playfair")}, Georgia, serif`;
  const sans = `${styles.getPropertyValue("--font-body")}, Arial, sans-serif`;
  const solid = color.startsWith("var(") ? styles.getPropertyValue(color.slice(4, -1)).trim() : color;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, SIZE, SIZE);
  c.fillStyle = "#000";
  c.font = `600 44px ${serif}`;
  c.fillText("Heatwave", EDGE, 130);
  c.font = `500 92px ${serif}`;
  wrap(c, headline, SIZE - 2 * EDGE).forEach((line, i) => c.fillText(line, EDGE, 270 + i * 98));
  c.fillStyle = solid;
  c.font = `400 380px ${serif}`;
  // Some digits in this typeface hang below the line, so the number is placed by its lowest edge.
  c.fillText(`${feelsLike}°`, EDGE - 14, 885 - c.measureText(`${feelsLike}`).actualBoundingBoxDescent);
  c.fillStyle = "#000";
  c.font = `500 40px ${sans}`;
  c.fillText(`How hot it will feel today${place ? ` in ${place}` : ""}`.slice(0, 52), EDGE, 955);
  c.font = `400 32px ${sans}`;
  c.fillText(`${location.host}. In an emergency call 112.`, EDGE, 1010);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  return blob && new File([blob], "heat-today.png", { type: "image/png" });
}

export function ShareButton(card: Card) {
  const [busy, setBusy] = useState(false);
  async function share() {
    setBusy(true);
    const text = `${card.headline}${card.place ? ` in ${card.place}` : ""}. It will feel like up to ${card.feelsLike}° today. Check your area: ${location.origin}`;
    try {
      const file = await draw(card).catch(() => null);
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
      else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    } catch { /* the person closed the share sheet */ }
    setBusy(false);
  }
  return <button type="button" disabled={busy} className="button button-line" onClick={share}>Share with others</button>;
}
