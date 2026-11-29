import { useEffect, useState } from "react";

export function useMediaQuery(query, onChange) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const mq = window.matchMedia(query);
    const handler = (e) => {
      setMatches(e.matches);
      if (onChange) onChange(e.matches);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [query, onChange]);

  return matches;
}
