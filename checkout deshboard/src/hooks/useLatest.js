import { useRef } from "react";

/** Ref that always holds the latest value (for timers and async callbacks). */
export function useLatest(value) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
