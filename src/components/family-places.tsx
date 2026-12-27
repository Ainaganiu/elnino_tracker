"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { MY_LOCATION, type Place, placeLabel } from "@/lib/default-place";
import { riskLevel } from "@/lib/heat";
import type { HeatReport } from "@/lib/heat-report";
import { useHeat } from "./heat-provider";
import { LEVELS } from "./levels";
import { stored } from "./stored";

const MAX = 5;
const store = stored<Place[]>("family", z.array(z.object({ name: z.string(), lat: z.number(), lon: z.number() })).max(MAX), []);
const labelOf = ({ name }: Place) => (name === MY_LOCATION ? "My area" : name);
const same = (a: Place, b: Place) => a.lat === b.lat && a.lon === b.lon;

function Row({ place, onRemove }: { place: Place; onRemove: () => void }) {
  const { setPlace } = useHeat();
  const [report, setReport] = useState<HeatReport | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    fetch(`/api/heat?lat=${place.lat}&lon=${place.lon}`, { signal: request.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then(setReport, () => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [place.lat, place.lon]);
  const peak = report && Math.max(...report.hours.slice(report.now.hour).map((h) => h.feelsLike));
  const level = peak === null ? null : LEVELS[riskLevel(peak)];
  return (
    <li className="enter flex flex-wrap items-center gap-x-6 gap-y-2 border-t-[1.5px] border-black py-5">
      <button type="button" className="min-h-11 min-w-0 flex-[1_1_200px] text-left" onClick={() => { setPlace(place); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
        <strong className="display text-[26px] font-semibold hover:underline">{labelOf(place)}</strong><span className="sr-only">. Show this place</span>
      </button>
      <span className="flex-[1_1_220px]">
        {report && level ? <><i aria-hidden className="dot mr-2" style={{ background: level.color }} />{level.label}. Now {Math.round(report.now.feelsLike)}°, up to {Math.round(peak!)}° today.</> : failed ? "Not available right now." : "Checking…"}
      </span>
      <button type="button" className="min-h-11 underline underline-offset-4" onClick={onRemove}>Remove<span className="sr-only"> {labelOf(place)}</span></button>
    </li>
  );
}

/** Towns kept on this phone only, to check on people elsewhere at a glance. */
export function FamilyPlaces() {
  const { place } = useHeat();
  const places = store.use();
  const saved = places.some((p) => same(p, place));
  return (
    <section className="wrap pb-20" aria-labelledby="family">
      <h2 id="family">Family and friends</h2>
      <p className="mt-4 max-w-[60ch]">{places.length ? "Tap a place to see its full day." : "Save the towns where people you care about live, and see their heat side by side. They stay on this phone."}</p>
      <ul className="mt-6">{places.map((p) => <Row key={`${p.lat},${p.lon}`} place={p} onRemove={() => store.set(places.filter((x) => !same(x, p)))} />)}</ul>
      <button type="button" disabled={saved || places.length >= MAX} className="button button-line mt-4" onClick={() => store.set([...places, place])}>
        {saved ? `${labelOf(place)} is saved` : places.length >= MAX ? "Five places is the most" : `Save ${placeLabel(place)}`}
      </button>
      {!saved && places.length < MAX && <p className="mt-3 text-[15px]">To save another town, choose it at the top of this page first.</p>}
    </section>
  );
}
