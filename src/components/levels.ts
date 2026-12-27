import type { HealthGroup, RiskLevel } from "@/lib/heat";

export const LEVELS: Record<RiskLevel, { color: string; label: string; advice: string }> = {
  low: { color: "var(--pale)", label: "Fine to be out", advice: "Fine to be out." },
  moderate: { color: "var(--blue)", label: "Take it slow", advice: "Take it slow and drink water." },
  high: { color: "var(--danger)", label: "Extreme heat warning", advice: "Extreme heat warning." },
  extreme: { color: "var(--extreme)", label: "Dangerous heat", advice: "Dangerous heat. Stay indoors." },
};

export const GROUPS: Record<HealthGroup, { label: string; advice: string }> = {
  outdoor_worker: { label: "Outdoor worker", advice: "Move heavy work to the early morning, and rest in shade every hour." },
  older_adult: { label: "Older adult", advice: "Stay in the coolest room, and ask someone to check on you twice a day." },
  pregnant: { label: "Pregnant", advice: "Rest often, and see a health worker if you feel unwell. If you faint, call 112." },
  athlete: { label: "Athlete", advice: "Train at sunrise, and stop if you feel dizzy. If someone faints or stops sweating, call 112." },
  parent: { label: "With children", advice: "Never leave a child in a parked car, even for a minute." },
};
