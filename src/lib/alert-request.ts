/** The message that turns alerts on. `parseCommand` in whatsapp.ts reads it back. */
export const alertRequest = (place: string, threshold: number) => `Alert me in ${place} when it will feel like ${threshold}° or more.`;
