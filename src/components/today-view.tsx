"use client";

import { useState } from "react";
import type { ElNinoStatus } from "@/lib/climate";
import { placeLabel } from "@/lib/default-place";
import { clock, dayHeadline, HEALTH_GROUPS, riskLevel } from "@/lib/heat";
import type { HeatReport } from "@/lib/heat-report";
import { HeatLines } from "./heat-lines";
import { useHeat } from "./heat-provider";
import { GROUPS, LEVELS } from "./levels";
import { PlacePicker } from "./place-picker";

const SEASONS: Record<string, string> = {
  DJF: "December to February", JFM: "January to March", FMA: "February to April", MAM: "March to May", AMJ: "April to June", MJJ: "May to July",
  JJA: "June to August", JAS: "July to September", ASO: "August to October", SON: "September to November", OND: "October to December", NDJ: "November to January",
};

function summary(report: HeatReport, place: string): string {
  const today = report.days[0];
  const start = `It will feel like up to ${Math.round(today.feelsLikeHigh)}° in ${place}.`;
  if (report.anomaly === null) return start;
  const month = new Date(`${today.date}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const gap = Math.abs(report.anomaly).toFixed(1);
  return `${start} The high of ${Math.round(today.high)}° is ${gap}° ${report.anomaly >= 0 ? "hotter" : "cooler"} than a normal ${month} day.`;
}

/** The picker stays mounted while the forecast changes under it, so keyboard focus is not lost. */
export function TodayView({ elNino }: { elNino: ElNinoStatus | null }) {
  return (
    <>
      <div className="wrap pt-6"><PlacePicker /></div>
      <TodayReport elNino={elNino} />
    </>
  );
}

function TodayReport({ elNino }: { elNino: ElNinoStatus | null }) {
  const { place, groups, toggleGroup, report, failed } = useHeat();
  const [picked, setPicked] = useState<number | null>(null);

  if (!report) {
    return (
      <section className="wrap min-h-[60vh]" aria-live="polite">
        <h1 className="mt-4">{failed ? "The forecast did not load" : `Checking the heat in ${placeLabel(place)}…`}</h1>
        {failed && <p className="mt-6">Check your connection and reload the page, or choose another place.</p>}
      </section>
    );
  }

  const hour = Math.min(picked ?? report.now.hour, report.hours.length - 1);
  const feelsLike = Math.round(report.hours[hour].feelsLike);
  const level = LEVELS[riskLevel(feelsLike, groups)];
  return (
    <div className="enter">
      <section className="wrap flex flex-wrap items-end justify-between gap-x-14 gap-y-8">
        <div className="min-w-0 flex-[1_1_520px]">
          <h1 className="mt-4 max-w-[13ch]" style={{ fontSize: "clamp(46px, 7.4vw, 104px)" }}>{dayHeadline(report.hours, report.now.hour, groups)}</h1>
          <p className="mt-7 max-w-[46ch] text-[19px]">{summary(report, placeLabel(place))}</p>
        </div>
        <div>
          <div className="huge text-[clamp(150px,19vw,264px)]" style={{ color: level.color === "var(--pale)" ? "var(--blue)" : level.color }}>{feelsLike}°</div>
          <p className="mt-7 text-[19px]"><strong className="font-semibold">{hour === report.now.hour ? "Now" : clock(hour).replace(/^./, (c) => c.toUpperCase())}.</strong> {level.advice}</p>
        </div>
      </section>
      <section className="wrap pt-14" aria-label="Heat through the day">
        <HeatLines hours={report.hours} groups={groups} hour={hour} onHour={setPicked} />
        <div className="mt-5 flex flex-wrap justify-between gap-x-10 gap-y-3 text-[15px]">
          <span>Drag across the day to see each hour.</span>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {Object.values(LEVELS).map(({ color, label }) => <li key={label} className="flex items-center gap-2"><i aria-hidden className="dot" style={{ background: color }} />{label}</li>)}
          </ul>
        </div>
      </section>
      <section className="on-dark mt-18 bg-blue text-white">
        <div className="wrap flex flex-wrap gap-x-20 gap-y-10 py-18">
          <div className="min-w-0 flex-[1_1_400px]">
            <h2>Who are you looking after?</h2>
            <div className="mt-7 flex flex-wrap gap-2.5">
              {HEALTH_GROUPS.map((group) => (
                <button key={group} type="button" aria-pressed={groups.includes(group)} onClick={() => toggleGroup(group)}
                  className={`chip border-white ${groups.includes(group) ? "bg-white text-blue" : ""}`}>{GROUPS[group].label}</button>
              ))}
            </div>
          </div>
          <div aria-live="polite" className="display flex min-w-0 flex-[1_1_420px] flex-col gap-4 text-[26px] leading-snug">
            <p>Drink water often, before you feel thirsty.</p>
            {groups.length === 0 && <p>Choose the people you look after. They get warned 2° earlier.</p>}
            {groups.map((group) => <p key={group} className="enter">{GROUPS[group].advice}</p>)}
          </div>
        </div>
      </section>
      <section className="wrap py-20">
        <h2>The week ahead</h2>
        <ul className="mt-9 grid grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-x-4 gap-y-8">
          {report.days.map((day) => {
            const { color, label } = LEVELS[riskLevel(day.feelsLikeHigh, groups)];
            return (
              <li key={day.date}>
                <strong className="font-semibold">{new Date(`${day.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}</strong>
                <div className="display my-2.5 text-[68px] leading-none tracking-[-0.03em]" style={{ color: color === "var(--pale)" ? "var(--blue)" : color }}>{Math.round(day.feelsLikeHigh)}°</div>
                <span className="block text-[15px]">{label}</span>
                <span className="block text-[15px]">{Math.round(day.low)}° to {Math.round(day.high)}°</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-11 max-w-[62ch]">
          Large numbers show how hot it will feel.
          {elNino && ` ${elNino.label} right now: the Pacific was ${Math.abs(elNino.index).toFixed(2)}° ${elNino.index >= 0 ? "warmer" : "cooler"} than average from ${SEASONS[elNino.season] ?? elNino.season} ${elNino.year} (NOAA).`}
        </p>
      </section>
    </div>
  );
}
