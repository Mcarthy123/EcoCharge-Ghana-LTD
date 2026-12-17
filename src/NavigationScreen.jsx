// src/NavigationScreen.jsx
// In-app turn-by-turn navigation. Replaces opening Google Maps.
// Honest scope (V1):
// - Route and turn instructions come from OSRM (the same router the rest of the app uses).
//   The public OSRM demo server is fine for testing but is NOT meant for a paid product:
//   before the public launch, point ROUTE_URL at a paid or self-hosted routing service.
// - Works while the app is open and the screen is on. A web app cannot keep navigating
//   with the screen locked or the app in the background (that needs the store app later).
// - Voice uses the phone's built-in speech. Map is north-up and follows the car.
import { useState, useEffect, useRef } from "react"; import { createRoot } from "react-dom/client"; import * as VehicleLink from "./VehicleLink.js";

const BLUE = "#2563eb";
const ROUTE_URL = "https://router.project-osrm.org/route/v1/driving";
const MAP_TILE_URL = (import.meta.env && import.meta.env.VITE_MAP_TILE_URL) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const LIGHT_TILE_FILTER = "grayscale(1) contrast(0.74) brightness(1.2)";
const DARK_TILE_FILTER = "invert(1) hue-rotate(180deg) grayscale(0.6) brightness(0.82) contrast(0.95)";
const tileFilterFor = (dark) => ((import.meta.env && import.meta.env.VITE_MAP_TILE_URL) ? "none" : (dark ? DARK_TILE_FILTER : LIGHT_TILE_FILTER));

const isDarkTheme = (T) => {
  const c = String((T && T.bg) || "").replace("#", "");
  if (c.length === 6) {
    const n = parseInt(c, 16);
    if (!Number.isNaN(n)) return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 110;
  }
  try {
    const m = String(getComputedStyle(document.body).backgroundColor).match(/\d+/g);
    if (m && m.length >= 3) return (+m[0] * 0.299 + +m[1] * 0.587 + +m[2] * 0.114) < 110;
  } catch (e) {}
  return false;
};

// charger icon, same as the pins on Nearest Chargers
const boltSvg = (fill) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="10" height="16" rx="2"/><rect x="6.3" y="5.4" width="5.4" height="4" rx="0.8" fill="${fill}" fill-opacity="0.28" stroke="none"/><path d="M9.6 11.3 8.6 14h1.6l-.6 2.6 2-3.1h-1.6z" fill="${fill}" stroke="none"/><path d="M2.5 21h13"/><path d="M14 9h2.2a2 2 0 0 1 2 2v5.3a1.6 1.6 0 0 0 3.2 0V9.2"/><rect x="20" y="5.6" width="2.8" height="3.6" rx="0.8" fill="${fill}" stroke="none"/></svg>`;

// ── helpers (pure, no screen needed) ──────────────────────────
const toRad = (d) => (d * Math.PI) / 180;
const haversineM = (a, b) => {
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
};
const fmtDist = (m) => {
  if (m == null || !Number.isFinite(m)) return "";
  if (m < 1000) return (m < 100 ? Math.round(m / 10) * 10 : Math.round(m / 50) * 50) + " m";
  return (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km";
};
const fmtMin = (s) => {
  if (s == null || !Number.isFinite(s)) return "";
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min";
};
const fmtClock = (ms) => {
  const d = new Date(ms);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
};
const stepLoc = (st) => ({ lat: st.maneuver.location[1], lng: st.maneuver.location[0] });

const ROT = { "left": -90, "slight left": -45, "sharp left": -135, "right": 90, "slight right": 45, "sharp right": 135, "straight": 0, "uturn": 180 };

const stepText = (st) => {
  const m = (st && st.maneuver) || {};
  const type = m.type || "";
  const mod = m.modifier || "";
  const road = st && st.name ? st.name : "";
  const onto = road ? " onto " + road : "";
  const rot = ROT[mod] != null ? ROT[mod] : 0;
  if (type === "depart") return { text: road ? "Start on " + road : "Start driving", rot: 0 };
  if (type === "arrive") return { text: "You have arrived" + (mod === "left" || mod === "right" ? ", destination on the " + mod : ""), rot: 0, arrive: true };
  if (type === "turn" || type === "end of road") {
    if (mod === "straight") return { text: "Continue straight" + onto, rot };
    if (mod === "uturn") return { text: "Make a U-turn" + (road ? " on " + road : ""), rot };
    return { text: "Turn " + (mod || "ahead") + onto, rot };
  }
  if (type === "merge") return { text: "Merge" + (mod ? " " + mod : "") + onto, rot };
  if (type === "on ramp" || type === "off ramp") return { text: "Take the ramp" + onto, rot };
  if (type === "fork") return { text: (mod.indexOf("left") >= 0 ? "Keep left" : mod.indexOf("right") >= 0 ? "Keep right" : "Keep straight") + " at the fork" + onto, rot };
  if (type === "roundabout" || type === "rotary") return { text: "At the roundabout, take exit " + (m.exit || "") + onto, rot };
  if (type === "roundabout turn") return { text: "At the roundabout, turn " + (mod || "ahead") + onto, rot };
  if (type === "exit roundabout" || type === "exit rotary") return { text: "Exit the roundabout" + onto, rot };
  return { text: "Continue" + onto, rot };
};

const nearestDistM = (coords, here) => {
  let best = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const d = haversineM(here, { lat: coords[i][1], lng: coords[i][0] });
    if (d < best) best = d;
  }
  return best;
};

const fetchRoute = async (from, to) => {
  const url = ROUTE_URL + "/" + from.lng + "," + from.lat + ";" + to.lng + "," + to.lat + "?overview=full&geometries=geojson&steps=true";
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    const j = await res.json();
    const r = j && j.routes && j.routes[0];
    if (!r || !r.legs || !r.legs[0] || !r.legs[0].steps || !r.legs[0].steps.length) throw new Error("no route");
    return { coords: r.geometry.coordinates, steps: r.legs[0].steps, distanceM: r.distance, durationS: r.duration };
  } finally { clearTimeout(timer); }
};

// Where are we on the route, and how much is left?
const progressOn = (route, here, startIdx) => {
  const steps = route.steps;
  let i = startIdx || 0;
  while (i < steps.length - 2 && haversineM(here, stepLoc(steps[i + 1])) < 30) i++;
  const up = steps[Math.min(i + 1, steps.length - 1)];
  const dNext = haversineM(here, stepLoc(up));
  let remM = dNext, remS = 0;
  for (let j = i + 1; j < steps.length; j++) { remM += steps[j].distance || 0; remS += steps[j].duration || 0; }
  const secPerM = route.distanceM > 0 ? route.durationS / route.distanceM : 0.1;
  remS += dNext * secPerM;
  return { idx: i, up, dNext, remM, remS };
};

export const openNavigation = (dest, dark) => { const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host); const close = () => { root.unmount(); host.remove(); }; root.render(<NavigationScreen dest={dest} dark={dark} onExit={close} />); }; export const __nav = { haversineM, fmtDist, fmtMin, stepText, nearestDistM, progressOn };

const Arrow = ({ rot = 0, size = 40, color = "#fff" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ transform: "rotate(" + rot + "deg)", transition: "transform .2s" }}>
    <path d="M12 3l7 9h-4.5v9h-5v-9H5z" fill={color} />
  </svg>
);

export default function NavigationScreen({ T, dest, onExit, dark: darkProp }) {
  const D = { lat: Number(dest && dest.lat), lng: Number(dest && dest.lng), name: (dest && dest.name) || "Destination" };
  const dark = typeof darkProp === "boolean" ? darkProp : isDarkTheme(T);
  const C = dark
    ? { panel: "#0f172a", text: "#ffffff", sub: "#cbd5e1", muted: "#94a3b8", btn: "#111827", btnBorder: "#2a3040", btnIcon: "#ffffff", good: "#4ade80", warn: "#fde68a" }
    : { panel: "#ffffff", text: "#0f172a", sub: "#334155", muted: "#64748b", btn: "#ffffff", btnBorder: "#e2e8f0", btnIcon: "#0f172a", good: "#15803d", warn: "#92400e" };

  const [route, setRoute] = useState(null);
  const [prog, setProg] = useState(null);
  const [note, setNote] = useState("Finding your location…");
  const [arrived, setArrived] = useState(false);
  const [muted, setMuted] = useState(false);
  const [follow, setFollow] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  const mapEl = useRef(null);
  const mapInst = useRef(null);
  const routeGroup = useRef(null);
  const carMarker = useRef(null);
  const routeRef = useRef(null);
  const idxRef = useRef(0);
  const fetching = useRef(false);
  const lastFetch = useRef(0);
  const offCount = useRef(0);
  const firstFix = useRef(true);
  const followRef = useRef(true);
  const mutedRef = useRef(false);
  const spoken = useRef({});
  const arrivedRef = useRef(false);

  const setFollowBoth = (v) => { followRef.current = v; setFollow(v); };

  const speak = (text) => {
    if (mutedRef.current) return;
    try {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-GB";
      window.speechSynthesis.speak(u);
    } catch (e) {}
  };

  // ── map ──
  useEffect(() => {
    let cancelled = false;
    const loadLeaflet = () => new Promise((resolve) => {
      if (window.L) { resolve(); return; }
      if (!document.getElementById("lcss")) {
        const l = document.createElement("link"); l.id = "lcss"; l.rel = "stylesheet"; l.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.appendChild(l);
      }
      const existing = document.getElementById("ljs");
      if (existing) { existing.addEventListener("load", resolve); return; }
      const s = document.createElement("script"); s.id = "ljs"; s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; s.onload = resolve; document.head.appendChild(s);
    });
    loadLeaflet().then(() => {
      if (cancelled || !mapEl.current || mapInst.current) return;
      const L = window.L;
      const map = L.map(mapEl.current, { attributionControl: false, zoomControl: false, zoomSnap: 0.25 });
      const tiles = L.tileLayer(MAP_TILE_URL, { maxZoom: 19 }).addTo(map);
      if (tiles.getContainer && tiles.getContainer()) tiles.getContainer().style.filter = tileFilterFor(dark);
      L.control.attribution({ position: "bottomleft", prefix: false }).addAttribution("© OpenStreetMap contributors").addTo(map);
      routeGroup.current = L.layerGroup().addTo(map);
      map.setView([D.lat, D.lng], 14);
      L.marker([D.lat, D.lng], {
        icon: L.divIcon({
          className: "",
          html: '<div style="width:34px;height:34px;border-radius:12px;background:' + BLUE + ';border:2px solid ' + BLUE + ';box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">' + boltSvg("#fff").replace('width="18" height="18"', 'width="24" height="24"') + '</div>',
          iconSize: [34, 34], iconAnchor: [17, 17],
        }),
      }).addTo(map);
      map.on("dragstart", () => { followRef.current = false; setFollow(false); });
      mapInst.current = map;
      setTimeout(() => map.invalidateSize(), 200);
      setMapReady(true);
    });
    return () => {
      cancelled = true;
      if (mapInst.current) { mapInst.current.remove(); mapInst.current = null; }
    };
  }, []);

  // follow dark / light mode on the map tiles (same as Nearest Chargers)
  useEffect(() => {
    const L = window.L;
    if (!mapReady || !L || !mapInst.current) return;
    mapInst.current.eachLayer((layer) => {
      if (layer instanceof L.TileLayer && layer.getContainer && layer.getContainer()) layer.getContainer().style.filter = tileFilterFor(dark);
    });
  }, [mapReady, dark]);

  // count the battery used while navigating (shared with trip mode)   useEffect(() => { VehicleLink.startTracking("nav"); return () => VehicleLink.stopTracking("nav"); }, []);    // ── keep the screen awake ──
  useEffect(() => {
    let lock = null;
    const ask = async () => { try { if (navigator.wakeLock && document.visibilityState === "visible") lock = await navigator.wakeLock.request("screen"); } catch (e) {} };
    ask();
    const onVis = () => { if (document.visibilityState === "visible") ask(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      try { if (lock) lock.release(); } catch (e) {}
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    };
  }, []);

  // ── GPS, route, progress ──
  useEffect(() => {
    if (!mapReady) return;
    if (!navigator.geolocation) { setNote("This browser can't share your location."); return; }
    const L = window.L;

    const drawRoute = (r) => {
      routeGroup.current.clearLayers();
      const ll = r.coords.map((c) => [c[1], c[0]]);
      L.polyline(ll, { color: "#ffffff", weight: 11, opacity: 0.95, lineCap: "round", lineJoin: "round" }).addTo(routeGroup.current);
      L.polyline(ll, { color: BLUE, weight: 7, opacity: 1, lineCap: "round", lineJoin: "round" }).addTo(routeGroup.current);
    };

    const moveCar = (here) => {
      const map = mapInst.current;
      if (!map) return;
      const ll = [here.lat, here.lng];
      if (!carMarker.current) {
        carMarker.current = L.marker(ll, {
          icon: L.divIcon({
            className: "",
            html: '<div class="nv-car" style="width:28px;height:28px;border-radius:50%;background:' + BLUE + ';border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center"><svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 2 4 21l8-4 8 4z" fill="#fff"/></svg></div>',
            iconSize: [28, 28], iconAnchor: [14, 14],
          }),
          zIndexOffset: 1000,
        }).addTo(map);
      } else {
        carMarker.current.setLatLng(ll);
      }
      try {
        if (here.heading != null && !Number.isNaN(here.heading)) {
          const el = carMarker.current.getElement();
          const svg = el && el.querySelector("svg");
          if (svg) svg.style.transform = "rotate(" + here.heading + "deg)";
        }
      } catch (e) {}
      if (firstFix.current) { firstFix.current = false; map.setView(ll, 17); }
      else if (followRef.current) map.panTo(ll, { animate: true, duration: 0.8 });
    };

    const progress = (here) => {
      const r = routeRef.current;
      if (!r || arrivedRef.current) return;
      if (haversineM(here, D) < 40) {
        arrivedRef.current = true; setArrived(true); speak("You have arrived."); return;
      }
      const p = progressOn(r, here, idxRef.current);
      idxRef.current = p.idx;
      setProg(p);
      const info = stepText(p.up);
      const key = p.idx;
      if (p.dNext <= 450 && !spoken.current[key + "far"]) { spoken.current[key + "far"] = 1; speak("In " + fmtDist(p.dNext).replace(" m", " meters").replace(" km", " kilometers") + ", " + info.text.charAt(0).toLowerCase() + info.text.slice(1)); }
      if (p.dNext <= 70 && !spoken.current[key + "near"]) { spoken.current[key + "near"] = 1; speak(info.text); }
      const off = nearestDistM(r.coords, here);
      if (off > 80 && (here.acc == null || here.acc < 100)) offCount.current += 1; else offCount.current = 0;
      if (offCount.current >= 3 && !fetching.current && Date.now() - lastFetch.current > 15000) loadRoute(here, true);
    };

    const loadRoute = (here, isReroute) => {
      fetching.current = true;
      lastFetch.current = Date.now();
      setNote(isReroute ? "Rerouting…" : "Finding your route…");
      fetchRoute(here, D).then((r) => {
        routeRef.current = r; idxRef.current = 0; offCount.current = 0; spoken.current = {};
        setRoute(r); setNote("");
        drawRoute(r);
        if (!isReroute) speak("Starting navigation to " + D.name + ".");
        progress(here);
      }).catch(() => {
        setNote(routeRef.current ? "Could not update the route. Check your internet connection." : "Could not get a route. Check your internet connection.");
      }).finally(() => { fetching.current = false; });
    };

    const onPos = (p) => {
      const here = { lat: p.coords.latitude, lng: p.coords.longitude, heading: p.coords.heading, acc: p.coords.accuracy };
      moveCar(here);
      if (!routeRef.current) {
        if (!fetching.current && Date.now() - lastFetch.current > 5000) loadRoute(here, false);
        return;
      }
      progress(here);
    };
    const onErr = (e) => {
      if (e && e.code === 1) setNote("Location is off. Allow location for EcoCharge in your phone settings.");
    };
    const id = navigator.geolocation.watchPosition(onPos, onErr, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [mapReady]);

  const recenter = () => {
    setFollowBoth(true);
    try {
      const m = carMarker.current;
      if (m && mapInst.current) mapInst.current.panTo(m.getLatLng(), { animate: true });
    } catch (e) {}
  };
  const toggleMute = () => {
    const v = !mutedRef.current;
    mutedRef.current = v; setMuted(v);
    if (v) { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {} }
  };

  const info = prog ? stepText(prog.up) : null;
  const eta = prog ? fmtClock(Date.now() + prog.remS * 1000) : "";
  const SIDE = { width: 46, height: 46, borderRadius: "50%", background: C.btn, border: "1px solid " + C.btnBorder, color: C.btnIcon, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, boxShadow: "0 4px 14px rgba(0,0,0,.45)" };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 2000, background: "#0b0f14", fontFamily: "inherit" }}>
      <div ref={mapEl} style={{ position: "absolute", inset: 0 }} />

      {/* top: next turn */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, padding: "calc(12px + env(safe-area-inset-top, 0px)) 12px 0", zIndex: 1100, pointerEvents: "none" }}>
        <div style={{ background: arrived ? "#15803d" : C.panel, color: arrived ? "#fff" : C.text, borderRadius: 20, padding: "14px 16px", display: "flex", alignItems: "center", gap: 14, boxShadow: "0 8px 24px rgba(0,0,0,.5)" }}>
          {arrived
            ? <svg width="40" height="40" viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" fill="#fff" /></svg>
            : <div style={{ width: 52, height: 52, borderRadius: 14, background: BLUE, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Arrow rot={info ? info.rot : 0} size={34} /></div>}
          <div style={{ minWidth: 0 }}>
            {arrived ? (
              <div style={{ fontWeight: 900, fontSize: 20 }}>You have arrived</div>
            ) : info ? (
              <>
                <div style={{ fontWeight: 900, fontSize: 26, lineHeight: 1.1 }}>{fmtDist(prog.dNext)}</div>
                <div style={{ fontSize: 14, color: C.sub, marginTop: 3, lineHeight: 1.25 }}>{info.text}</div>
              </>
            ) : (
              <div style={{ fontSize: 15, color: C.sub }}>{note || "Getting ready…"}</div>
            )}
          </div>
        </div>
        {note && info && !arrived && (
          <div style={{ marginTop: 8, display: "inline-block", background: C.panel, color: C.warn, borderRadius: 14, padding: "7px 12px", fontSize: 12, fontWeight: 700 }}>{note}</div>
        )}
      </div>

      {/* side buttons */}
      <div style={{ position: "absolute", right: 12, top: "calc(120px + env(safe-area-inset-top, 0px))", zIndex: 1100, display: "flex", flexDirection: "column", gap: 10 }}>
        <button onClick={toggleMute} aria-label={muted ? "Turn voice on" : "Turn voice off"} style={SIDE}>
          {muted
            ? <svg width="22" height="22" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9zM16.5 12l2.5-2.5-1.4-1.4-2.5 2.5-2.5-2.5-1.4 1.4 2.5 2.5-2.5 2.5 1.4 1.4 2.5-2.5 2.5 2.5 1.4-1.4z" fill={C.btnIcon} /></svg>
            : <svg width="22" height="22" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z" fill={C.btnIcon} /></svg>}
        </button>
        {!follow && (
          <button onClick={recenter} aria-label="Re-center on my car" style={{ ...SIDE, background: BLUE, border: "none" }}>
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.9 3A9 9 0 0 0 13 3.1V1h-2v2.1A9 9 0 0 0 3.1 11H1v2h2.1A9 9 0 0 0 11 20.9V23h2v-2.1A9 9 0 0 0 20.9 13H23v-2z" fill="#fff" /></svg>
          </button>
        )}
      </div>

      {/* bottom: trip summary + end */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "0 12px calc(14px + env(safe-area-inset-bottom, 0px))", zIndex: 1100 }}>
        <div style={{ background: C.panel, color: C.text, borderRadius: 22, padding: "14px 16px", display: "flex", alignItems: "center", gap: 14, boxShadow: "0 -4px 24px rgba(0,0,0,.45)" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {prog && !arrived ? (
              <div style={{ display: "flex", gap: 18, alignItems: "baseline", flexWrap: "wrap" }}>
                <div style={{ fontWeight: 900, fontSize: 22, color: C.good }}>{fmtMin(prog.remS)}</div>
                <div style={{ fontSize: 14, color: C.sub, fontWeight: 700 }}>{fmtDist(prog.remM)}</div>
                <div style={{ fontSize: 14, color: C.muted }}>Arrive {eta}</div>
              </div>
            ) : (
              <div style={{ fontSize: 14, color: C.sub }}>{arrived ? "You are at your destination" : "Starting…"}</div>
            )}
            <div style={{ fontSize: 12, color: C.muted, marginTop: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>To {D.name}</div>
          </div>
          <button onClick={() => onExit && onExit()} style={{ background: arrived ? "#15803d" : "#dc2626", color: "#fff", border: "none", borderRadius: 28, padding: "13px 22px", fontWeight: 800, fontSize: 14, cursor: "pointer", flexShrink: 0 }}>
            {arrived ? "Done" : "End"}
          </button>
        </div>
      </div>
    </div>
  );
}
