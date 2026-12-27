"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type AssistantAnswer, EMERGENCY_ANSWER, isEmergency } from "@/lib/assistant";
import { placeLabel } from "@/lib/default-place";
import { useHeat } from "./heat-provider";

const STARTERS = [
  { text: "When can I exercise today?" },
  { text: "Someone feels ill from the heat", urgent: true },
  { text: "Where can I cool down nearby?" },
];

export function Assistant() {
  const { place } = useHeat();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);
  const [busy, setBusy] = useState(false);

  const panel = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const latest = useRef(0); // only the newest question may show its answer

  useEffect(() => { if (open) panel.current?.focus(); }, [open]);
  function close() {
    setOpen(false);
    toggle.current?.focus();
  }

  async function ask(text: string) {
    // Emergency advice is built in, so it shows at once, even offline or while another question is loading.
    if (isEmergency(text)) {
      latest.current++;
      setBusy(false);
      setQuestion("");
      return setAnswer(EMERGENCY_ANSWER);
    }
    if (busy || text.trim().length < 2) return;
    const id = ++latest.current;
    setBusy(true);
    setAnswer(null);
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: text, place }) });
      const json = await res.json();
      if (id !== latest.current) return;
      setAnswer(res.ok ? json : { text: json.error });
      if (res.ok) setQuestion("");
    } catch {
      if (id !== latest.current) return;
      setAnswer({ text: "The question was not sent. Check your connection and try again. In an emergency call 112." });
    }
    setBusy(false);
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void ask(question); };

  return (
    <div onKeyDown={(e) => { if (e.key === "Escape" && open) close(); }}>
      {open && (
        <section ref={panel} tabIndex={-1} id="assistant" aria-label="Assistant" className="on-dark enter fixed right-5 bottom-24 z-20 flex max-h-[72dvh] w-[min(400px,calc(100%-40px))] flex-col gap-3.5 overflow-y-auto rounded-[28px] bg-black p-7 text-white">
          <h2 className="text-[32px]">Ask about the heat</h2>
          {STARTERS.map(({ text, urgent }) => (
            <button key={text} type="button" disabled={busy && !urgent} onClick={() => ask(text)} className={`chip text-left ${urgent ? "border-danger bg-danger" : "border-white hover:bg-white hover:text-black"}`}>{text}</button>
          ))}
          <div aria-live="polite">
            {busy && <p>Checking the heat in {placeLabel(place)}…</p>}
            {answer && <p className={`enter display rounded-2xl text-[21px] leading-snug ${answer.urgent ? "bg-danger p-5" : "py-2"}`}>{answer.text}</p>}
          </div>
          {answer?.urgent && <><a href="tel:112" className="button bg-white text-danger">Call 112</a><Link href="/first-aid" onClick={() => setOpen(false)} className="button border-white">See first aid steps</Link></>}
          {answer?.alert && (
            <div className="flex gap-2.5">
              <Link className="button flex-1 bg-white text-black" onClick={() => setOpen(false)}
                href={`/alerts?${new URLSearchParams({ place: answer.alert.place, limit: String(answer.alert.threshold) })}`}>Confirm</Link>
              <button type="button" className="button flex-1 border-white" onClick={() => setAnswer({ text: "Nothing was saved." })}>Cancel</button>
            </div>
          )}
          <form onSubmit={submit} className="flex items-end gap-3">
            <label className="flex-1 text-[15px] font-semibold">Your question
              <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} className="block min-h-11 w-full border-b-[1.5px] border-white bg-black text-[17px] font-normal" />
            </label>
            <button type="submit" disabled={busy} className="chip border-white hover:bg-white hover:text-black">Ask</button>
          </form>
          <p className="text-[14px]">General advice, not medical care. In an emergency call 112.</p>
        </section>
      )}
      <button ref={toggle} type="button" aria-expanded={open} aria-controls="assistant" onClick={() => setOpen(!open)}
        className="button fixed right-5 bottom-5 z-20 bg-black text-white shadow-[0_0_0_4px_#fff]">{open ? "Close" : "Ask about the heat"}</button>
    </div>
  );
}
