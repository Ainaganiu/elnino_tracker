"use client";

import { useEffect, useRef, useState } from "react";
import { MY_LOCATION, nearName, type Place } from "@/lib/default-place";
import { useHeat } from "./heat-provider";

const round = (n: number) => Math.round(n * 100) / 100; // about 1 km, so an exact position never leaves the browser

export function PlacePicker() {
  const { place, setPlace } = useHeat();
  const [text, setText] = useState("");
  const [found, setFound] = useState<Place[] | null>(null);
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const query = text.trim();
  const locating = useRef(0); // a position that arrives after another choice, or after closing, is ignored

  useEffect(() => {
    if (query.length < 2) return;
    const request = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: request.signal })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
        .then((places: Place[]) => { setFound(places); setMessage(places.length ? "" : "No place found with that name. Check the spelling or try a bigger town nearby."); })
        .catch(() => { if (!request.signal.aborted) setMessage("Place search is not available right now."); });
    }, 250);
    return () => { clearTimeout(timer); request.abort(); };
  }, [query]);

  function choose(next: Place) {
    locating.current++;
    setPlace(next);
    setText("");
    setFound(null);
    setMessage("");
    dialog.current?.close();
  }
  function locate() {
    if (!navigator.geolocation) return setMessage("This browser cannot share its location. Type your town.");
    const id = ++locating.current;
    setMessage("Finding you…");
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const at = { lat: round(coords.latitude), lon: round(coords.longitude) };
        const area = await fetch(`/api/areas?lat=${at.lat}&lon=${at.lon}`, { signal: AbortSignal.timeout(2500) }).then((res) => (res.ok ? res.json() : null)).then((json) => json?.area as string | null, () => null);
        if (id === locating.current) choose({ name: area ? nearName(area) : MY_LOCATION, ...at });
      },
      () => { if (id === locating.current) setMessage("Your location is not available. Type your town."); },
      { maximumAge: 600_000, timeout: 10_000 },
    );
  }

  return (
    <>
      <button type="button" className="tab" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        {place.name}<span className="ml-2 font-normal underline underline-offset-4">Change</span>
      </button>
      <dialog ref={dialog} onClose={() => { locating.current++; setMessage(""); }} aria-labelledby="place-title" className="m-auto w-[min(480px,calc(100%-32px))] rounded-[28px] bg-white p-8 backdrop:bg-black/60 open:animate-[enter_.35s]">
        <h2 id="place-title">Where are you?</h2>
        <label className="mt-6 block font-semibold">Town or local area
          <input autoFocus className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Kano" autoComplete="off" maxLength={80} />
        </label>
        <ul className="mt-3">
          {query.length >= 2 && found?.map((p) => (
            <li key={`${p.name}${p.lat}`}><button type="button" className="min-h-12 w-full text-left hover:underline" onClick={() => choose(p)}>{p.name}</button></li>
          ))}
        </ul>
        <p role="status" className="min-h-7">{message}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="button button-main" onClick={locate}>Use my location</button>
          <button type="button" className="button button-line" onClick={() => dialog.current?.close()}>Close</button>
        </div>
      </dialog>
    </>
  );
}
