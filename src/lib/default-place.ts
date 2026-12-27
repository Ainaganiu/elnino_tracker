export interface Place { name: string; lat: number; lon: number }
export const DEFAULT_PLACE: Place = { name: "Ikeja, Lagos", lat: 6.6, lon: 3.35 };

/** The name saved when someone shares their location. */
export const MY_LOCATION = "Where you are";
/** The place as it reads inside a sentence. */
export const placeLabel = ({ name }: Place) => (name === MY_LOCATION ? "your area" : name);
