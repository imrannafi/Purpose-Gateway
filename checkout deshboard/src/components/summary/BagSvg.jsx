/* Floating 3D shopping bag artwork. */
export default function BagSvg() {
  return (
    <svg viewBox="0 0 200 190" className="bag3d__svg">
                    <defs>
                      <linearGradient id="bag-front" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#6fb0ff"/><stop offset=".45" stopColor="#2a6cff"/><stop offset="1" stopColor="#1238c4"/>
                      </linearGradient>
                      <linearGradient id="bag-side" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0" stopColor="#173fc9"/><stop offset="1" stopColor="#0a2484"/>
                      </linearGradient>
                      <linearGradient id="bag-inside" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#06176a"/><stop offset="1" stopColor="#0f2fa8"/>
                      </linearGradient>
                      <linearGradient id="bag-gloss" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0" stopColor="#fff" stopOpacity=".55"/><stop offset="1" stopColor="#fff" stopOpacity="0"/>
                      </linearGradient>
                      <linearGradient id="bag-ring" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0" stopColor="#8b7bff"/><stop offset=".5" stopColor="#4f8bff"/><stop offset="1" stopColor="#9fd0ff"/>
                      </linearGradient>
                      <linearGradient id="bag-card" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#c9b8ff"/><stop offset="1" stopColor="#6d3cf0"/>
                      </linearGradient>
                      <linearGradient id="bag-handle" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#cfe4ff"/><stop offset="1" stopColor="#7fb4ff"/>
                      </linearGradient>
                    </defs>
                    {/* orbit ring: back half */}
                    <path className="bag3d__ring" d="M14 128a86 22 -12 0 1 172 -36" fill="none" stroke="url(#bag-ring)" strokeWidth="6" strokeLinecap="round" opacity=".45"/>
                    {/* back handle */}
                    <path d="M84 50c0-30 18-42 32-42s32 12 32 42" fill="none" stroke="#5d93f0" strokeWidth="7" strokeLinecap="round"/>
                    {/* opening / inside */}
                    <path d="M48 62h92l20-12H68Z" fill="url(#bag-inside)"/>
                    {/* card peeking out */}
                    <g className="bag3d__card">
                      <rect x="92" y="22" width="48" height="32" rx="5" fill="url(#bag-card)" transform="rotate(14 116 38)"/>
                      <rect x="92" y="29" width="48" height="6" fill="#2a1a7a" opacity=".55" transform="rotate(14 116 38)"/>
                      <rect x="97" y="40" width="10" height="7" rx="1.5" fill="#ffd77a" transform="rotate(14 116 38)"/>
                    </g>
                    {/* side face */}
                    <path d="M140 62l20-12 7 108-19 14Z" fill="url(#bag-side)"/>
                    {/* front face */}
                    <path d="M48 62h92l8 110H40Z" fill="url(#bag-front)"/>
                    <path d="M48 62h92l1 9H47Z" fill="#fff" opacity=".22"/>
                    <path d="M50 74 44 160c4 2 8 2 12 0l4-86Z" fill="url(#bag-gloss)" opacity=".7"/>
                    {/* brand mark */}
                    <g transform="translate(77 92) scale(.78)">
                      <path d="M6 4h20a16 16 0 0 1 0 32H18v14a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" fill="#fff"/>
                      <path d="M18 16h8a4 4 0 0 1 0 8h-8Z" fill="#2563f5"/>
                    </g>
                    {/* grommets + front handle */}
                    <circle cx="68" cy="76" r="4" fill="#0a2484"/><circle cx="120" cy="76" r="4" fill="#0a2484"/>
                    <path d="M68 76c0-34 14-48 26-48s26 14 26 48" fill="none" stroke="url(#bag-handle)" strokeWidth="7" strokeLinecap="round"/>
                    {/* orbit ring: front half */}
                    <path className="bag3d__ring bag3d__ring--front" d="M186 92a86 22 -12 0 1 -172 36" fill="none" stroke="url(#bag-ring)" strokeWidth="6" strokeLinecap="round"/>
                  </svg>
  );
}
