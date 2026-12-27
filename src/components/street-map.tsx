"use client";

import { LngLatBounds, Map as MapLibre, Marker, NavigationControl, Popup, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import { KIND_LABELS, REPORT_LABELS } from "./labels";
import type { Nearby } from "./use-nearby";

// The build renames the worker file, so MapLibre cannot find it by its usual name.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

/** Not a real button: MapLibre handles the keyboard itself, and a button would open and close the popup at once. */
function pin(color: string, label: string): HTMLElement {
  const pin = document.createElement("div");
  pin.tabIndex = 0;
  pin.role = "button";
  pin.ariaLabel = label;
  pin.style.cssText = `width:26px;height:26px;border-radius:50%;cursor:pointer;border:3px solid #fff;background:${color};box-shadow:0 0 0 1.5px #000`;
  return pin;
}

/** Street map with cool places in blue and reports in red. The same places are listed as text beside it. */
export default function StreetMap({ lat, lon, nearby }: { lat: number; lon: number; nearby: Nearby }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    const map = new MapLibre({ container: box.current, style: "https://tiles.openfreemap.org/styles/positron", center: [lon, lat], zoom: 12, cooperativeGestures: true });
    map.addControl(new NavigationControl({ showCompass: false }));
    const bounds = new LngLatBounds([lon, lat], [lon, lat]);
    const add = (at: { lat: number; lon: number }, color: string, title: string, detail: string) => {
      const text = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = title;
      text.append(strong, document.createElement("br"), detail); // text nodes only: notes come from the public
      new Marker({ element: pin(color, `${title}. ${detail}`) }).setLngLat([at.lon, at.lat]).setPopup(new Popup({ offset: 18 }).setDOMContent(text)).addTo(map);
      bounds.extend([at.lon, at.lat]);
    };
    for (const p of nearby.coolPlaces.slice(0, 30)) add(p, "#1433d6", p.name, `${KIND_LABELS[p.kind]}, ${p.km} km away`);
    for (const r of nearby.reports ?? []) add(r, "#d0021b", REPORT_LABELS[r.category], r.note);
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 56, maxZoom: 14, animate: false });
    return () => map.remove();
  }, [lat, lon, nearby]);
  return <div ref={box} role="region" aria-label="Street map" className="h-[420px] w-full overflow-hidden rounded-[28px]" />;
}
