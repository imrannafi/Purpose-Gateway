import { useLayoutEffect } from "react";
import { replayClass } from "../lib/motion.js";

/**
 * Replays a CSS animation class on `ref` every time `trigger` changes to a
 * truthy value. Returns the class name once triggered so the component keeps
 * it in its className (React re-renders then never strip it mid-animation).
 */
export function useReplay(ref, cls, trigger) {
  useLayoutEffect(() => {
    if (trigger) replayClass(ref.current, cls);
  }, [trigger]); // eslint-disable-line react-hooks/exhaustive-deps
  return trigger ? cls : "";
}
