export interface Place { name: string; lat: number; lon: number }
export const DEFAULT_PLACE: Place = { name: "Ikeja, Lagos", lat: 6.6, lon: 3.35 };

/** The name saved when someone shares their location. */
export const MY_LOCATION = "Where you are";
/** The name saved when a shared location is close to a known local area. */
export const nearName = (area: string) => `Near ${area}`;
/** The town alone, for alerts and sentences. Empty when it is not known. */
export const townOf = ({ name }: Place) => (name === MY_LOCATION ? "" : name.replace(/^Near /, ""));
/** The place as it reads inside a sentence. */
export const placeLabel = (place: Place) => townOf(place) || "your area";
