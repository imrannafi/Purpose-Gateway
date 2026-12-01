/* Decorative background waves. */
export default function Background() {
  return (
    <div className="bg" aria-hidden="true">
    <svg className="bg__waves" viewBox="0 0 1440 1000" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="w1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d4ff5"/><stop offset="1" stopColor="#0b2bb5"/>
        </linearGradient>
        <linearGradient id="w2" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6aa0ff" stopOpacity=".85"/><stop offset="1" stopColor="#1e4ef0" stopOpacity=".9"/>
        </linearGradient>
        <filter id="blur"><feGaussianBlur stdDeviation="18"/></filter>
      </defs>
      <path d="M-50 0h360C250 160 120 300 60 520-10 760 40 900 -50 1000Z" fill="url(#w1)" />
      <path d="M-50 120C120 220 90 420 30 600-30 780 40 900 120 1000H-50Z" fill="url(#w2)" opacity=".7" filter="url(#blur)"/>
      <path d="M1490 0H980c160 80 330 60 420 190 90 130 40 300 90 420Z" fill="url(#w2)" opacity=".75"/>
      <path d="M1490 520c-140 120-170 280-330 380-90 56-180 80-260 100h590Z" fill="url(#w1)" />
      <path d="M1490 640c-120 90-210 230-380 300-60 25-120 45-170 60h550Z" fill="url(#w2)" opacity=".7" filter="url(#blur)"/>
      <path d="M700 -20c140 40 300 30 460-20H700Z" fill="url(#w1)" opacity=".6" filter="url(#blur)"/>
    </svg>
    </div>
  );
}
