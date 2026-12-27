"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import shapes from "@/data/ng-state-shapes.json";
import type { StateHeatDay } from "@/lib/heat-report";
import { type Place, placeLabel } from "@/lib/default-place";
import { useHeat } from "./heat-provider";
import { ago, KIND_LABELS, REPORT_LABELS } from "./labels";
import { PlacePicker } from "./place-picker";
import { useNearby } from "./use-nearby";

const StreetMap = dynamic(() => import("./street-map"), { ssr: false, loading: () => <div className="h-[420px] rounded-[28px] bg-[#eef1ff]" /> });

const BANDS = [
  { from: 3, color: "var(--danger)", label: "3° hotter or more" },
  { from: 1.5, color: "var(--blue)", label: "1.5° to 3° hotter" },
  { from: 0, color: "#8b9dff", label: "Up to 1.5° hotter" },
  { from: -Infinity, color: "#dde3ff", label: "Cooler than normal" },
];
const colorOf = (gap: number) => BANDS.find((b) => gap >= b.from)!.color;
const nameOf = (state: string) => (state.startsWith("Federal") ? "Abuja (FCT)" : state);
const directions = (p: Place) => `https://www.openstreetmap.org/directions?to=${p.lat}%2C${p.lon}`;

function NearYou() {
  const { place } = useHeat();
  const { nearby, failed, reload } = useNearby(place.lat, place.lon);
  return (
    <section id="near" className="wrap scroll-mt-6 py-20">
      <h2>Where to cool down</h2>
      <div className="mt-3 mb-7"><PlacePicker /></div>
      {failed && <p>Places did not load. <button type="button" className="underline" onClick={reload}>Try again</button></p>}
      {!nearby && !failed && <p>Looking for places near {placeLabel(place)}…</p>}
      {nearby && (
        <div className="flex flex-wrap gap-x-14 gap-y-9">
          <div className="min-w-0 flex-[999_1_480px]"><StreetMap lat={place.lat} lon={place.lon} nearby={nearby} /></div>
          <div className="min-w-0 flex-[1_1_300px]">
            {nearby.coolPlaces.length === 0 && <p>OpenStreetMap has no parks, libraries, malls or water points listed within 15 km. Look for deep shade or a building with moving air.</p>}
            <ul>
              {nearby.coolPlaces.slice(0, 6).map((p) => (
                <li key={`${p.lat}${p.lon}${p.name}`} className="flex items-baseline justify-between gap-4 border-b border-black py-3">
                  <span><strong className="font-semibold">{p.name}</strong><br />{KIND_LABELS[p.kind]}, {p.km} km</span>
                  <a className="underline" href={directions(p)} target="_blank" rel="noreferrer">Directions<span className="sr-only"> to {p.name}</span></a>
                </li>
              ))}
              {nearby.reports?.slice(0, 3).map((r) => (
                <li key={r.id} className="border-b border-black py-3"><strong className="font-semibold text-danger">{REPORT_LABELS[r.category]}</strong><br />{r.note} <span className="text-[15px]">{ago(r.createdAt)}</span></li>
              ))}
            </ul>
            <p className="mt-4 text-[15px]">Opening hours are not listed, so check before you travel.</p>
          </div>
        </div>
      )}
    </section>
  );
}

/** Starts from the prebuilt page, which can be from an earlier day, then loads today's readings. */
export function MapView({ initial }: { initial: StateHeatDay }) {
  const [{ date, states }, setDay] = useState(initial);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    fetch("/api/states", { signal: request.signal })
      .then((res) => (res.ok ? (res.json() as Promise<StateHeatDay>) : Promise.reject(new Error(String(res.status)))))
      .then(setDay)
      .catch(() => { if (!request.signal.aborted) setChecked(true); });
    return () => request.abort();
  }, []);
  // Only after a failed refresh can the readings be from another day, and then they say so.
  const isToday = !checked || date === new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Lagos" });
  const when = isToday ? "Today's high" : `The high on ${new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`;
  const { setPlace } = useHeat();
  const [picked, setPicked] = useState("Lagos");
  const list = useRef<HTMLDivElement>(null);
  const chosen = states.find((s) => s.state === picked) ?? states[0];

  useEffect(() => {
    // Keeps the chosen state in view in the list, without moving the page.
    const button = list.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (button && list.current) list.current.scrollTop = button.offsetTop - list.current.clientHeight / 2;
  }, [picked]);

  if (!chosen) {
    return <><section className="wrap pt-10"><h1>The map did not load</h1><p className="mt-6">State readings are not available right now. Places to cool down are below.</p></section><NearYou /></>;
  }
  // The chosen state is drawn last so that its outline sits on top of its neighbours.
  const drawn = [...states.filter((s) => s !== chosen), chosen];
  const gap = Math.abs(chosen.anomaly).toFixed(1);
  return (
    <div className="enter">
      <section className="wrap flex flex-wrap gap-x-16 gap-y-10 pt-10">
        <div className="min-w-0 flex-[999_1_520px]">
          <h1>{isToday ? "How far from normal is today?" : "How far from normal was it?"}</h1>
          <svg role="img" aria-label="Map of Nigeria. Darker blue and red states are further above their normal high. The list beside it has the same states." viewBox="0 0 720 575" className="mt-6 block w-full">
            {drawn.map((s) => (
              <path key={s.state} d={(shapes as Record<string, string>)[s.state]} fill={colorOf(s.anomaly)} onClick={() => setPicked(s.state)}
                stroke={s === chosen ? "#000" : "#fff"} strokeWidth={s === chosen ? 4 : 1.5} strokeLinejoin="round" className="cursor-pointer transition-[fill]" />
            ))}
          </svg>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
            {BANDS.toReversed().map(({ color, label }) => <li key={label} className="flex items-center gap-2"><i aria-hidden className="dot" style={{ background: color }} />{label}</li>)}
          </ul>
        </div>
        <div className="min-w-0 flex-[1_1_320px]">
          <div aria-live="polite">
            <h2 className="!text-[34px]">{nameOf(chosen.state)}</h2>
            <div className="huge my-4 text-[124px]" style={{ color: chosen.anomaly >= 3 ? "var(--danger)" : "var(--blue)" }}>{Math.round(chosen.high)}°</div>
            <p>{when} in {chosen.city}, {gap}° {chosen.anomaly >= 0 ? "above" : "below"} normal.</p>
          </div>
          <a href="#near" className="button button-main mt-5" onClick={() => setPlace({ name: `${chosen.city}, ${nameOf(chosen.state)}`, lat: chosen.lat, lon: chosen.lon })}>See places in {chosen.city}</a>
          <div ref={list} className="relative mt-7 grid max-h-[340px] grid-cols-2 gap-x-4 gap-y-0.5 overflow-y-auto p-1.5">
            {states.map((s) => (
              <button key={s.state} type="button" aria-pressed={s === chosen} onClick={() => setPicked(s.state)}
                className={`min-h-11 rounded-full px-3.5 text-left ${s === chosen ? "bg-blue text-white" : "hover:underline"}`}>{nameOf(s.state)}</button>
            ))}
          </div>
        </div>
      </section>
      <NearYou />
    </div>
  );
}
