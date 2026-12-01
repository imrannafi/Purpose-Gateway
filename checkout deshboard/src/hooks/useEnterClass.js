import { useState } from "react";

/**
 * View switching: when `active` turns on, returns "enter-forward" or
 * "enter-back" (per `dir`) so the slide-in animation plays. A view that is
 * visible on first render gets no class, matching the original markup.
 */
export function useEnterClass(active, dir = "forward") {
  const [prev, setPrev] = useState(active);
  const [cls, setCls] = useState("");
  if (prev !== active) {
    setPrev(active);
    if (active) setCls(dir === "back" ? "enter-back" : "enter-forward");
  }
  return cls;
}
