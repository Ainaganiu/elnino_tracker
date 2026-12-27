import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const keyFrom = (secret: string) => createHmac("sha256", secret).update("email-links").digest();

/** Encrypts data for a link, so an email address never shows in a URL and nobody can make a link of their own. */
export function seal(data: object, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** The data in a sealed link, or null when it was changed, cut short or made with another secret. */
export function unseal(token: string, secret: string): unknown {
  try {
    const bytes = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret), bytes.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8"));
  } catch {
    return null;
  }
}
