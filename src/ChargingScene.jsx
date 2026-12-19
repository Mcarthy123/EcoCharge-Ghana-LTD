// src/ChargingScene.jsx
// The big animated "EV charging" picture for the Charging Now screen: a white electric car plugged
// into a charger, with energy flowing along the cable, a pulsing charger and charge port, a light
// sweep over the car body, a breathing glow and sparks rising from the floor ring.
// It is an illustration (not a photo of the driver's own car). Optional: pass heroImage (a URL) to
// show a photo of a car charging instead; the same glow is drawn over it.
import { useEffect } from "react";

const CSS = `
.ecs-breathe { animation: ecsBreathe 4s ease-in-out infinite; transform-origin: center; transform-box: fill-box; }
.ecs-ring { animation: ecsRing 2.4s ease-in-out infinite; transform-origin: center; transform-box: fill-box; }
.ecs-ring2 { animation: ecsRing2 2.4s ease-in-out infinite .6s; transform-origin: center; transform-box: fill-box; }
.ecs-pulse { animation: ecsPulse 1.3s ease-in-out infinite; }
.ecs-flow { animation: ecsFlow .7s linear infinite; }
.ecs-sweep { animation: ecsSweep 3.6s ease-in-out infinite; transform: skewX(-20deg); }
.ecs-spark { animation: ecsSpark 3s ease-in infinite; opacity: 0; }
.ecs-spark.s2 { animation-delay: .5s } .ecs-spark.s3 { animation-delay: 1s } .ecs-spark.s4 { animation-delay: 1.5s } .ecs-spark.s5 { animation-delay: 2s } .ecs-spark.s6 { animation-delay: 2.5s }
@keyframes ecsBreathe { 0%,100% { opacity: .75; transform: scale(1); } 50% { opacity: 1; transform: scale(1.04); } }
@keyframes ecsRing { 0%,100% { opacity: .55; transform: scale(1); } 50% { opacity: 1; transform: scale(1.025); } }
@keyframes ecsRing2 { 0%,100% { opacity: .15; transform: scale(1); } 50% { opacity: .5; transform: scale(1.03); } }
@keyframes ecsPulse { 0%,100% { opacity: .45; } 50% { opacity: 1; } }
@keyframes ecsFlow { to { stroke-dashoffset: -22; } }
@keyframes ecsSweep { 0% { transform: translateX(0) skewX(-20deg); opacity: 0; } 12% { opacity: 1; } 55% { transform: translateX(520px) skewX(-20deg); opacity: 1; } 70%,100% { transform: translateX(520px) skewX(-20deg); opacity: 0; } }
@keyframes ecsSpark { 0% { transform: translateY(0); opacity: 0; } 15% { opacity: .9; } 100% { transform: translateY(-46px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ecs-breathe,.ecs-ring,.ecs-ring2,.ecs-pulse,.ecs-flow,.ecs-sweep,.ecs-spark { animation: none !important; } .ecs-sweep,.ecs-spark { display: none; } }
`;

export default function ChargingScene({ power = null, heroImage = null }) {
  useEffect(() => {
    const id = "eco-charging-scene-css";
    if (!document.getElementById(id)) {
      const s = document.createElement("style"); s.id = id; s.textContent = CSS; document.head.appendChild(s);
    }
  }, []);

  if (heroImage) {
    return (
      <div style={{ position: "relative", width: "100%", aspectRatio: "420 / 270", overflow: "hidden", borderRadius: 16 }}>
        <img src={heroImage} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        <div className="ecs-breathe" style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 85%, rgba(74,222,128,0.35), rgba(74,222,128,0) 60%)" }} />
      </div>
    );
  }

  return (
    <svg viewBox="0 0 420 270" width="100%" style={{ display: "block", overflow: "visible" }} role="img" aria-label="Electric car charging">
  <defs>
    <radialGradient id="ecs-bgGlow" cx="50%" cy="62%" r="58%"><stop offset="0" stopColor="#22c55e" stopOpacity="0.30"/><stop offset="0.55" stopColor="#22c55e" stopOpacity="0.08"/><stop offset="1" stopColor="#22c55e" stopOpacity="0"/></radialGradient>
    <radialGradient id="ecs-floorGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#4ade80" stopOpacity="0.55"/><stop offset="1" stopColor="#4ade80" stopOpacity="0"/></radialGradient>
    <linearGradient id="ecs-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff"/><stop offset="0.45" stopColor="#e6ecf3"/><stop offset="1" stopColor="#9fb0c4"/></linearGradient>
    <linearGradient id="ecs-roofShine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ffffff" stopOpacity="0"/><stop offset="0.5" stopColor="#ffffff" stopOpacity="0.85"/><stop offset="1" stopColor="#ffffff" stopOpacity="0"/></linearGradient>
    <linearGradient id="ecs-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2a3a52"/><stop offset="0.5" stopColor="#111a29"/><stop offset="1" stopColor="#0a0f18"/></linearGradient>
    <radialGradient id="ecs-rim" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#e5e7eb"/><stop offset="0.6" stopColor="#94a3b8"/><stop offset="1" stopColor="#475569"/></radialGradient>
    <linearGradient id="ecs-charger" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1c2635"/><stop offset="0.5" stopColor="#101826"/><stop offset="1" stopColor="#0a101a"/></linearGradient>
    <filter id="ecs-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="ecs-soft"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>

  
  <ellipse className="ecs-breathe" cx="210" cy="170" rx="210" ry="120" fill="url(#ecs-bgGlow)"/>

  
  <ellipse cx="206" cy="228" rx="190" ry="30" fill="url(#ecs-floorGlow)" opacity="0.55"/>
  <ellipse className="ecs-ring" cx="206" cy="226" rx="168" ry="22" fill="none" stroke="#4ade80" strokeWidth="2.2" opacity="0.9" filter="url(#ecs-glow)"/>
  <ellipse className="ecs-ring2" cx="206" cy="226" rx="188" ry="27" fill="none" stroke="#4ade80" strokeWidth="1" opacity="0.4"/>
  <ellipse cx="190" cy="226" rx="120" ry="9" fill="#000" opacity="0.55" filter="url(#ecs-soft)"/>

  
  <g transform="translate(0,18)">
    <circle cx="118" cy="182" r="27" fill="#070b11"/><circle cx="272" cy="182" r="27" fill="#070b11"/>
    <path id="ecs-bodyShape" d="M 62 180 C 55 170, 55 156, 62 147 C 90 133, 120 124, 152 117 C 170 100, 188 86, 207 81 C 232 76, 266 77, 290 86 C 312 94, 324 110, 330 130 C 334 146, 336 160, 333 172 L 331 182 L 298 182 A 26 26 0 0 0 246 182 L 144 182 A 26 26 0 0 0 92 182 L 66 182 Z" fill="url(#ecs-body)"/>
    
    <path d="M 66 172 L 330 172 L 330 180 L 298 182 A 26 26 0 0 0 246 182 L 144 182 A 26 26 0 0 0 92 182 L 66 182 Z" fill="#64748b" opacity="0.35"/>
    
    <path d="M 172 100 C 190 86, 210 81, 232 79 C 262 78, 288 86, 306 100 C 270 90, 215 90, 172 104 Z" fill="url(#ecs-roofShine)" opacity="0.75"/>
    
    <path d="M 154 117 C 171 101, 189 90, 208 86 L 283 89 C 299 95, 312 107, 319 117 Z" fill="url(#ecs-glass)"/>
    <path d="M 175 116 L 205 92 L 226 91 L 200 117 Z" fill="#fff" opacity="0.10"/>
    <path d="M 238 87 L 238 117" stroke="#d7dee8" strokeWidth="5"/>
    
    <path d="M 70 142 C 100 128, 130 122, 150 118 L 316 118 C 326 126, 332 136, 334 150" fill="none" stroke="#ffffff" strokeWidth="1.4" opacity="0.8"/>
    <path d="M 236 119 L 236 174 M 168 121 C 164 140, 164 160, 168 174" stroke="#94a3b8" strokeWidth="1" fill="none" opacity="0.8"/>
    <rect x="214" y="128" width="14" height="3" rx="1.5" fill="#94a3b8"/>
    <rect x="256" y="128" width="14" height="3" rx="1.5" fill="#94a3b8"/>
    
    <path d="M 148 120 L 138 123 L 140 128 L 150 126 Z" fill="#cbd5e1"/>
    
    <path d="M 62 146 L 86 138 L 88 146 L 64 152 Z" fill="#e2e8f0"/>
    <path className="ecs-pulse" d="M 64 150 L 86 144" stroke="#4ade80" strokeWidth="1.6" opacity="0.9"/>
    <path d="M 327 126 L 333 134 L 332 139 L 326 132 Z" fill="#ef4444"/>
    <path d="M 327 127 L 331 132" stroke="#fecaca" strokeWidth="1"/>
    
    <g><circle cx="118" cy="182" r="23" fill="#0a0f16"/><circle cx="118" cy="182" r="15" fill="url(#ecs-rim)"/><circle cx="118" cy="182" r="5" fill="#334155"/>
       <g stroke="#475569" strokeWidth="1.6"><line x1="118" y1="168" x2="118" y2="196"/><line x1="104" y1="182" x2="132" y2="182"/><line x1="108" y1="172" x2="128" y2="192"/><line x1="128" y1="172" x2="108" y2="192"/></g></g>
    <g><circle cx="272" cy="182" r="23" fill="#0a0f16"/><circle cx="272" cy="182" r="15" fill="url(#ecs-rim)"/><circle cx="272" cy="182" r="5" fill="#334155"/>
       <g stroke="#475569" strokeWidth="1.6"><line x1="272" y1="168" x2="272" y2="196"/><line x1="258" y1="182" x2="286" y2="182"/><line x1="262" y1="172" x2="282" y2="192"/><line x1="282" y1="172" x2="262" y2="192"/></g></g>
    
    <circle cx="320" cy="146" r="5.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1"/>
    <circle className="ecs-pulse" cx="320" cy="146" r="2.6" fill="#4ade80" filter="url(#ecs-glow)"/>
  </g>

  
  <g transform="translate(0,0)">
    <rect x="352" y="62" width="44" height="168" rx="9" fill="url(#ecs-charger)" stroke="#4ade80" strokeWidth="1.6"/>
    <rect x="359" y="72" width="30" height="38" rx="5" fill="#052e16" stroke="#166534"/>
    <path className="ecs-pulse" d="M 377 78 L 368 94 L 375 94 L 372 106 L 383 90 L 376 90 Z" fill="#4ade80" filter="url(#ecs-glow)"/>
    <rect x="359" y="118" width="30" height="3" rx="1.5" fill="#4ade80" opacity="0.7"/>
    <rect x="359" y="126" width="30" height="3" rx="1.5" fill="#4ade80" opacity="0.4"/>
    <rect x="346" y="226" width="56" height="8" rx="3" fill="#0f172a" stroke="#4ade80" strokeWidth="1.2"/>
    
    <rect x="350" y="150" width="8" height="16" rx="3" fill="#0b0f14" stroke="#4ade80" strokeWidth="1"/>
  </g>

  
  <path id="ecs-cable" d="M 352 160 C 336 200, 326 190, 322 168 C 321 160, 321 156, 320 164" fill="none" stroke="#0b0f14" strokeWidth="6" strokeLinecap="round"/>
  <path d="M 352 160 C 336 200, 326 190, 322 168 C 321 160, 321 156, 320 164" fill="none" stroke="#4ade80" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="5 6" className="ecs-flow" filter="url(#ecs-glow)"/>

  <defs><clipPath id="ecs-clip"><path transform="translate(0,18)" d="M 62 180 C 55 170, 55 156, 62 147 C 90 133, 120 124, 152 117 C 170 100, 188 86, 207 81 C 232 76, 266 77, 290 86 C 312 94, 324 110, 330 130 C 334 146, 336 160, 333 172 L 331 182 L 298 182 A 26 26 0 0 0 246 182 L 144 182 A 26 26 0 0 0 92 182 L 66 182 Z"/></clipPath>
  <linearGradient id="ecs-sweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#4ade80" stopOpacity="0"/><stop offset="0.5" stopColor="#bbf7d0" stopOpacity="0.55"/><stop offset="1" stopColor="#4ade80" stopOpacity="0"/></linearGradient></defs>
  <g clipPath="url(#ecs-clip)"><rect className="ecs-sweep" x="-80" y="70" width="60" height="140" fill="url(#ecs-sweep)" /></g>
  <circle r="3.2" fill="#ffffff" filter="url(#ecs-glow)"><animateMotion dur="1.5s" repeatCount="indefinite" path="M 352 160 C 336 200, 326 190, 322 168 C 321 160, 321 156, 320 164"/></circle>
  <circle r="2.4" fill="#86efac" filter="url(#ecs-glow)"><animateMotion dur="1.5s" begin="0.5s" repeatCount="indefinite" path="M 352 160 C 336 200, 326 190, 322 168 C 321 160, 321 156, 320 164"/></circle>
  <circle r="2" fill="#4ade80" filter="url(#ecs-glow)"><animateMotion dur="1.5s" begin="1s" repeatCount="indefinite" path="M 352 160 C 336 200, 326 190, 322 168 C 321 160, 321 156, 320 164"/></circle>
  <g fill="#86efac"><circle className="ecs-spark s1" cx="70" cy="214" r="1.6"/><circle className="ecs-spark s2" cx="150" cy="222" r="1.3"/><circle className="ecs-spark s3" cx="230" cy="216" r="1.8"/><circle className="ecs-spark s4" cx="300" cy="224" r="1.3"/><circle className="ecs-spark s5" cx="110" cy="226" r="1.1"/><circle className="ecs-spark s6" cx="190" cy="228" r="1.5"/></g>
  {power != null && <text x="374" y="142" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#86efac" fontFamily="inherit">{Number(power).toFixed(1)} kW</text>}

    </svg>
  );
}
