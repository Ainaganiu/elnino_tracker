import "server-only";
import { createHmac } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { networkOf } from "../visitor";

/** Thrown when the backend is missing or refuses a call. Routes answer 503 for it. */
export class DatabaseError extends Error {}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the schema has no generated types yet
let client: ReturnType<typeof createClient<any>> | undefined;

/** Signs as the app's own role, which bypasses row level security. Never import this from a client component. */
export function db() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  if (!url) throw new DatabaseError("AMPLIFY_BACKEND_URL is not set");
  client ??= createClient(url, { awsCredentialsProvider: fromNodeProviderChain() });
  return client;
}

export function check<T>({ data, error }: { data: T; error: { code?: string; message: string } | null }): T {
  if (error) throw new DatabaseError(`${error.code ?? "unknown"}: ${error.message}`);
  return data;
}

/** Uses up one of `limit` uses for today (UTC). False when none are left. */
export async function takeQuota(key: string, limit: number, period: "day" | "month" = "day"): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const p_period = period === "day" ? today : `${today.slice(0, 7)}-01`;
  return check(await db().rpc("take_quota", { p_key: key, p_period, p_limit: limit })) === true;
}

/** A stand-in for an address or phone number that cannot be turned back into it. */
export function hashed(value: string): string {
  const secret = process.env.APP_SECRET;
  if (!secret && process.env.NODE_ENV === "production") throw new DatabaseError("APP_SECRET is not set");
  return createHmac("sha256", secret ?? "development").update(value).digest("base64url").slice(0, 22);
}

/** CloudFront adds the visitor's real address last, so earlier entries, which a visitor can invent, are ignored. */
export function visitorKey(request: Request): string {
  return hashed(networkOf(request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown"));
}
