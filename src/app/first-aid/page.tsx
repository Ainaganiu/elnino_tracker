import type { Metadata } from "next";
import Link from "next/link";
import { ReadAloud } from "@/components/read-aloud";

export const metadata: Metadata = { title: "First aid for heat", description: "Signs of heat stroke and heat exhaustion, and what to do." };

// Follows CDC/NIOSH "Heat-related illnesses" and the WHO fact sheet "Heat and health", both read on December 27, 2026.
// General first aid only: no medicines, no doses.
const STROKE = {
  signs: ["Confused, slurring words or acting strangely", "Fainted, or cannot be woken", "Having a seizure", "Very hot skin, dry or sweating heavily"],
  steps: [
    "Call 112.",
    "Move the person to shade or a cool room, and take off outer clothing.",
    "Cool them fast. Pour or sponge cool water over the skin and clothes, and fan them.",
    "Put cold wet cloths on the head, neck, armpits and groin. Keep wetting them.",
    "Stay with them until help comes. Give nothing to drink unless they are fully awake and can swallow.",
  ],
};
const EXHAUSTION = {
  signs: ["Headache, dizziness or weakness", "Feeling sick", "Heavy sweating and thirst", "Passing little urine"],
  steps: [
    "Stop, and move to shade or a cool room.",
    "Take off extra clothing, shoes and socks.",
    "Sip cool water often.",
    "Cool the face, neck and arms with wet cloths, and fan the skin.",
    "Have someone stay with you, and go to a clinic to be checked.",
  ],
};
const SPOKEN = `Heat stroke is an emergency. Signs: ${STROKE.signs.join(". ")}. What to do: ${STROKE.steps.join(" ")} Heat exhaustion comes first. Signs: ${EXHAUSTION.signs.join(". ")}. What to do: ${EXHAUSTION.steps.join(" ")} If they get worse, or are not better in 30 minutes, call 112.`;

function Steps({ steps }: { steps: string[] }) {
  return <ol className="mt-5 flex list-decimal flex-col gap-3 pl-6 text-[19px]">{steps.map((s) => <li key={s} className="pl-2">{s}</li>)}</ol>;
}
function Signs({ signs }: { signs: string[] }) {
  return <ul className="mt-5 flex list-disc flex-col gap-3 pl-6 text-[19px]">{signs.map((s) => <li key={s} className="pl-2">{s}</li>)}</ul>;
}

export default function FirstAidPage() {
  return (
    <div className="enter">
      <section className="on-dark bg-danger text-white">
        <div className="wrap flex flex-col items-start gap-8 py-14">
          <h1>Heat stroke can kill. Act now.</h1>
          <div className="flex flex-wrap gap-3">
            <a href="tel:112" className="button bg-white text-[20px] text-danger">Call 112</a>
            <ReadAloud text={SPOKEN} className="button border-white" />
          </div>
          <div className="flex w-full flex-wrap gap-x-20 gap-y-10">
            <div className="min-w-0 flex-[1_1_320px]"><h2>Signs of heat stroke</h2><Signs signs={STROKE.signs} /></div>
            <div className="min-w-0 flex-[1_1_440px]"><h2>What to do</h2><Steps steps={STROKE.steps} /></div>
          </div>
        </div>
      </section>
      <section className="wrap flex flex-wrap gap-x-20 gap-y-10 py-18">
        <div className="min-w-0 flex-[1_1_320px]"><h2>Signs of heat exhaustion</h2><Signs signs={EXHAUSTION.signs} /></div>
        <div className="min-w-0 flex-[1_1_440px]">
          <h2>What to do</h2><Steps steps={EXHAUSTION.steps} />
          <p className="mt-6 font-semibold text-danger">If they get worse, or are not better in 30 minutes, call 112.</p>
        </div>
      </section>
      <section className="wrap pb-20">
        <Link href="/map#near" className="button button-main">Find medical help nearby</Link>
        <p className="mt-8 max-w-[70ch] text-[15px]">
          General first aid, not a diagnosis. Based on <a className="underline" href="https://www.cdc.gov/niosh/heat-stress/about/illnesses.html">CDC and NIOSH guidance on heat illness</a>, <a className="underline" href="https://www.nhs.uk/conditions/heat-exhaustion-heatstroke/">NHS advice</a> and the <a className="underline" href="https://www.who.int/news-room/fact-sheets/detail/climate-change-heat-and-health">World Health Organization</a>.
          They have not reviewed this page.
        </p>
      </section>
    </div>
  );
}
