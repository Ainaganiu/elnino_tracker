"use client";

import { type FormEvent, useState } from "react";
import { REPORT_CATEGORIES, type ReportCategory } from "@/lib/report-input";
import { DEFAULT_PLACE, placeLabel } from "@/lib/default-place";
import { useHeat } from "./heat-provider";
import { ago, REPORT_LABELS } from "./labels";
import { PlacePicker } from "./place-picker";
import { useNearby } from "./use-nearby";

const IDLE = { state: "idle", text: "" } as const;

export function ReportsView() {
  const { place } = useHeat();
  const { nearby, failed, reload } = useNearby(place.lat, place.lon);
  const [category, setCategory] = useState<ReportCategory>("power_outage");
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const chosen = place.name !== DEFAULT_PLACE.name || confirmed;
  const [last, setLast] = useState<{ state: "idle" | "sending" | "done" | "error"; text: string; place: string }>({ ...IDLE, place: "" });
  // A result belongs to the place it was posted for, so choosing another place frees the button.
  const status = last.place === place.name ? last : IDLE;
  const setStatus = (next: Omit<typeof last, "place">) => setLast({ ...next, place: place.name });

  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const website = String(new FormData(event.currentTarget).get("website") ?? "");
    setStatus({ state: "sending", text: "" });
    try {
      const res = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, note, website, lat: place.lat, lon: place.lon }) });
      if (!res.ok) return setStatus({ state: "error", text: (await res.json()).error });
      setNote("");
      setStatus({ state: "done", text: "Your neighbours can see it now." });
      reload();
    } catch {
      setStatus({ state: "error", text: "Your report was not posted. Check your connection and try again." });
    }
  }

  return (
    <div className="wrap enter flex flex-wrap gap-x-24 gap-y-14 pt-10 pb-24">
      <form onSubmit={post} className="flex min-w-0 flex-[1_1_440px] flex-col items-start gap-6">
        <h1>Warn your neighbours</h1>
        <PlacePicker />
        <fieldset className="flex flex-wrap gap-2.5">
          <legend className="mb-3 font-semibold">What is happening?</legend>
          {REPORT_CATEGORIES.map((c) => {
            const danger = c === "extreme_heat";
            const on = c === category;
            return (
              <label key={c} className={`chip flex cursor-pointer items-center has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-blue ${on ? (danger ? "border-danger bg-danger text-white" : "border-blue bg-blue text-white") : danger ? "text-danger" : ""}`}>
                <input type="radio" name="category" className="sr-only" checked={on} onChange={() => { setCategory(c); setStatus({ state: "idle", text: "" }); }} />{REPORT_LABELS[c]}
              </label>
            );
          })}
        </fieldset>
        <label className="w-full font-semibold">Details (optional)
          <textarea className="field block resize-y py-2.5" rows={3} maxLength={200} value={note} onChange={(e) => { setNote(e.target.value); setStatus({ state: "idle", text: "" }); }} placeholder="No light since 9 am on our street" />
        </label>
        <label className="absolute -left-[9999px]" aria-hidden>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
        <p className="text-[15px]">Anyone can read this, so leave out names and phone numbers. It shows {placeLabel(place)}, not your address, and disappears after 24 hours.</p>
        {place.name === DEFAULT_PLACE.name && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="size-6 accent-blue" />This is happening in {place.name}
          </label>
        )}
        <button type="submit" disabled={!chosen || status.state === "sending" || status.state === "done"} className={`button ${status.state === "done" ? "button-done" : "button-main"}`}>
          {status.state === "sending" ? "Posting…" : status.state === "done" ? "Report posted" : "Post report"}
        </button>
        <p role="status" className={status.state === "error" ? "font-semibold text-danger" : ""}>{status.text}</p>
      </form>
      <section className="min-w-0 flex-[1_1_380px]" aria-live="polite">
        <h2 className="!text-[38px]">Last 24 hours</h2>
        <div className="mt-5">
          {!nearby && !failed && <p>Looking for reports near {placeLabel(place)}…</p>}
          {(failed || (nearby && !nearby.reports)) && <p>Reports are not available right now. <button type="button" className="underline" onClick={reload}>Try again</button></p>}
          {nearby?.reports?.length === 0 && <p className="max-w-[42ch]">No reports near {placeLabel(place)} yet. If the power or water is out, post it here so others can plan.</p>}
          <ul>
            {nearby?.reports?.map((r) => (
              <li key={r.id} className="enter border-t-[1.5px] border-black py-5">
                <strong className={`display text-[25px] font-semibold ${r.category === "extreme_heat" ? "text-danger" : ""}`}>{REPORT_LABELS[r.category]}</strong>
                {r.note && <p className="my-1.5 break-words">{r.note}</p>}
                <span className="block text-[15px]">{ago(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
