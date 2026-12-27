/** The message that turns alerts on. `parseCommand` in whatsapp.ts reads it back. */
export const alertRequest = (place: string, threshold: number) => `Alert me in ${place} when it will feel like ${threshold}° or more.`;

/** The temperatures people may choose, used by the form, the assistant and WhatsApp. The database allows the same. */
export const ALERT_MIN = 30;
export const ALERT_MAX = 55;
