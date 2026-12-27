import { clock, type HealthGroup, type HourReading, riskLevel } from "@/lib/heat";
import { LEVELS } from "./levels";

const PER_HOUR = 6;

/** The day as fine lines, with a slider over them so that dragging, touch and arrow keys all choose the hour. */
export function HeatLines({ hours, groups, hour, onHour }: { hours: HourReading[]; groups: HealthGroup[]; hour: number; onHour: (hour: number) => void }) {
  const temps = hours.map((h) => h.feelsLike);
  const low = Math.min(...temps) - 1.2;
  const high = Math.max(...temps);
  const last = hours.length - 1;
  const lines = Array.from({ length: last * PER_HOUR + 1 }, (_, i) => {
    const at = Math.floor(i / PER_HOUR);
    const ease = (1 - Math.cos(((i % PER_HOUR) / PER_HOUR) * Math.PI)) / 2;
    const temp = temps[at] + ((temps[at + 1] ?? temps[at]) - temps[at]) * ease;
    return { height: 6 + ((temp - low) / (high - low)) * 94, color: LEVELS[riskLevel(temps[Math.round(i / PER_HOUR)], groups)].color };
  });
  const level = riskLevel(temps[hour], groups);
  return (
    <div>
      <div className="scrub relative h-[150px] rounded sm:h-[210px]">
        <div aria-hidden className="absolute inset-0 flex items-end justify-between">
          {lines.map((line, i) => (
            <i key={i} className={`line w-[clamp(1px,.24vw,3px)] flex-none ${i % 2 ? "max-sm:hidden" : ""}`} style={{ height: `${line.height}%`, background: line.color, animationDelay: `${i * 4}ms` }} />
          ))}
        </div>
        <i aria-hidden className="absolute -top-6 size-[18px] -translate-x-1/2 rounded-full shadow-[0_0_0_5px_#fff]" style={{ left: `${(hour / last) * 100}%`, background: LEVELS[level].color }} />
        <input type="range" min={0} max={last} value={hour} onChange={(e) => onHour(Number(e.target.value))} aria-label="Hour of the day"
          aria-valuetext={`${clock(hour)}, feels like ${Math.round(temps[hour])} degrees. ${LEVELS[level].advice}`}
          className="absolute inset-x-0 -top-6 bottom-0 m-0 h-[calc(100%+24px)] w-full cursor-ew-resize opacity-0" />
      </div>
      <div aria-hidden className="mt-3 flex justify-between text-[15px]"><span>Midnight</span><span>6 am</span><span>Noon</span><span>6 pm</span><span>11 pm</span></div>
    </div>
  );
}
