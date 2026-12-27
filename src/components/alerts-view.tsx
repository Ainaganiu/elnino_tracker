"use client";

import { useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { ALERT_MAX, ALERT_MIN, alertRequest } from "@/lib/alert-request";
import { townOf } from "@/lib/default-place";
import { riskLevel } from "@/lib/heat";
import { useHeat } from "./heat-provider";
import { LEVELS } from "./levels";

/** Starts again when the assistant sends someone here with a new place or temperature. */
export function AlertsView({ number, email }: { number: string | null; email: boolean }) {
  const params = useSearchParams();
  return <AlertForm key={params.toString()} number={number} email={email} params={params} />;
}

function AlertForm({ number, email, params }: { number: string | null; email: boolean; params: URLSearchParams }) {
  const { place } = useHeat();
  const asked = Number(params.get("limit"));
  const [town, setTown] = useState<string | null>(params.get("place"));
  const [limit, setLimit] = useState(asked >= ALERT_MIN && asked <= ALERT_MAX ? asked : 39);
  const [by, setBy] = useState<"whatsapp" | "email">(!number && email ? "email" : "whatsapp");
  const name = town ?? townOf(place);
  const message = alertRequest(name.trim() || "your town", limit);
  const ready = number && name.trim().length > 1;
  return (
    <div className="wrap enter flex flex-wrap gap-x-24 gap-y-12 pt-10 pb-24">
      <h1 className="flex-[1_1_440px]">A message before it gets dangerous</h1>
      <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-7">
        <label className="font-semibold">Town
          <input className="field block" value={name} onChange={(e) => setTown(e.target.value)} maxLength={80} placeholder="Kano" autoComplete="off" />
        </label>
        <label className="font-semibold">Message me when it will feel like
          <output className="huge mt-5 mb-3 block text-[132px]" style={{ color: LEVELS[riskLevel(limit)].color }}>{limit}°</output>
          <input type="range" min={ALERT_MIN} max={ALERT_MAX} value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-valuetext={`${limit} degrees. ${LEVELS[riskLevel(limit)].label}`} className="h-11 w-full accent-blue" />
        </label>
        <fieldset className="flex flex-wrap gap-2.5">
          <legend className="mb-3 font-semibold">How should we reach you?</legend>
          {([["whatsapp", "WhatsApp"], ["email", "Email"]] as const).map(([value, label]) => (
            <label key={value} className={`chip flex cursor-pointer items-center has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-blue ${by === value ? "border-blue bg-blue text-white" : ""}`}>
              <input type="radio" name="by" className="sr-only" checked={by === value} onChange={() => setBy(value)} />{label}
            </label>
          ))}
        </fieldset>
        {by === "email" ? <EmailForm open={email} place={name.trim()} limit={limit} /> : (
          <>
            <p className="max-w-[84%] self-end rounded-[22px] rounded-br-[4px] bg-blue px-5 py-3.5 text-white">{message}</p>
            {ready
              ? <a className="button button-main self-start" target="_blank" rel="noreferrer" href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}>Continue in WhatsApp</a>
              : <button type="button" disabled className="button self-start">{number ? "Type your town first" : "WhatsApp alerts open soon"}</button>}
            <p className="text-[15px]">WhatsApp opens with this message ready. Send it, and you will get a reply to say alerts are on. No account needed. We keep your number only to send alerts. Reply STOP to end them and delete it.</p>
          </>
        )}
      </div>
    </div>
  );
}

function EmailForm({ open, place, limit }: { open: boolean; place: string; limit: number }) {
  const [last, setLast] = useState<{ step: "idle" | "sending" | "sent" | "error"; text: string; about: string }>({ step: "idle", text: "", about: "" });
  // A result belongs to the town and temperature it was for, so changing either frees the button.
  const about = `${place}|${limit}`;
  const state = last.about === about ? last : { step: "idle", text: "" };
  const setState = (next: Omit<typeof last, "about">) => setLast({ ...next, about });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState({ step: "sending", text: "" });
    try {
      const res = await fetch("/api/email", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), website: form.get("website") ?? "", place, threshold: limit }),
      });
      const json = await res.json();
      setState(res.ok ? { step: "sent", text: `Now open the email we sent you and turn on alerts${json.place ? ` for ${json.place}` : ""}. It can take a few minutes, and may be in your spam folder.` } : { step: "error", text: json.error });
    } catch {
      setState({ step: "error", text: "The email was not sent. Check your connection and try again." });
    }
  }
  const ready = open && place.length > 1;
  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-7">
      <label className="w-full font-semibold">Email
        <input name="email" type="email" required maxLength={254} autoComplete="email" className="field block" onChange={() => setState({ step: "idle", text: "" })} />
      </label>
      <label className="absolute -left-[9999px]" aria-hidden>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <button type="submit" disabled={!ready || state.step === "sending" || state.step === "sent"} className={`button ${state.step === "sent" ? "button-done" : ready ? "button-main" : ""}`}>
        {!open ? "Email alerts open soon" : place.length < 2 ? "Type your town first" : state.step === "sending" ? "Sending…" : state.step === "sent" ? "Email sent" : "Send me a link to confirm"}
      </button>
      <p role="status" className={state.step === "error" ? "font-semibold text-danger" : ""}>{state.text}</p>
      <p className="text-[15px]">No account needed. We save your address only after you confirm, and use it only for alerts. Every email has a link that stops them and deletes your address.</p>
    </form>
  );
}
