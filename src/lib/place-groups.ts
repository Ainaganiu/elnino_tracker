import type { Place } from "./default-place.ts";

// Kept apart from places.ts, which holds the data, so that the browser never downloads it.
export const PLACE_GROUPS = {
  cool: ["park", "library", "mall", "supermarket", "culture", "community", "pool"],
  water: ["water", "well"],
  eat: ["food", "shop"],
  medical: ["health", "pharmacy", "emergency"],
  rest: ["worship", "shelter", "fuel", "transport", "hotel", "toilets"],
  market: ["market"],
} as const;
export type PlaceKind = (typeof PLACE_GROUPS)[keyof typeof PLACE_GROUPS][number];
export type PlaceGroup = keyof typeof PLACE_GROUPS;
export const GROUP_NAMES = Object.keys(PLACE_GROUPS) as PlaceGroup[];
export const groupOf = (kind: PlaceKind) => GROUP_NAMES.find((g) => (PLACE_GROUPS[g] as readonly PlaceKind[]).includes(kind))!;

/** Many places on the map have no name, so `name` can be missing in the data; placesNear fills it in. `ac` is set only where OpenStreetMap says there is air conditioning. */
export interface MapPlace extends Place { kind: PlaceKind; km: number; ac?: boolean }

export const KIND_LABELS: Record<PlaceKind, string> = {
  park: "Park or garden", library: "Library", mall: "Shopping mall", supermarket: "Supermarket", culture: "Cinema, theatre or museum", community: "Community hall", pool: "Swimming pool",
  water: "Water point", well: "Well or borehole", food: "Food and drink", shop: "Small shop", health: "Hospital or clinic", pharmacy: "Pharmacy", emergency: "Police or fire station",
  market: "Market", worship: "Place of worship", shelter: "Shelter", fuel: "Fuel station", transport: "Bus station", hotel: "Hotel", toilets: "Public toilets",
};
