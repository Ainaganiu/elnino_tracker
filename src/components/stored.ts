import { useSyncExternalStore } from "react";
import type { ZodType } from "zod";

/** A value kept in this browser only. Falls back when storage is blocked, empty or out of date. */
export function stored<T>(key: string, schema: ZodType<T>, fallback: T) {
  const listeners = new Set<() => void>();
  let raw: string | null = null;
  let value = fallback;

  function read(): T {
    let next: string | null = null;
    try { next = localStorage.getItem(key); } catch { return value; }
    if (next !== raw) {
      raw = next;
      try { value = next ? schema.parse(JSON.parse(next)) : fallback; } catch { value = fallback; }
    }
    return value;
  }
  function set(next: T) {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { value = next; }
    listeners.forEach((notify) => notify());
  }
  function subscribe(notify: () => void) {
    listeners.add(notify);
    window.addEventListener("storage", notify);
    return () => { listeners.delete(notify); window.removeEventListener("storage", notify); };
  }
  return { use: () => useSyncExternalStore(subscribe, read, () => fallback), set };
}
