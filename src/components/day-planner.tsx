"use client";

import { useState } from "react";
import { clock } from "@/lib/heat";
import type { HeatReport } from "@/lib/heat-report";
import { ACTIVITIES, type ActivityId, bestSlot, isSafe } from "@/lib/planner";
import { useHeat } from "./heat-provider";
import { LEVELS } from "./levels";

const ADVICE = {
  low: "Fine for this. Take water with you.",
  moderate: "Take it slow, drink water often and rest in shade.",
  high: "This is the coolest time, but it is still too hot. Put it off if you can. If you cannot, work in short spells and rest in shade between them.",
  extreme: "This is the coolest time, but it is dangerous. Put it off.",
};

export function DayPlanner({ report }: { report: HeatReport }) {
  const { groups } = useHeat();
  const [activity, setActivity] = useState<ActivityId>("market");
  const [length, setLength] = useState(1);
  const slot = bestSlot(report.hours, report.tomorrow ?? [], report.now.hour, activity, length, groups);
  const chip = (on: boolean) => `chip ${on ? "border-blue bg-blue text-white" : ""}`;
  return (
    <section className="wrap flex flex-wrap gap-x-20 gap-y-10 pt-20" aria-labelledby="planner">
      <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-7">
        <h2 id="planner">When should I go?</h2>
        <div role="group" aria-label="What are you doing?" className="flex flex-wrap gap-2.5">
          {ACTIVITIES.map(({ id, label }) => <button key={id} type="button" aria-pressed={activity === id} onClick={() => setActivity(id)} className={chip(activity === id)}>{label}</button>)}
        </div>
        <div role="group" aria-label="How long will it take?" className="flex flex-wrap gap-2.5">
          {[1, 2, 3, 4].map((n) => <button key={n} type="button" aria-pressed={length === n} onClick={() => setLength(n)} className={chip(length === n)}>{n === 1 ? "1 hour" : `${n} hours`}</button>)}
        </div>
      </div>
      <div aria-live="polite" className="min-w-0 flex-[1_1_420px]">
        {slot ? (
          <div key={`${slot.day}${slot.from}${slot.level}`} className="enter">
            <p className="display text-[clamp(34px,4.4vw,56px)] leading-[1.05] tracking-[-0.02em]" style={{ color: isSafe(slot) ? "var(--blue)" : LEVELS[slot.level].color }}>
              {isSafe(slot) ? (slot.day === "today" ? "Today" : "Tomorrow") : `No safe time. Coolest: ${slot.day}`} from {clock(slot.from)} to {clock(slot.until)}
            </p>
            <p className="mt-5 max-w-[46ch] text-[19px]">It will feel like up to {slot.feelsLike}°. {ADVICE[slot.level]}</p>
          </div>
        ) : <p className="text-[19px]">There is not enough daylight left today, and tomorrow&apos;s forecast is not here yet.</p>}
      </div>
    </section>
  );
}
