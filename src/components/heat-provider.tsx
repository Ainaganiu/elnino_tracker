"use client";

import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { HEALTH_GROUPS, type HealthGroup, localTime } from "@/lib/heat";
import type { HeatReport } from "@/lib/heat-report";
import { DEFAULT_PLACE, type Place } from "@/lib/default-place";
import { atClock, reviveReport } from "@/lib/saved-report";
import { stored } from "./stored";

const placeStore = stored<Place>("place", z.object({ name: z.string(), lat: z.number(), lon: z.number() }), DEFAULT_PLACE);
const groupStore = stored<HealthGroup[]>("groups", z.array(z.enum(HEALTH_GROUPS)), []);

interface HeatContext {
  place: Place;
  setPlace: (place: Place) => void;
  groups: HealthGroup[];
  toggleGroup: (group: HealthGroup) => void;
  report: HeatReport | null;
  failed: boolean;
  savedAt: number | null; // set when the newest forecast did not load and an earlier one from today is shown
}
const Context = createContext<HeatContext | null>(null);

export function useHeat(): HeatContext {
  const value = useContext(Context);
  if (!value) throw new Error("useHeat needs HeatProvider");
  return value;
}

const REFRESH_AFTER = 15 * 60 * 1000;
const dayOf = (at: number) => localTime("Africa/Lagos", new Date(at)).date;
const keyOf = (place: Place) => `${place.lat},${place.lon}`;

const SAVED = "last-forecast";
function save(key: string, report: HeatReport) {
  try { localStorage.setItem(SAVED, JSON.stringify({ key, report })); } catch { /* storage is full or blocked */ }
}
function savedFor(key: string): HeatReport | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as { key: string; report: HeatReport } | null;
    return saved?.key === key ? reviveReport(saved.report, new Date()) : null;
  } catch { return null; }
}

const everyMinute = (changed: () => void) => { const timer = setInterval(changed, 60_000); return () => clearInterval(timer); };

export function HeatProvider({ initial, children }: { initial: HeatReport | null; children: ReactNode }) {
  const place = placeStore.use();
  const groups = groupStore.use();
  const [loaded, setLoaded] = useState<{ key: string; report: HeatReport | null; old?: boolean }>({ key: keyOf(DEFAULT_PLACE), report: initial });
  const { lat, lon } = place;
  const key = keyOf(place);
  const [refresh, setRefresh] = useState(0);

  // An open tab asks again every 15 minutes, when a new day starts, and as soon as someone comes back to it.
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible" || (Date.now() - last < REFRESH_AFTER && dayOf(last) === dayOf(Date.now()))) return;
      last = Date.now();
      setRefresh((n) => n + 1);
    };
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, []);

  useEffect(() => {
    const request = new AbortController();
    fetch(`/api/heat?lat=${lat}&lon=${lon}`, { signal: request.signal })
      .then((res) => (res.ok ? (res.json() as Promise<HeatReport>) : Promise.reject(new Error(String(res.status)))))
      .then((report) => { save(`${lat},${lon}`, report); setLoaded({ key: `${lat},${lon}`, report }); })
      .catch(() => {
        // Fall back to the last forecast for this place, but only on the day it is for.
        if (request.signal.aborted) return;
        const wanted = `${lat},${lon}`;
        setLoaded((now) => ({ key: wanted, report: savedFor(wanted) ?? (now.key === wanted && now.report ? reviveReport(now.report, new Date()) : null), old: true }));
      });
    return () => request.abort();
  }, [lat, lon, refresh]);

  const current = loaded.key === key;
  // A page kept by the phone can hold an earlier day's forecast, so what is shown always follows the clock.
  const timezone = loaded.report?.timezone;
  const clock = useSyncExternalStore(everyMinute, () => { if (!timezone) return null; const { date, hour } = localTime(timezone, new Date()); return `${date} ${hour}`; }, () => null);
  const [date, hour] = clock?.split(" ") ?? [];
  const report = !current || !loaded.report ? null : clock ? atClock(loaded.report, date, Number(hour)) : loaded.report;
  const toggleGroup = (group: HealthGroup) =>
    groupStore.set(groups.includes(group) ? groups.filter((g) => g !== group) : [...groups, group]);
  return (
    <Context value={{ place, setPlace: placeStore.set, groups, toggleGroup, report, failed: current && !loaded.report, savedAt: loaded.old && report ? report.asOf : null }}>
      {children}
    </Context>
  );
}
