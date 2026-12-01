import { useEffect, useRef } from "react";
import { createAreaChart } from "../../lib/charts.js";

/**
 * Interactive revenue area chart (crosshair, tooltip, arrow-key navigation).
 * Created on the first data set; later data sets call `update()` so the line
 * re-animates exactly like the original.
 */
export default function AreaChart({ id, className = "chart", ariaLabel, options, setInitialAriaLabel = false }) {
  const hostRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    if (!options) return;
    if (!chartRef.current) {
      chartRef.current = createAreaChart(hostRef.current, options);
      if (setInitialAriaLabel) hostRef.current.setAttribute("aria-label", options.ariaLabel);
    } else {
      chartRef.current.update(options);
    }
  }, [options, setInitialAriaLabel]);

  useEffect(() => () => {
    if (chartRef.current) chartRef.current.destroy();
    chartRef.current = null;
  }, []);

  // aria-label starts static and is then managed imperatively by the chart.
  return <div className={className} id={id} role="img" aria-label={ariaLabel} ref={hostRef} />;
}
