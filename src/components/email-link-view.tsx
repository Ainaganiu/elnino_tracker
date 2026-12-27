"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

const subscribe = (changed: () => void) => { window.addEventListener("hashchange", changed); return () => window.removeEventListener("hashchange", changed); };

/** Where the links in our emails lead. A button does the work, because mail scanners open links by themselves. */
export function EmailLinkView() {
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => null);
  const [result, setResult] = useState<{ done: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, action, token] = /^#(confirm|stop)=([\w-]+)$/.exec(hash ?? "") ?? [];
  const stopping = action === "stop";

  async function go() {
    setBusy(true);
    try {
      const res = stopping
        ? await fetch(`/api/email/stop?t=${token}`, { method: "POST" })
        : await fetch("/api/email/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const json = await res.json();
      if (!res.ok) setResult({ done: false, text: json.error });
      else setResult({ done: true, text: stopping ? "Your address has been deleted." : `We will email you the evening before it will feel like ${json.threshold}° or more in ${json.place}.` });
    } catch {
      setResult({ done: false, text: "That did not work. Check your connection and try again." });
    }
    setBusy(false);
  }

  const title = result?.done ? (stopping ? "Email alerts are off" : "Email alerts are on") : stopping ? "Stop email alerts?" : "Turn on email alerts?";
  return (
    <section className="wrap enter flex min-h-[55vh] flex-col items-start gap-7 pt-10 pb-24">
      <h1>{hash !== null && !token ? "This link is not complete" : title}</h1>
      {hash !== null && !token && <p>Open it from the email again, or <Link className="underline" href="/alerts">ask for a new one</Link>.</p>}
      {token && !result?.done && <button type="button" disabled={busy} onClick={go} className="button button-main">{busy ? "One moment…" : stopping ? "Stop alerts" : "Turn on alerts"}</button>}
      <p role="status" className={result && !result.done ? "font-semibold text-danger" : ""}>{result?.text}</p>
    </section>
  );
}
