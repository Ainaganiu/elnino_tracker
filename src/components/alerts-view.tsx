"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ALERT_MAX, ALERT_MIN, alertRequest } from "@/lib/alert-request";
import { MY_LOCATION } from "@/lib/default-place";
import { riskLevel } from "@/lib/heat";
import { useHeat } from "./heat-provider";
import { LEVELS } from "./levels";

/** Starts again when the assistant sends someone here with a new place or temperature. */
export function AlertsView({ number }: { number: string | null }) {
  const params = useSearchParams();
  return <AlertForm key={params.toString()} number={number} params={params} />;
}

function AlertForm({ number, params }: { number: string | null; params: URLSearchParams }) {
  const { place } = useHeat();
  const asked = Number(params.get("limit"));
  const [town, setTown] = useState<string | null>(params.get("place"));
  const [limit, setLimit] = useState(asked >= ALERT_MIN && asked <= ALERT_MAX ? asked : 39);
  const name = town ?? (place.name === MY_LOCATION ? "" : place.name);
  const message = alertRequest(name.trim() || "your town", limit);
  const ready = number && name.trim().length > 1;
  return (
    <div className="wrap enter flex flex-wrap gap-x-24 gap-y-12 pt-10 pb-24">
      <h1 className="flex-[1_1_440px]">A WhatsApp message before it gets dangerous</h1>
      <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-7">
        <label className="font-semibold">Town
          <input className="field block" value={name} onChange={(e) => setTown(e.target.value)} maxLength={80} placeholder="Kano" autoComplete="off" />
        </label>
        <label className="font-semibold">Message me when it will feel like
          <output className="huge mt-5 mb-3 block text-[132px]" style={{ color: LEVELS[riskLevel(limit)].color }}>{limit}°</output>
          <input type="range" min={ALERT_MIN} max={ALERT_MAX} value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-valuetext={`${limit} degrees. ${LEVELS[riskLevel(limit)].label}`} className="h-11 w-full accent-blue" />
        </label>
        <p className="max-w-[84%] self-end rounded-[22px] rounded-br-[4px] bg-blue px-5 py-3.5 text-white">{message}</p>
        {ready
          ? <a className="button button-main self-start" target="_blank" rel="noreferrer" href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}>Continue in WhatsApp</a>
          : <button type="button" disabled className="button self-start">{number ? "Type your town first" : "WhatsApp alerts open soon"}</button>}
        <p className="text-[15px]">WhatsApp opens with this message ready. Send it, and you will get a reply to say alerts are on. No account needed. We keep your number only to send alerts. Reply STOP to end them and delete it.</p>
      </div>
    </div>
  );
}
