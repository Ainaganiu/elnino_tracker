import type { Place } from "./default-place.ts";

// Kept apart from places.ts, which holds the data, so that the browser never downloads it.
export type PlaceKind = "park" | "library" | "mall" | "water" | "food" | "health" | "pharmacy" | "market";
export const PLACE_GROUPS = {
  cool: ["park", "library", "mall", "water"],
  eat: ["food"],
  medical: ["health", "pharmacy"],
  market: ["market"],
} as const satisfies Record<string, readonly PlaceKind[]>;
export type PlaceGroup = keyof typeof PLACE_GROUPS;
export const GROUP_NAMES = Object.keys(PLACE_GROUPS) as PlaceGroup[];
export const groupOf = (kind: PlaceKind) => GROUP_NAMES.find((g) => (PLACE_GROUPS[g] as readonly PlaceKind[]).includes(kind))!;

/** `ac` is set only where OpenStreetMap says there is air conditioning. */
export interface MapPlace extends Place { kind: PlaceKind; km: number; ac?: boolean }
