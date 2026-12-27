"use client";

import { useEffect } from "react";

/** Keeps the pages on the phone, so advice and first aid still open without internet. */
export function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
