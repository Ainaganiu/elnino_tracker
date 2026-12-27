import type { CoolPlaceKind } from "@/lib/places";
import type { ReportCategory } from "@/lib/report-input";

export const REPORT_LABELS: Record<ReportCategory, string> = { power_outage: "Power is out", water_shortage: "No water", extreme_heat: "Extreme heat" };
export const KIND_LABELS: Record<CoolPlaceKind, string> = { park: "Park", library: "Library", mall: "Shopping mall", water: "Water" };

export function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? "an hour ago" : `${hours} hours ago`;
}
