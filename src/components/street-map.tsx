"use client";

import { type GeoJSONSource, LngLatBounds, Map as MapLibre, NavigationControl, Popup, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { GROUP_NAMES, groupOf, type MapPlace } from "@/lib/place-groups";
import type { Report } from "@/lib/report-input";
import { directions, GROUP_LABELS, placeDetail, placeTip, REPORT_LABELS } from "./labels";

// The build renames the worker file, so MapLibre cannot find it by its usual name.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

interface Point { lat: number; lon: number }
interface Props extends Point {
  places: MapPlace[];
  reports: Report[];
  focus: MapPlace | null; // chosen in the list
  recentre: number;
  onSearch: (at: Point) => void;
}

const MOVED = 0.02; // degrees, about 2 km
const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });
const point = ({ lat, lon }: Point, properties: Record<string, string>): GeoJSON.Feature => ({ type: "Feature", properties, geometry: { type: "Point", coordinates: [lon, lat] } });

/** Text nodes only: notes come from the public, and names from OpenStreetMap. */
function card(title: string, detail: string, tip?: string, link?: string): HTMLElement {
  const box = document.createElement("div");
  const strong = document.createElement("strong");
  strong.textContent = title;
  box.append(strong, document.createElement("br"), detail);
  if (tip) box.append(document.createElement("br"), tip);
  if (link) {
    const a = document.createElement("a");
    Object.assign(a, { href: link, target: "_blank", rel: "noreferrer", textContent: "Directions" });
    a.style.cssText = "display:block;margin-top:6px;text-decoration:underline";
    box.append(a);
  }
  return box;
}

/** A round pin with the group's icon, drawn at twice its size so that it stays sharp. */
function pinImage({ color, icon }: { color: string; icon: string }): ImageData {
  const size = 60;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  const line = color === "#ffffff" ? "#1433d6" : "#ffffff";
  c.beginPath();
  c.arc(size / 2, size / 2, size / 2 - 4, 0, 7);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = line;
  c.stroke();
  c.translate(15, 15);
  c.scale(1.25, 1.25);
  c.fillStyle = line;
  c.fill(new Path2D(icon), "evenodd");
  return c.getImageData(0, 0, size, size);
}

/** Street map. Nearby pins join into numbered circles; reports are red and never hidden in one. The same places are listed as text beside it. */
export default function StreetMap({ lat, lon, places, reports, focus, recentre, onSearch }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<MapLibre | null>(null);
  const [ready, setReady] = useState(false);
  const [moved, setMoved] = useState<Point | null>(null);

  // One map for as long as the page is open, so changing a filter does not load it again.
  useEffect(() => {
    if (!box.current) return;
    const map = new MapLibre({ container: box.current, style: "https://tiles.openfreemap.org/styles/bright", center: [3.35, 6.6], zoom: 12, cooperativeGestures: true });
    ref.current = map;
    map.addControl(new NavigationControl({ showCompass: false }));
    map.on("load", () => {
      map.addSource("places", { type: "geojson", data: collection([]), cluster: true, clusterRadius: 44, clusterMaxZoom: 14 });
      map.addSource("reports", { type: "geojson", data: collection([]) });
      map.addLayer({ id: "groups", type: "circle", source: "places", filter: ["has", "point_count"], paint: { "circle-color": "#000", "circle-radius": ["step", ["get", "point_count"], 16, 10, 21, 40, 27], "circle-stroke-width": 3, "circle-stroke-color": "#fff" } });
      map.addLayer({ id: "counts", type: "symbol", source: "places", filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 14, "text-allow-overlap": true }, paint: { "text-color": "#fff" } });
      for (const group of GROUP_NAMES) map.addImage(`pin-${group}`, pinImage(GROUP_LABELS[group]), { pixelRatio: 2 });
      map.addLayer({
        id: "pins", type: "symbol", source: "places", filter: ["!", ["has", "point_count"]],
        layout: {
          "icon-image": ["concat", "pin-", ["get", "group"]], "icon-allow-overlap": true, "text-optional": true,
          "text-field": ["step", ["zoom"], "", 14, ["get", "title"]], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-anchor": "top", "text-offset": [0, 1.4], "text-max-width": 9,
        },
        paint: { "text-color": "#000", "text-halo-color": "#fff", "text-halo-width": 1.5 },
      });
      map.addLayer({ id: "reports", type: "circle", source: "reports", paint: { "circle-color": "#d0021b", "circle-radius": 11, "circle-stroke-width": 3, "circle-stroke-color": "#fff" } });
      map.on("click", "groups", async (e) => {
        const feature = e.features?.[0];
        if (!feature) return;
        const zoom = await map.getSource<GeoJSONSource>("places")!.getClusterExpansionZoom(feature.properties.cluster_id);
        map.easeTo({ center: (feature.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
      });
      for (const layer of ["pins", "reports"]) {
        map.on("click", layer, (e) => {
          const feature = e.features?.[0];
          if (!feature) return;
          const { title, detail, tip, link } = feature.properties;
          new Popup({ offset: 14 }).setLngLat((feature.geometry as GeoJSON.Point).coordinates as [number, number]).setDOMContent(card(title, detail, tip, link)).addTo(map);
        });
      }
      for (const layer of ["groups", "pins", "reports"]) {
        map.on("mouseenter", layer, () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; });
      }
      setReady(true);
    });
    return () => { ref.current = null; map.remove(); };
  }, []);

  useEffect(() => {
    if (!ready) return;
    ref.current?.getSource<GeoJSONSource>("places")?.setData(collection(places.map((p) => {
      return point(p, { title: p.name, detail: placeDetail(p), tip: placeTip(p) ?? "", link: directions(p), group: groupOf(p.kind) });
    })));
  }, [ready, places]);
  useEffect(() => {
    if (ready) ref.current?.getSource<GeoJSONSource>("reports")?.setData(collection(reports.map((r) => point(r, { title: REPORT_LABELS[r.category], detail: r.note }))));
  }, [ready, reports]);

  // Shows the place and what is closest to it. Runs when the place changes, not when a filter does.
  const nearest = useRef(places);
  useEffect(() => { nearest.current = places; }, [places]);
  useEffect(() => {
    const map = ref.current;
    if (!ready || !map) return;
    const bounds = new LngLatBounds([lon, lat], [lon, lat]);
    for (const p of nearest.current.slice(0, 8)) bounds.extend([p.lon, p.lat]);
    map.fitBounds(bounds, { padding: 56, maxZoom: 14, animate: false });
    const check = () => {
      const { lat: y, lng: x } = map.getCenter();
      setMoved(Math.abs(y - lat) > MOVED || Math.abs(x - lon) > MOVED ? { lat: Math.round(y * 100) / 100, lon: Math.round(x * 100) / 100 } : null);
    };
    // Only movements by hand offer a new search.
    const byHand = (e: { originalEvent?: unknown }) => { if (e.originalEvent) check(); };
    map.on("moveend", byHand);
    return () => { map.off("moveend", byHand); setMoved(null); };
  }, [ready, lat, lon, recentre]);

  useEffect(() => {
    const map = ref.current;
    if (!ready || !map || !focus) return;
    map.easeTo({ center: [focus.lon, focus.lat], zoom: 16 });
    const popup = new Popup({ offset: 14, focusAfterOpen: false }).setLngLat([focus.lon, focus.lat]).setDOMContent(card(focus.name, placeDetail(focus), placeTip(focus), directions(focus))).addTo(map);
    return () => { popup.remove(); };
  }, [ready, focus]);

  return (
    <div className="relative">
      <div ref={box} role="region" aria-label="Street map" className="h-[min(620px,72dvh)] w-full overflow-hidden rounded-[28px] bg-[#eef1ff]" />
      {moved && <button type="button" onClick={() => { setMoved(null); onSearch(moved); }} className="button button-main enter absolute top-4 left-4 z-10">Search this area</button>}
    </div>
  );
}
