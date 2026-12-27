import type { Place } from "@/lib/default-place";
import type { MapPlace, PlaceGroup, PlaceKind } from "@/lib/place-groups";
import type { ReportCategory } from "@/lib/report-input";

export const REPORT_LABELS: Record<ReportCategory, string> = { power_outage: "Power is out", water_shortage: "No water", extreme_heat: "Extreme heat" };
export const KIND_LABELS: Record<PlaceKind, string> = {
  park: "Park", library: "Library", mall: "Shopping mall", water: "Water", food: "Food and drink", health: "Hospital or clinic", pharmacy: "Pharmacy", market: "Market",
};
/** Red is kept for danger, so only reports use it. */
export const GROUP_LABELS: Record<PlaceGroup, { label: string; color: string; none: string }> = {
  cool: { label: "Cool down", color: "#1433d6", none: "No parks, libraries, malls or water points are listed here. Look for deep shade or a building with moving air." },
  eat: { label: "Eat and drink", color: "#000000", none: "No restaurants or cafes are listed here." },
  medical: { label: "Medical help", color: "#ffffff", none: "No clinics or pharmacies are listed here. In an emergency call 112." },
  market: { label: "Markets", color: "#aebcff", none: "No markets are listed here." },
};

export const placeDetail = (p: MapPlace) => `${KIND_LABELS[p.kind]}, ${p.km} km${p.ac ? ", air conditioned" : ""}`;
export const directions = (p: Pick<Place, "lat" | "lon">) => `https://www.openstreetmap.org/directions?to=${p.lat}%2C${p.lon}`;

export function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? "an hour ago" : `${hours} hours ago`;
}
