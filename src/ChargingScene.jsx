// src/ChargingScene.jsx
// The big animated "EV charging" picture for the Charging Now screen: a black long-glass-roof electric sedan plugged
// into a charger, with energy flowing along the cable, a pulsing charger and charge port, a light
// sweep over the car body, a breathing glow and sparks rising from the floor ring.
// The car shown is the driver's own vehicle photo (the carImage prop) when it can be used: a transparent cut-out is used
// as it is, and a photo on a plain white background has the white removed. Any other picture (a person, a street)
// is not used. Then the generic red cut-out (genericCarImage.js) is shown instead. With no photo, or if it fails to load, a drawn black sedan is shown instead.
// Touch or move over the scene to tilt it a little. Optional: heroImage (a URL) shows a full photo instead.
import { useEffect, useState } from "react";
import GENERIC_CAR from "./genericCarImage.js";

const CSS = `
.ecs-breathe { animation: ecsBreathe 4s ease-in-out infinite; transform-origin: center; transform-box: fill-box; }
.ecs-ring { animation: ecsRing 2.4s ease-in-out infinite; transform-origin: center; transform-box: fill-box; }
.ecs-ring2 { animation: ecsRing2 2.4s ease-in-out infinite .6s; transform-origin: center; transform-box: fill-box; }
.ecs-pulse { animation: ecsPulse 1.3s ease-in-out infinite; }
.ecs-flow { animation: ecsFlow .7s linear infinite; }
.ecs-sweep { animation: ecsSweep 3.6s ease-in-out infinite; transform: skewX(-20deg); }
.ecs-spark { animation: ecsSpark 3s ease-in infinite; opacity: 0; }
.ecs-float { animation: ecsFloat 5s ease-in-out infinite; }
@keyframes ecsFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-1.8px); } }
.ecs-spark.s2 { animation-delay: .5s } .ecs-spark.s3 { animation-delay: 1s } .ecs-spark.s4 { animation-delay: 1.5s } .ecs-spark.s5 { animation-delay: 2s } .ecs-spark.s6 { animation-delay: 2.5s }
@keyframes ecsBreathe { 0%,100% { opacity: .75; transform: scale(1); } 50% { opacity: 1; transform: scale(1.04); } }
@keyframes ecsRing { 0%,100% { opacity: .55; transform: scale(1); } 50% { opacity: 1; transform: scale(1.025); } }
@keyframes ecsRing2 { 0%,100% { opacity: .15; transform: scale(1); } 50% { opacity: .5; transform: scale(1.03); } }
@keyframes ecsPulse { 0%,100% { opacity: .45; } 50% { opacity: 1; } }
@keyframes ecsFlow { to { stroke-dashoffset: -22; } }
@keyframes ecsSweep { 0% { transform: translateX(0) skewX(-20deg); opacity: 0; } 12% { opacity: 1; } 55% { transform: translateX(520px) skewX(-20deg); opacity: 1; } 70%,100% { transform: translateX(520px) skewX(-20deg); opacity: 0; } }
@keyframes ecsSpark { 0% { transform: translateY(0); opacity: 0; } 15% { opacity: .9; } 100% { transform: translateY(-46px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ecs-breathe,.ecs-ring,.ecs-ring2,.ecs-pulse,.ecs-flow,.ecs-sweep,.ecs-spark,.ecs-float { animation: none !important; } .ecs-sweep,.ecs-spark { display: none; } }
`;

const PREPARED = new Map(); // url -> { url, aspect } of a usable picture, or null
const GENERIC_ASPECT = 651 / 253; // width / height of the generic red car picture

// Makes a vehicle photo usable in the scene, or says it cannot be used (null).
function prepareCarPhoto(url) {
  if (PREPARED.has(url)) return Promise.resolve(PREPARED.get(url));
  return new Promise((resolve) => {
    const done = (v) => { PREPARED.set(url, v); resolve(v); };
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onerror = () => done(null);
    im.onload = () => {
      try {
        const sc = Math.min(1, 900 / (im.naturalWidth || 900));
        const w = Math.max(8, Math.round(im.naturalWidth * sc)), h = Math.max(8, Math.round(im.naturalHeight * sc));
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(im, 0, 0, w, h);
        const img = g.getImageData(0, 0, w, h), d = img.data;
        const at = (x, y) => (y * w + x) * 4;
        const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
        const clear = corners.every(([x, y]) => d[at(x, y) + 3] < 40);
        if (!clear) {
          const white = corners.every(([x, y]) => { const i = at(x, y); return d[i + 3] > 200 && d[i] >= 235 && d[i + 1] >= 235 && d[i + 2] >= 235; });
          if (!white) return done(null); // not a cut-out and not on white: do not use it
          const seen = new Uint8Array(w * h), stack = [];
          const neutral = (i, lo, hi) => { const mn = Math.min(d[i], d[i + 1], d[i + 2]), mx = Math.max(d[i], d[i + 1], d[i + 2]); return mn >= lo && mx - mn <= hi; };
          const push = (x, y, lo, hi) => { const k = y * w + x; if (!seen[k] && neutral(k * 4, lo, hi)) { seen[k] = 1; stack.push(k); } };
          const run = (lo, hi, minY) => {
            while (stack.length) {
              const k = stack.pop(), x = k % w, y = (k - x) / w;
              if (x > 0) push(x - 1, y, lo, hi);
              if (x < w - 1) push(x + 1, y, lo, hi);
              if (y > minY) push(x, y - 1, lo, hi);
              if (y < h - 1) push(x, y + 1, lo, hi);
            }
          };
          for (let x = 0; x < w; x++) { push(x, 0, 205, 28); push(x, h - 1, 205, 28); }
          for (let y = 0; y < h; y++) { push(0, y, 205, 28); push(w - 1, y, 205, 28); }
          run(205, 28, 0);
          // the soft grey shadow under the car: only in the lower part, only next to what is already removed
          const low = Math.round(h * 0.6);
          for (let k = 0; k < w * h; k++) if (seen[k]) stack.push(k);
          const grow = stack.slice(); stack.length = 0;
          for (const k of grow) { const x = k % w, y = (k - x) / w; if (y >= low) { if (x > 0) push(x - 1, y, 160, 24); if (x < w - 1) push(x + 1, y, 160, 24); if (y < h - 1) push(x, y + 1, 160, 24); if (y > low) push(x, y - 1, 160, 24); } }
          run(160, 24, low);
          const edge = [];
          for (let k = 0; k < w * h; k++) {
            if (seen[k]) { d[k * 4 + 3] = 0; continue; }
            const x = k % w, y = (k - x) / w;
            if ((x > 0 && seen[k - 1]) || (x < w - 1 && seen[k + 1]) || (y > 0 && seen[k - w]) || (y < h - 1 && seen[k + w])) edge.push(k);
          }
          for (const k of edge) { const i = k * 4, mn = Math.min(d[i], d[i + 1], d[i + 2]); d[i + 3] = Math.max(0, Math.min(255, Math.round(((255 - mn) * 255) / 70))); }
        }
        let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[at(x, y) + 3] > 140) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0 || n < w * h * 0.08) return done(null);
        g.putImageData(img, 0, 0);
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        if (bw < 40 || bh < 20 || bw / bh < 1.2 || bw / bh > 4.5) return done(null); // not shaped like a car side view
        const o = document.createElement("canvas"); o.width = bw; o.height = bh;
        o.getContext("2d").drawImage(c, x0, y0, bw, bh, 0, 0, bw, bh);
        done({ url: o.toDataURL("image/png"), aspect: bw / bh });
      } catch (e) { done(null); }
    };
    im.src = url;
  });
}

export default function ChargingScene({ power = null, heroImage = null, carImage = null, charging = true }) {
  // green while energy is going in, amber when plugged in but not charging
  const flow = charging ? "#4ade80" : "#fbbf24";
  const [imgOk, setImgOk] = useState(true);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [src, setSrc] = useState(carImage ? null : GENERIC_CAR); // null while the vehicle photo is being prepared
  const [aspect, setAspect] = useState(GENERIC_ASPECT);
  useEffect(() => {
    if (!carImage || carImage === GENERIC_CAR) { setSrc(GENERIC_CAR); setAspect(GENERIC_ASPECT); return undefined; }
    let dead = false;
    setSrc(null);
    prepareCarPhoto(carImage).then((u) => { if (!dead) { setSrc(u ? u.url : GENERIC_CAR); setAspect(u ? u.aspect : GENERIC_ASPECT); } });
    return () => { dead = true; };
  }, [carImage]);
  const loading = src === null;
  const photo = !!src && imgOk;
  useEffect(() => { setImgOk(true); }, [src]);
  // the cable plugs into the rear of whichever car picture is shown
  const imgW = photo ? Math.min(420, 202 * aspect) : Math.min(360, 160 * aspect), imgH = imgW / aspect;
  // the charge port near the rear of the car photo
  const ex = 210 + imgW * 0.4, ey = 232 - imgH * 0.5;
  const cable = photo ? `M 381 3 C 340 14, ${Math.round(ex + 24)} ${Math.round(ey - 50)}, ${Math.round(ex)} ${Math.round(ey)}` : "M 370 174 C 366 198, 336 196, 330 183";
  const onMove = (e) => { const r = e.currentTarget.getBoundingClientRect(); const nx = ((e.clientX - r.left) / r.width - 0.5) * 2; const ny = ((e.clientY - r.top) / r.height - 0.5) * 2; setTilt({ x: nx * 6, y: -ny * 4 }); };
  const onLeave = () => setTilt({ x: 0, y: 0 });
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
    <div onPointerMove={onMove} onPointerLeave={onLeave} onPointerUp={onLeave} onPointerCancel={onLeave} style={{ touchAction: "pan-y", transform: `perspective(900px) rotateY(${tilt.x}deg) rotateX(${tilt.y}deg)`, transition: "transform .18s ease-out" }}>
    <svg viewBox={photo ? "0 -58 420 320" : "0 70 420 200"} width={photo ? "calc(100% + 24px)" : "100%"} style={{ display: "block", overflow: "visible", margin: photo ? "0 -12px" : 0 }} role="img" aria-label="Electric sedan charging">
  <defs>
    <radialGradient id="ecs-bgGlow" cx="50%" cy="62%" r="58%"><stop offset="0" stopColor="#22c55e" stopOpacity="0.30"/><stop offset="0.55" stopColor="#22c55e" stopOpacity="0.08"/><stop offset="1" stopColor="#22c55e" stopOpacity="0"/></radialGradient>
    <radialGradient id="ecs-floorGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#4ade80" stopOpacity="0.55"/><stop offset="1" stopColor="#4ade80" stopOpacity="0"/></radialGradient>
    <linearGradient id="ecs-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a586e"/><stop offset="0.22" stopColor="#1b2332"/><stop offset="0.7" stopColor="#0a0f17"/><stop offset="1" stopColor="#0c2a1d"/></linearGradient>
    <linearGradient id="ecs-roofShine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ffffff" stopOpacity="0"/><stop offset="0.5" stopColor="#ffffff" stopOpacity="0.85"/><stop offset="1" stopColor="#ffffff" stopOpacity="0"/></linearGradient>
    <linearGradient id="ecs-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2d4058"/><stop offset="0.5" stopColor="#101a28"/><stop offset="1" stopColor="#070b12"/></linearGradient>
    <radialGradient id="ecs-rim" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#e5e7eb"/><stop offset="0.6" stopColor="#94a3b8"/><stop offset="1" stopColor="#475569"/></radialGradient>
    <linearGradient id="ecs-charger" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1c2635"/><stop offset="0.5" stopColor="#101826"/><stop offset="1" stopColor="#0a101a"/></linearGradient>
    <filter id="ecs-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="ecs-soft"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>

  
  <ellipse className="ecs-breathe" cx="210" cy="170" rx="210" ry="120" fill="url(#ecs-bgGlow)"/>

  
  <ellipse cx="206" cy="228" rx="190" ry="30" fill="url(#ecs-floorGlow)" opacity="0.55"/>
  <ellipse className="ecs-ring" cx="206" cy="226" rx="168" ry="22" fill="none" stroke={flow} strokeWidth="2.2" opacity="0.9" filter="url(#ecs-glow)"/>
  <ellipse className="ecs-ring2" cx="206" cy="226" rx="188" ry="27" fill="none" stroke={flow} strokeWidth="1" opacity="0.4"/>
  <ellipse cx="190" cy="226" rx="120" ry="9" fill="#000" opacity="0.55" filter="url(#ecs-soft)"/>

  
  {!photo && !loading && (<g>
    <circle cx="85" cy="202" r="25" fill="#02050a"/><circle cx="85" cy="202" r="22" fill="#06080c"/><circle cx="85" cy="202" r="15.5" fill="url(#ecs-rim)"/><circle cx="85" cy="202" r="11" fill="none" stroke="#64748b" strokeWidth="1"/><g fill="#1e293b" opacity="0.9"><ellipse cx="85" cy="192.5" rx="2" ry="3.8" transform="rotate(0 85 202)"/><ellipse cx="85" cy="192.5" rx="2" ry="3.8" transform="rotate(72 85 202)"/><ellipse cx="85" cy="192.5" rx="2" ry="3.8" transform="rotate(144 85 202)"/><ellipse cx="85" cy="192.5" rx="2" ry="3.8" transform="rotate(216 85 202)"/><ellipse cx="85" cy="192.5" rx="2" ry="3.8" transform="rotate(288 85 202)"/></g><circle cx="85" cy="202" r="3" fill="#334155"/><circle cx="275" cy="202" r="25" fill="#02050a"/><circle cx="275" cy="202" r="22" fill="#06080c"/><circle cx="275" cy="202" r="15.5" fill="url(#ecs-rim)"/><circle cx="275" cy="202" r="11" fill="none" stroke="#64748b" strokeWidth="1"/><g fill="#1e293b" opacity="0.9"><ellipse cx="275" cy="192.5" rx="2" ry="3.8" transform="rotate(0 275 202)"/><ellipse cx="275" cy="192.5" rx="2" ry="3.8" transform="rotate(72 275 202)"/><ellipse cx="275" cy="192.5" rx="2" ry="3.8" transform="rotate(144 275 202)"/><ellipse cx="275" cy="192.5" rx="2" ry="3.8" transform="rotate(216 275 202)"/><ellipse cx="275" cy="192.5" rx="2" ry="3.8" transform="rotate(288 275 202)"/></g><circle cx="275" cy="202" r="3" fill="#334155"/>
    <path id="ecs-bodyShape" d="M 30 213 C 27 205, 27 192, 34 186 C 60 178, 100 168, 143 159 C 160 148, 180 131, 204 129 C 236 127, 270 132, 292 143 C 306 150, 316 157, 321 162 C 330 163, 337 166, 338 176 C 339 190, 338 205, 335 213 L 322 215 L 298.7 215 A 27 27 0 1 0 251.3 215 L 108.7 215 A 27 27 0 1 0 61.3 215 L 40 215 Z" fill="url(#ecs-body)" stroke="#6b7f99" strokeWidth="0.8" strokeOpacity="0.7"/>
    <path d="M 36 208 L 322 208 L 322 215 L 298.7 215 A 27 27 0 1 0 251.3 215 L 108.7 215 A 27 27 0 1 0 61.3 215 L 40 215 Z" fill="#000" opacity="0.45"/>
    <path d="M 152 159 C 166 149, 183 136, 204 134 C 236 132, 266 137, 287 147 C 302 154, 312 159, 317 163 L 152 160 Z" fill="url(#ecs-glass)"/>
    <path d="M 176 160 L 206 136 L 224 135 L 198 160 Z" fill="#fff" opacity="0.08"/>
    <path d="M 226 134 L 226 161" stroke="#05080d" strokeWidth="3"/>
    <path d="M 143 159 C 160 148, 180 131, 204 129 C 236 127, 270 132, 292 143 C 306 150, 316 157, 321 162" fill="none" stroke="#ffffff" strokeWidth="1.3" opacity="0.45"/>
    <path d="M 38 184 C 70 178, 106 169, 150 161 L 320 164" fill="none" stroke="#9fb4cc" strokeWidth="1" opacity="0.5"/>
    <path d="M 168 163 C 164 180, 164 198, 168 213 M 226 162 L 226 213 M 314 164 C 312 176, 312 192, 314 204" stroke="#6b7f99" strokeWidth="0.9" fill="none" opacity="0.7"/>
    <rect x="186" y="171" width="12" height="2.6" rx="1.3" fill="#8aa0b8"/><rect x="238" y="171" width="12" height="2.6" rx="1.3" fill="#8aa0b8"/>
    <path d="M 152 159 L 143 162 L 145 167 L 156 164 Z" fill="#1b2332" stroke="#6b7f99" strokeWidth="0.6"/>
    <path d="M 34 191 L 60 184 L 61 188 L 36 196 Z" fill="#e8f1ff"/>
    <path className="ecs-pulse" d="M 36 193.5 L 59 186.5" stroke="#4ade80" strokeWidth="1.3" opacity="0.9"/>
    <path d="M 322 165 L 338 169 L 338 176 L 320 172 Z" fill="#ef4444"/><path d="M 324 167 L 335 170.5" stroke="#fecaca" strokeWidth="0.9"/>
    <circle cx="327" cy="181" r="4.6" fill="#0b1018" stroke="#8aa0b8" strokeWidth="0.9"/>
    <circle className="ecs-pulse" cx="327" cy="181" r="2.2" fill="#4ade80" filter="url(#ecs-glow)"/>
  </g>)}

  {photo && (<>
    <defs>
      <filter id="ecs-alphaWhite"><feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0"/></filter>
      <mask id="ecs-carMask" maskUnits="userSpaceOnUse" x="0" y="24" width="420" height="214"><image href={src} x="0" y="30" width="420" height="202" preserveAspectRatio="xMidYMax meet" filter="url(#ecs-alphaWhite)"/></mask>
      <linearGradient id="ecs-reflFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.35"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient>
      <mask id="ecs-reflMask" maskUnits="userSpaceOnUse" x="0" y="232" width="420" height="38"><rect x="0" y="232" width="420" height="38" fill="url(#ecs-reflFade)"/></mask>
    </defs>
    <g mask="url(#ecs-reflMask)"><image href={src} transform="translate(0 464) scale(1 -1)" x="0" y="30" width="420" height="202" preserveAspectRatio="xMidYMax meet"/></g>
    <g className="ecs-float"><image href={src} x="0" y="30" width="420" height="202" preserveAspectRatio="xMidYMax meet" onError={() => setImgOk(false)}/></g>
  </>)}

  <g transform={photo ? "translate(418 -52) scale(0.78) translate(-402 -104) translate(0 0)" : "translate(18 0)"}>
    <rect x="352" y="104" width="44" height="120" rx="9" fill="url(#ecs-charger)" stroke={flow} strokeWidth="1.6"/>
    <rect x="359" y="112" width="30" height="32" rx="5" fill="#052e16" stroke="#166534"/>
    <path className="ecs-pulse" transform="translate(377 128) scale(0.82) translate(-377 -92)" d="M 377 78 L 368 94 L 375 94 L 372 106 L 383 90 L 376 90 Z" fill={flow} filter="url(#ecs-glow)"/>
    <rect x="359" y="152" width="30" height="3" rx="1.5" fill={flow} opacity="0.7"/>
    <rect x="359" y="160" width="30" height="3" rx="1.5" fill={flow} opacity="0.4"/>
    <rect x="346" y="224" width="56" height="8" rx="3" fill="#0f172a" stroke={flow} strokeWidth="1.2"/>
    <rect x="350" y="166" width="8" height="16" rx="3" fill="#0b0f14" stroke={flow} strokeWidth="1"/>
  </g>

  <path id="ecs-cable" d={cable} fill="none" stroke="#0b0f14" strokeWidth="6" strokeLinecap="round"/>
  {charging && <path d={cable} fill="none" stroke={flow} strokeWidth="2.2" strokeLinecap="round" strokeDasharray="5 6" className="ecs-flow" filter="url(#ecs-glow)"/>}

  <defs><clipPath id="ecs-clip"><path d="M 30 213 C 27 205, 27 192, 34 186 C 60 178, 100 168, 143 159 C 160 148, 180 131, 204 129 C 236 127, 270 132, 292 143 C 306 150, 316 157, 321 162 C 330 163, 337 166, 338 176 C 339 190, 338 205, 335 213 L 322 215 L 298.7 215 A 27 27 0 1 0 251.3 215 L 108.7 215 A 27 27 0 1 0 61.3 215 L 40 215 Z"/></clipPath>
  <linearGradient id="ecs-sweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#4ade80" stopOpacity="0"/><stop offset="0.5" stopColor="#bbf7d0" stopOpacity="0.55"/><stop offset="1" stopColor="#4ade80" stopOpacity="0"/></linearGradient></defs>
  {photo
    ? <g mask="url(#ecs-carMask)"><rect className="ecs-sweep" x="-80" y="30" width="60" height="205" fill="url(#ecs-sweep)" /></g>
    : <g clipPath="url(#ecs-clip)"><rect className="ecs-sweep" x="-80" y="120" width="60" height="100" fill="url(#ecs-sweep)" /></g>}
  {charging && (<>
  <circle r="3.2" fill="#ffffff" filter="url(#ecs-glow)"><animateMotion dur="1.5s" repeatCount="indefinite" path={cable}/></circle>
  <circle r="2.4" fill={flow} filter="url(#ecs-glow)"><animateMotion dur="1.5s" begin="0.5s" repeatCount="indefinite" path={cable}/></circle>
  <circle r="2" fill={flow} filter="url(#ecs-glow)"><animateMotion dur="1.5s" begin="1s" repeatCount="indefinite" path={cable}/></circle>
  </>)}
  {photo && <circle className="ecs-pulse" cx={ex} cy={ey} r="6" fill={flow} stroke="#fff" strokeWidth="1.5" filter="url(#ecs-glow)"/>}
  <g fill="#86efac"><circle className="ecs-spark s1" cx="70" cy="214" r="1.6"/><circle className="ecs-spark s2" cx="150" cy="222" r="1.3"/><circle className="ecs-spark s3" cx="230" cy="216" r="1.8"/><circle className="ecs-spark s4" cx="300" cy="224" r="1.3"/><circle className="ecs-spark s5" cx="110" cy="226" r="1.1"/><circle className="ecs-spark s6" cx="190" cy="228" r="1.5"/></g>
  {power != null && <text transform={photo ? "translate(418 -52) scale(0.78) translate(-420 -104)" : undefined} x="392" y="186" textAnchor="middle" fontSize="7.5" fontWeight="700" fill={flow} fontFamily="inherit">{Number(power).toFixed(1)} kW</text>}

    </svg>
    </div>
  );
}
