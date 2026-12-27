"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import shapes from "@/data/ng-state-shapes.json";
import { type Place, placeLabel } from "@/lib/default-place";
import { riskLevel } from "@/lib/heat";
import type { HeatReport, StateHeat, StateHeatDay } from "@/lib/heat-report";
import { GROUP_NAMES, groupOf, type MapPlace, type PlaceGroup } from "@/lib/place-groups";
import { useHeat } from "./heat-provider";
import { ago, directions, GROUP_LABELS, placeDetail, placeTip, REPORT_LABELS } from "./labels";
import { LEVELS } from "./levels";
import { PlacePicker } from "./place-picker";
import { type Nearby, useNearby } from "./use-nearby";

const StreetMap = dynamic(() => import("./street-map"), { ssr: false, loading: () => <div className="h-[min(620px,72dvh)] rounded-[28px] bg-[#eef1ff]" /> });

const BANDS = [
  { from: 3, color: "var(--danger)", label: "3° hotter or more" },
  { from: 1.5, color: "var(--blue)", label: "1.5° to 3° hotter" },
  { from: 0, color: "#8b9dff", label: "Up to 1.5° hotter" },
  { from: -Infinity, color: "#dde3ff", label: "Cooler than normal" },
];
const colorOf = (gap: number) => BANDS.find((b) => gap >= b.from)!.color;
const nameOf = (state: string) => (state.startsWith("Federal") ? "Abuja (FCT)" : state);

/** The capital's week, and the state's towns and local areas. */
function StateDetail({ state, onPlace }: { state: StateHeat; onPlace: (place: Place) => void }) {
  const { groups } = useHeat();
  const [week, setWeek] = useState<HeatReport["days"] | null>(null);
  const [areas, setAreas] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    const get = (url: string) => fetch(url, { signal: request.signal }).then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))));
    const fail = () => { if (!request.signal.aborted) setFailed(true); };
    get(`/api/heat?lat=${state.lat}&lon=${state.lon}`).then((report: HeatReport) => setWeek(report.days), fail);
    get(`/api/areas?state=${encodeURIComponent(state.state)}`).then((json: { areas: Place[] }) => setAreas(json.areas), fail);
    return () => request.abort();
  }, [state.state, state.lat, state.lon]);
  const name = nameOf(state.state);
  return (
    <section className="on-dark mt-16 bg-blue text-white" aria-label={name}>
      <div className="wrap flex flex-wrap gap-x-20 gap-y-12 py-16">
        <div className="min-w-0 flex-[1_1_440px]">
          <h2>The week in {state.city}</h2>
          {week && (
            <ul className="enter mt-7 grid grid-cols-4 sm:grid-cols-7 gap-x-3 gap-y-6">
              {week.map((day) => (
                <li key={day.date}>
                  <strong className="font-semibold">{new Date(`${day.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}</strong>
                  <div className="display my-1.5 text-[44px] leading-none tracking-[-0.03em]">{Math.round(day.feelsLikeHigh)}°</div>
                  <span className="block text-[14px] leading-snug">{LEVELS[riskLevel(day.feelsLikeHigh, groups)].label}</span>
                </li>
              ))}
            </ul>
          )}
          <p role="status" className="mt-6 text-[15px]">{week ? "Numbers show how hot it will feel at the hottest time." : failed ? "The week did not load. Check your connection and choose the state again." : "Checking the week…"}</p>
        </div>
        <div className="min-w-0 flex-[1_1_380px]">
          <h2>{state.state === "Lagos" ? "Areas in Lagos" : `Towns and areas in ${name}`}</h2>
          <div className="mt-7 flex max-h-[320px] flex-wrap gap-2.5 overflow-y-auto p-1">
            {(all ? areas?.toSorted((a, b) => a.name.localeCompare(b.name)) : areas?.slice(0, 14))?.map((a) => (
              <button key={a.name} type="button" className="chip border-white hover:bg-white hover:text-blue" onClick={() => onPlace({ ...a, name: a.name === state.state ? a.name : `${a.name}, ${state.state}` })}>{a.name}</button>
            ))}
          </div>
          {areas && areas.length > 14 && <button type="button" aria-expanded={all} className="mt-5 min-h-11 underline underline-offset-4" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${areas.length}`}</button>}
        </div>
      </div>
    </section>
  );
}

type Shown = PlaceGroup | "reports";
const NONE: never[] = [];

function NearYou() {
  const { place } = useHeat();
  const [moved, setMoved] = useState<{ lat: number; lon: number } | null>(null); // "Search this area"
  const at = moved ?? place;
  const { nearby, failed, reload } = useNearby(at.lat, at.lon);
  const where = moved ? (nearby?.area ?? "this part of the map") : placeLabel(place);
  // What the map and list show. It changes only once the next area has loaded, so they always belong together.
  const [last, setLast] = useState<{ nearby: Nearby; lat: number; lon: number; where: string } | null>(null);
  if (nearby && nearby !== last?.nearby) setLast({ nearby, lat: at.lat, lon: at.lon, where });
  const [shown, setShown] = useState<Shown[]>(["cool", "water", "medical", "reports"]);
  const [focus, setFocus] = useState<MapPlace | null>(null);
  const [all, setAll] = useState(false);
  const [recentre, setRecentre] = useState(0); // goes up to bring the map back to an area it already shows
  const places = useMemo(() => last?.nearby.places.filter((p) => shown.includes(groupOf(p.kind))) ?? NONE, [last, shown]);
  const reports = (shown.includes("reports") && last?.nearby.reports) || NONE;
  const toggle = (group: Shown) => { setFocus(null); setAll(false); setShown((now) => (now.includes(group) ? now.filter((g) => g !== group) : [...now, group])); };
  const filters: { id: Shown; label: string; icon?: string }[] = [...GROUP_NAMES.map((id) => ({ id, ...GROUP_LABELS[id] })), { id: "reports", label: "Reports" }];
  return (
    <section id="near" className="wrap scroll-mt-6 py-20">
      <h2>What is nearby</h2>
      <div className="mt-3"><PlacePicker /></div>
      <div role="group" aria-label="Show on the map" className="mt-6 mb-7 flex flex-wrap gap-2.5">
        {filters.map(({ id, label, icon }) => (
          <button key={id} type="button" aria-pressed={shown.includes(id)} onClick={() => toggle(id)} className={`chip flex items-center gap-2.5 ${shown.includes(id) ? "border-blue bg-blue text-white" : ""}`}>
            {icon
              ? <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor" fillRule="evenodd"><path d={icon} /></svg>
              : <i aria-hidden className={`size-3.5 rounded-full bg-danger ${shown.includes(id) ? "ring-2 ring-white" : ""}`} />}
            {label}
          </button>
        ))}
      </div>
      {failed && <p className="mb-5">{last ? `The new area did not load. These places are near ${last.where}.` : "Places did not load."} <button type="button" className="underline" onClick={reload}>Try again</button></p>}
      {!last && !failed && <p>Looking for places near {where}…</p>}
      {last && (
        <div className="flex flex-wrap gap-x-14 gap-y-9">
          <div className="min-w-0 flex-[999_1_480px]"><StreetMap lat={last.lat} lon={last.lon} places={places} reports={reports} focus={focus} recentre={recentre} onSearch={(next) => { setFocus(null); setAll(false); if (next.lat === at.lat && next.lon === at.lon) reload(); else setMoved(next); }} /></div>
          <div className="min-w-0 flex-[1_1_320px]">
            <h3 className="display text-[28px] font-semibold" aria-live="polite">{nearby || failed ? `Near ${last.where}` : "Looking…"}</h3>
            {moved && <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => { setFocus(null); setMoved(null); if (last.lat === place.lat && last.lon === place.lon) setRecentre((n) => n + 1); }}>Back to {placeLabel(place)}</button>}
            {shown.length === 0 && <p className="mt-3">Choose what to show above.</p>}
            {GROUP_NAMES.filter((g) => shown.includes(g) && !places.some((p) => groupOf(p.kind) === g)).map((g) => <p key={g} className="mt-3">{GROUP_LABELS[g].none}</p>)}
            <ul className="mt-2 max-h-[440px] overflow-y-auto p-1">
              {reports.slice(0, 3).map((r) => (
                <li key={r.id} className="border-b border-black py-3"><strong className="font-semibold text-danger">{REPORT_LABELS[r.category]}</strong><br />{r.note} <span className="text-[15px]">{ago(r.createdAt)}</span></li>
              ))}
              {places.slice(0, all ? undefined : 8).map((p) => (
                <li key={`${p.lat}${p.lon}${p.name}`} className="flex items-baseline justify-between gap-4 border-b border-black py-3">
                  <button type="button" className="min-w-0 text-left" onClick={() => setFocus({ ...p })}><strong className="font-semibold break-words hover:underline">{p.name}</strong><br />{placeDetail(p)}{placeTip(p) && <span className="block text-[15px]">{placeTip(p)}</span>}<span className="sr-only">. Show on the map</span></button>
                  <a className="underline" href={directions(p)} target="_blank" rel="noreferrer">Directions<span className="sr-only"> to {p.name}</span></a>
                </li>
              ))}
            </ul>
            {places.length > 8 && !all && <button type="button" className="mt-3 min-h-11 underline underline-offset-4" onClick={() => setAll(true)}>Show all {places.length}</button>}
            <p className="mt-4 text-[15px]">Places come from OpenStreetMap volunteers. Opening hours are not listed, and a place may have closed, so check before you travel.</p>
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
  const { place, setPlace } = useHeat();
  const placeKey = `${place.lat},${place.lon}`; // a new place starts the street map again
  const goTo = (next: Place) => { setPlace(next); document.getElementById("near")?.scrollIntoView(); };
  const [picked, setPicked] = useState("Lagos");
  const list = useRef<HTMLDivElement>(null);
  const chosen = states.find((s) => s.state === picked) ?? states[0];

  useEffect(() => {
    // Keeps the chosen state in view in the list, without moving the page.
    const button = list.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (button && list.current) list.current.scrollTop = button.offsetTop - list.current.clientHeight / 2;
  }, [picked]);

  if (!chosen) {
    return <><section className="wrap pt-10"><h1>The map did not load</h1><p className="mt-6">State readings are not available right now. Places near you are below.</p></section><NearYou key={placeKey} /></>;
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
          <button type="button" className="button button-main mt-5" onClick={() => goTo({ name: `${chosen.city}, ${nameOf(chosen.state)}`, lat: chosen.lat, lon: chosen.lon })}>See places in {chosen.city}</button>
          <div ref={list} className="relative mt-7 grid max-h-[340px] grid-cols-2 gap-x-4 gap-y-0.5 overflow-y-auto p-1.5">
            {states.map((s) => (
              <button key={s.state} type="button" aria-pressed={s === chosen} onClick={() => setPicked(s.state)}
                className={`min-h-11 rounded-full px-3.5 text-left ${s === chosen ? "bg-blue text-white" : "hover:underline"}`}>{nameOf(s.state)}</button>
            ))}
          </div>
        </div>
      </section>
      <StateDetail key={chosen.state} state={chosen} onPlace={goTo} />
      <NearYou key={placeKey} />
    </div>
  );
}
