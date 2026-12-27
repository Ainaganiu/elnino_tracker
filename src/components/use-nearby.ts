import { useCallback, useEffect, useState } from "react";
import type { MapPlace } from "@/lib/place-groups";
import type { Report } from "@/lib/report-input";

export interface Nearby { area: string | null; places: MapPlace[]; reports: Report[] | null }

/** Places and reports around a point. `failed` is true when neither could be loaded. */
export function useNearby(lat: number, lon: number) {
  const [state, setState] = useState<{ key: string; nearby: Nearby | null } | null>(null);
  const [version, setVersion] = useState(0);
  const key = `${lat},${lon}`;
  useEffect(() => {
    const request = new AbortController();
    fetch(`/api/nearby?lat=${lat}&lon=${lon}`, { signal: request.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Nearby>) : Promise.reject(new Error(String(res.status)))))
      .then((nearby) => setState({ key: `${lat},${lon}`, nearby }))
      .catch(() => { if (!request.signal.aborted) setState({ key: `${lat},${lon}`, nearby: null }); });
    return () => request.abort();
  }, [lat, lon, version]);
  const current = state?.key === key ? state : null;
  return { nearby: current?.nearby ?? null, failed: current !== null && !current.nearby, reload: useCallback(() => setVersion((v) => v + 1), []) };
}
