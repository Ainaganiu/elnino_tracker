import type { Place } from "@/lib/default-place";
import { KIND_LABELS, type MapPlace, type PlaceGroup, type PlaceKind } from "@/lib/place-groups";
import type { ReportCategory } from "@/lib/report-input";

export const REPORT_LABELS: Record<ReportCategory, string> = { power_outage: "Power is out", water_shortage: "No water", extreme_heat: "Extreme heat" };

interface GroupLook { label: string; color: string; icon: string; none: string }
/** How each group looks and reads. Icons are paths in a 24 by 24 box. Red is kept for danger, so only reports use it. */
export const GROUP_LABELS: Record<PlaceGroup, GroupLook> = {
  cool: { label: "Cool down", color: "#1433d6", icon: "M12 2 5 11h3l-4 6h7v5h2v-5h7l-4-6h3z", none: "No parks, libraries or malls are listed here. Look for deep shade or a building with moving air." },
  water: { label: "Water", color: "#1433d6", icon: "M12 2S5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-7-13-7-13z", none: "No water points are listed here. Carry water before you go out." },
  eat: { label: "Food and drinks", color: "#000000", icon: "M4 4h13v2h2a4 4 0 0 1 0 8h-2.5A6 6 0 0 1 11 18h-1a6 6 0 0 1-6-6zm13 4v4h2a2 2 0 0 0 0-4zM4 20h13v2H4z", none: "No restaurants, cafes or shops are listed here." },
  medical: { label: "Medical and emergency", color: "#ffffff", icon: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z", none: "No clinics or pharmacies are listed here. In an emergency call 112." },
  rest: { label: "Shelter and rest", color: "#000000", icon: "M12 3 2 12h3v9h5v-6h4v6h5v-9h3z", none: "No places of worship, fuel stations or bus stations are listed here." },
  market: { label: "Markets", color: "#000000", icon: "M8 3 4 9H2v2h1l2 10h14l2-10h1V9h-2l-4-6-1.7 1.1L17.6 9H6.4l3.3-4.9z", none: "No markets are listed here." },
};

const TIPS: Partial<Record<PlaceKind, string>> = {
  well: "Boil or treat the water before you drink it.", water: "Check that the water is safe before you drink it.",
  worship: "Ask if you can rest inside.", hotel: "Ask if you can sit in the lobby.",
};
/** One practical line about using a place in the heat, where there is something to say. */
export const placeTip = (p: MapPlace) => TIPS[p.kind];
export const placeDetail = (p: MapPlace) => `${p.name === KIND_LABELS[p.kind] ? "" : `${KIND_LABELS[p.kind]}, `}${p.km} km${p.ac ? ", air conditioned" : ""}`;
export const directions = (p: Pick<Place, "lat" | "lon">) => `https://www.openstreetmap.org/directions?to=${p.lat}%2C${p.lon}`;

export function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? "an hour ago" : `${hours} hours ago`;
}
