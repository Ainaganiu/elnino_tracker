"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const never = () => () => {};

/** Reads text with the phone's own voice. Hidden where there is none. */
export function ReadAloud({ text, className = "button button-line" }: { text: string; className?: string }) {
  const supported = useSyncExternalStore(never, () => "speechSynthesis" in window, () => false);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => { if ("speechSynthesis" in window) speechSynthesis.cancel(); }, []);
  if (!supported) return null;
  function toggle() {
    speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const voices = speechSynthesis.getVoices();
    const words = new SpeechSynthesisUtterance(text.replace(/°/g, " degrees"));
    const voice = ["en-NG", "en-GB", "en"].map((lang) => voices.find((v) => v.lang.replace("_", "-").startsWith(lang))).find(Boolean);
    if (voice) words.voice = voice;
    words.lang = voice?.lang ?? "en-GB";
    words.rate = 0.95;
    words.onend = words.onerror = () => setSpeaking(false);
    setSpeaking(true);
    speechSynthesis.speak(words);
  }
  return <button type="button" className={className} onClick={toggle}>{speaking ? "Stop reading" : "Read aloud"}</button>;
}
