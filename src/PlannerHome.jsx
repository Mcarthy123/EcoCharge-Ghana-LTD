// ============================================================
// EcoCharge Ghana — AI Planner Home
// The first screen of the AI Route Planner: greeting, the driver's vehicle,
// battery, a "Find closest charging stations" card with a small map, and
// quick actions. Modelled on the reference video's home screen.
//
// V5: the vehicle photo now covers the whole header, and the screen follows
// the app's dark / light mode (pass the app theme in as the T prop).
//
// HONESTY NOTES:
// - Battery is the level the driver set themselves (no EV in this app reports
//   its battery over a network yet). The card says so.
// - Range = the vehicle's saved range x the battery level. If the vehicle has no
//   saved range, no range is shown.
// - Wallet balance and the nearest charger are real; nothing here is invented.
// - Vehicle controls (doors, climate) and weather from the reference video are
//   not included: this app has no way to read or control a car.
// ============================================================
import { useState, useEffect, useRef, useMemo } from "react"; import * as VehicleLink from "./VehicleLink.js";

const BLUE = "#2563eb";
const INK = "#0f172a";
const BATTERY_KEY = "eco_ai_battery_state";

const MAP_TILE_URL = (import.meta.env && import.meta.env.VITE_MAP_TILE_URL) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const LIGHT_TILE_FILTER = "grayscale(1) contrast(0.74) brightness(1.2)";
const DARK_TILE_FILTER = "invert(1) hue-rotate(180deg) grayscale(0.6) brightness(0.82) contrast(0.95)";
const tileFilterFor = (dark) => ((import.meta.env && import.meta.env.VITE_MAP_TILE_URL) ? "none" : (dark ? DARK_TILE_FILTER : LIGHT_TILE_FILTER));

// ── THEME: follows the app's dark / light mode (T is the app's theme object) ──
const lumaOf = (hex) => {
  const c = String(hex || "").replace("#", "");
  if (c.length !== 6) return null;
  const n = parseInt(c, 16);
  if (Number.isNaN(n)) return null;
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
};
const detectDark = (T) => {
  const fromTheme = lumaOf(T && T.bg);
  if (fromTheme != null) return fromTheme < 110;
  // no theme passed in: look at the colour of the page behind this screen
  try {
    const m = String(getComputedStyle(document.body).backgroundColor).match(/\d+/g);
    if (m && m.length >= 3) return (+m[0] * 0.299 + +m[1] * 0.587 + +m[2] * 0.114) < 110;
  } catch (e) {}
  return false;
};
const makePalette = (dark) => dark
  ? { dark: true, page: "#0B0F14", card: "#111827", cardShadow: "0 6px 22px rgba(0,0,0,0.45)", text: "#ffffff", muted: "#9ca3af", subtle: "#6b7280", track: "#2a3040", border: "#222632", chip: "#1a1f2a", iconBg: "rgba(37,99,235,0.22)", sheetBg: "#111827", nav: "#111827", navIdle: "#6b7280", blueText: "#60a5fa" }
  : { dark: false, page: "#f1f5f9", card: "#ffffff", cardShadow: "0 6px 22px rgba(15,23,42,0.08)", text: INK, muted: "#64748b", subtle: "#94a3b8", track: "#e2e8f0", border: "#e2e8f0", chip: "#f1f5f9", iconBg: `${BLUE}14`, sheetBg: "#ffffff", nav: "#ffffff", navIdle: "#94a3b8", blueText: BLUE };

const toRad = (d) => (d * Math.PI) / 180;
const haversine = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
const fmtKm = (km) => {
  if (km == null || !Number.isFinite(km)) return "—";
  if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
};
const fmtMin = (min) => {
  if (min == null || !Number.isFinite(min)) return "";
  if (min < 60) return `${Math.max(1, Math.round(min))} min`;
  return `${Math.floor(min / 60)}h ${Math.round(min % 60)}m`;
};
const timeAgo = (ts) => {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

const GEO_MAX_ACCURACY_M = 100;
const GEO_SMOOTH_COUNT = 4;
const GEO_MIN_MOVE_M = 30;
const createLocationFilter = () => {
  let recent = [];
  let shown = null;
  return (raw) => {
    const acc = raw.acc != null && raw.acc > 0 ? raw.acc : 50;
    if (shown && acc > GEO_MAX_ACCURACY_M) return shown;
    recent = [...recent.slice(-(GEO_SMOOTH_COUNT - 1)), { lat: raw.lat, lng: raw.lng, acc }];
    let wSum = 0, lat = 0, lng = 0;
    for (const r of recent) {
      const w = 1 / (Math.max(r.acc, 5) ** 2);
      wSum += w; lat += r.lat * w; lng += r.lng * w;
    }
    const avg = { lat: lat / wSum, lng: lng / wSum, acc };
    const movedM = shown ? haversine(shown.lat, shown.lng, avg.lat, avg.lng) * 1000 : Infinity;
    if (movedM >= Math.max(GEO_MIN_MOVE_M, Math.min(acc, 60))) shown = avg;
    return shown;
  };
};

const loadLeaflet = () => new Promise((resolve) => {
  if (window.L) { resolve(); return; }
  if (!document.getElementById("lcss")) {
    const l = document.createElement("link"); l.id = "lcss"; l.rel = "stylesheet"; l.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.appendChild(l);
  }
  const existing = document.getElementById("ljs");
  if (existing) { existing.addEventListener("load", resolve); return; }
  const s = document.createElement("script"); s.id = "ljs"; s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; s.onload = resolve; document.head.appendChild(s);
});

const getRoute = async (from, to) => {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=false`;
  const res = await fetch(url);
  const data = await res.json();
  if (!data?.routes?.length) throw new Error("No route");
  const r = data.routes[0];
  return { coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]), distanceKm: r.distance / 1000, durationMin: r.duration / 60 };
};

// EV charging station icon: pedestal with a screen and a bolt, and a hose ending in a plug.
const boltSvg = (fill) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="10" height="16" rx="2"/><rect x="6.3" y="5.4" width="5.4" height="4" rx="0.8" fill="${fill}" fill-opacity="0.28" stroke="none"/><path d="M9.6 11.3 8.6 14h1.6l-.6 2.6 2-3.1h-1.6z" fill="${fill}" stroke="none"/><path d="M2.5 21h13"/><path d="M14 9h2.2a2 2 0 0 1 2 2v5.3a1.6 1.6 0 0 0 3.2 0V9.2"/><rect x="20" y="5.6" width="2.8" height="3.6" rx="0.8" fill="${fill}" stroke="none"/></svg>`;
const carSvg = `<svg width="44" height="22" viewBox="0 0 44 22"><ellipse cx="22" cy="20" rx="18" ry="2" fill="rgba(0,0,0,0.25)"/><path d="M3 15c0-3 1-4 4-5l5-4c1-1 3-2 5-2h8c3 0 5 1 7 3l5 2c3 1 4 2 4 5v2c0 1-1 2-2 2H5c-1 0-2-1-2-2z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/><path d="M14 9l4-3h6c2 0 3 1 5 3z" fill="#334155"/><circle cx="12" cy="18" r="3" fill="#1e293b"/><circle cx="32" cy="18" r="3" fill="#1e293b"/></svg>`;

const heroCar = `<svg viewBox="0 0 320 120" width="100%" height="100%" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="hcBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8fafc"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient></defs>
  <ellipse cx="160" cy="108" rx="132" ry="7" fill="rgba(0,0,0,0.35)"/>
  <path d="M22 84c0-12 4-18 16-22l36-12c10-9 22-15 38-17h62c20 0 36 8 52 22l32 8c14 4 22 10 22 22v12c0 5-4 9-9 9H31c-5 0-9-4-9-9z" fill="url(#hcBody)" stroke="#94a3b8" stroke-width="1.5"/>
  <path d="M100 48c8-7 17-11 28-12h56c14 0 27 6 40 17l-6 3H100z" fill="#1e293b" opacity="0.92"/>
  <path d="M158 36v17" stroke="#94a3b8" stroke-width="1.5"/>
  <rect x="268" y="74" width="26" height="6" rx="3" fill="#fde68a"/>
  <circle cx="86" cy="96" r="17" fill="#0f172a"/><circle cx="86" cy="96" r="8" fill="#94a3b8"/>
  <circle cx="236" cy="96" r="17" fill="#0f172a"/><circle cx="236" cy="96" r="8" fill="#94a3b8"/>
  <path d="M148 66l-8 14h7l-3 11 13-17h-8z" fill="#2563eb"/>
</svg>`;

const loadBattery = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(BATTERY_KEY) || "null");
    if (raw && typeof raw.pct === "number") return { pct: raw.pct, updatedAt: raw.updatedAt || null };
  } catch (e) {}
  return { pct: 70, updatedAt: null };
};
const saveBattery = (pct) => {
  const state = { pct, updatedAt: Date.now() };
  try { localStorage.setItem(BATTERY_KEY, JSON.stringify(state)); } catch (e) {}
  return state;
};

function BatterySheet({ current, onClose, onSave, P }) {
  const [pct, setPct] = useState(current);
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 5000, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: P.sheetBg, borderRadius: "24px 24px 0 0", padding: "22px 20px calc(28px + env(safe-area-inset-bottom, 0px))", width: "100%", maxWidth: 480, color: P.text }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontWeight: 800, fontSize: 17 }}>Battery level</div>
          <button onClick={onClose} style={{ background: P.chip, border: "none", borderRadius: 20, padding: "6px 14px", fontWeight: 700, cursor: "pointer", color: P.text }}>Close</button>
        </div>
        <div style={{ textAlign: "center", fontWeight: 900, fontSize: 44, color: P.blueText, margin: "8px 0 14px" }}>{pct}%</div>
        <input type="range" min={0} max={100} value={pct} onChange={(e) => setPct(parseInt(e.target.value))} style={{ width: "100%", accentColor: BLUE, marginBottom: 18 }} />
        <button onClick={() => onSave(pct)} style={{ width: "100%", background: BLUE, color: "#fff", border: "none", borderRadius: 30, padding: "15px", fontSize: 15, fontWeight: 800, cursor: "pointer" }}>Save</button>
        <div style={{ fontSize: 11, color: P.muted, textAlign: "center", marginTop: 10 }}>Enter what your car's dashboard shows. EcoCharge can't read it from the car yet.</div>
      </div>
    </div>
  );
}

export default function PlannerHome({ T, go, user, getToken, SUPABASE_URL, SUPABASE_ANON, onFindChargers, onPlanTrip, onAssistant }) {
  const dark = detectDark(T);
  const P = makePalette(dark);

  const rget = async (path) => {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${(getToken && getToken()) || SUPABASE_ANON}` } });
      return r.ok ? await r.json() : null;
    } catch (e) { return null; }
  };

  const [pos, setPos] = useState(null);
  const [stations, setStations] = useState(null);
  const [vehicle, setVehicle] = useState(null);
  const [walletPesewas, setWalletPesewas] = useState(null);
  const [route, setRoute] = useState(null);
  const [battery, setBattery] = useState(loadBattery());
  const [showBattery, setShowBattery] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const mapEl = useRef(null);
  const mapInst = useRef(null);
  const layer = useRef(null);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = String(user?.name || user?.full_name || user?.email?.split("@")[0] || "").trim().split(/\s+/)[0];

  // location
  useEffect(() => {
    if (!navigator.geolocation) return;
    const smooth = createLocationFilter();
    const ok = (p) => {
      const s = smooth({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
      if (s) setPos((prev) => (prev && prev.lat === s.lat && prev.lng === s.lng ? prev : { lat: s.lat, lng: s.lng }));
    };
    navigator.geolocation.getCurrentPosition(ok, () => {}, { enableHighAccuracy: true, timeout: 10000 });
    const id = navigator.geolocation.watchPosition(ok, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // stations, vehicle, wallet
  useEffect(() => {
    let off = false;
    rget("stations?select=id,name,lat,lng,city,open,bays").then((rows) => {
      if (off) return;
      setStations((Array.isArray(rows) ? rows : []).map((s) => ({ ...s, lat: Number(s.lat), lng: Number(s.lng) })).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)));
    });
    if (user?.id) {
      rget(`user_vehicles?user_id=eq.${user.id}&order=created_at.asc`).then((v) => {
        if (off || !Array.isArray(v) || !v.length) return;
        setVehicle(v.find((x) => x.is_default) || v[0]);
      });
      rget(`wallets?user_id=eq.${user.id}&select=balance_pesewas`).then((w) => {
        if (!off && Array.isArray(w) && w[0]) setWalletPesewas(w[0].balance_pesewas);
      });
    }
    return () => { off = true; };
  }, []);

  useEffect(() => { setImgFailed(false); }, [vehicle?.image_url]); useEffect(() => { if (vehicle) VehicleLink.setVehicle(vehicle); }, [vehicle]);

  const nearbyList = useMemo(() => {
    if (!pos || !stations || !stations.length) return [];
    return stations
      .map((s) => ({ ...s, distanceKm: haversine(pos.lat, pos.lng, s.lat, s.lng) }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 3);
  }, [pos, stations]);

  const nearest = useMemo(() => {
    if (!pos || !stations || !stations.length) return null;
    return stations
      .map((s) => ({ ...s, distanceKm: haversine(pos.lat, pos.lng, s.lat, s.lng) }))
      .sort((a, b) => a.distanceKm - b.distanceKm)[0];
  }, [pos, stations]);

  // road route to the nearest station (for the small map)
  useEffect(() => {
    if (!pos || !nearest) return;
    let off = false;
    getRoute(pos, { lat: nearest.lat, lng: nearest.lng }).then((r) => { if (!off) setRoute(r); }).catch(() => {});
    return () => { off = true; };
  }, [nearest?.id, !!pos]);

  // small, non-interactive map
  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then(() => {
      if (cancelled || !mapEl.current || mapInst.current) return;
      const L = window.L;
      const map = L.map(mapEl.current, { attributionControl: false, zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false, tap: false, zoomSnap: 0.25 });
      const tiles = L.tileLayer(MAP_TILE_URL, { maxZoom: 19 }).addTo(map);
      if (tiles.getContainer && tiles.getContainer()) tiles.getContainer().style.filter = tileFilterFor(detectDark(T));
      layer.current = L.layerGroup().addTo(map);
      map.setView([7.95, -1.03], 6);
      mapInst.current = map;
      setTimeout(() => map.invalidateSize(), 200);
      setMapReady(true);
    });
    return () => { cancelled = true; if (mapInst.current) { mapInst.current.remove(); mapInst.current = null; } };
  }, []);

  // follow dark / light mode on the map tiles
  useEffect(() => {
    const L = window.L;
    if (!mapReady || !L || !mapInst.current) return;
    mapInst.current.eachLayer((l) => {
      if (l instanceof L.TileLayer && l.getContainer && l.getContainer()) l.getContainer().style.filter = tileFilterFor(dark);
    });
  }, [mapReady, dark]);

  useEffect(() => {
    if (!mapReady) return;
    const L = window.L, map = mapInst.current;
    layer.current.clearLayers();
    if (route) {
      L.polyline(route.coords, { color: "#fff", weight: 8, opacity: 1, lineCap: "round", lineJoin: "round" }).addTo(layer.current);
      L.polyline(route.coords, { color: BLUE, weight: 4, opacity: 1, lineCap: "round", lineJoin: "round" }).addTo(layer.current);
    }
    const pts = [];
    if (pos) {
      pts.push([pos.lat, pos.lng]);
      L.marker([pos.lat, pos.lng], { icon: L.divIcon({ html: carSvg, className: "", iconSize: [44, 22], iconAnchor: [22, 11] }), interactive: false }).addTo(layer.current);
    }
    if (nearest) {
      pts.push([nearest.lat, nearest.lng]);
      L.marker([nearest.lat, nearest.lng], { icon: L.divIcon({ html: `<div style="width:34px;height:34px;border-radius:12px;background:${BLUE};border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">${boltSvg("#fff").replace('width="18" height="18"', 'width="22" height="22"')}</div>`, className: "", iconSize: [34, 34], iconAnchor: [17, 17] }), interactive: false }).addTo(layer.current);
    }
    map.invalidateSize();
    if (route) map.fitBounds(L.latLngBounds(route.coords), { padding: [26, 26] });
    else if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 15 });
    else if (pts.length === 1) map.setView(pts[0], 14);
  }, [mapReady, route, pos?.lat, pos?.lng, nearest?.id]);

  const stale = !!battery.updatedAt && Date.now() - battery.updatedAt > 24 * 3600 * 1000;
  const rangeKm = vehicle?.estimated_range ? Math.round(Number(vehicle.estimated_range) * battery.pct / 100) : null;
  const barColor = battery.pct <= 15 ? "#dc2626" : battery.pct <= 35 ? "#f59e0b" : "#16a34a";
  const vehicleName = vehicle ? [vehicle.manufacturer, vehicle.model].filter(Boolean).join(" ") || vehicle.nickname : "";
  const hasPhoto = !!(vehicle?.image_url) && !imgFailed;

  const card = { background: P.card, borderRadius: 22, boxShadow: P.cardShadow };
  const quick = [
    { label: "Reserve", icon: "fa-calendar-check", action: () => go("reservations") },
    { label: "Plan a trip", icon: "fa-route", action: onPlanTrip },
    { label: "AI assistant", icon: "fa-robot", action: onAssistant },
    { label: "My vehicles", icon: "fa-car-side", action: () => go("myvehicles") },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: P.page, color: P.text, fontFamily: "inherit" }}>
      {showBattery && <BatterySheet P={P} current={battery.pct} onClose={() => setShowBattery(false)} onSave={(p) => { setBattery(saveBattery(p)); setShowBattery(false); }} />}

      <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", paddingBottom: 96 }}>
        {/* HEADER: the vehicle photo covers all of it */}
        <div style={{ background: `linear-gradient(160deg, ${INK}, #1e293b)`, color: "#fff", padding: "calc(16px + env(safe-area-inset-top, 0px)) 20px 74px", position: "relative", minHeight: 400, overflow: "hidden" }}>
          {hasPhoto && (
            <>
              <img src={vehicle.image_url} alt="" onError={() => setImgFailed(true)}
                style={{ position: "absolute", left: 0, top: "calc(165px + env(safe-area-inset-top, 0px))", width: "100%", height: "calc(100% - 165px - env(safe-area-inset-top, 0px))", objectFit: "cover", objectPosition: "center 55%", maskImage: "linear-gradient(180deg, transparent, #000 30%)", WebkitMaskImage: "linear-gradient(180deg, transparent, #000 30%)" }} />
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(2,6,23,0.62) 0%, rgba(2,6,23,0.18) 42%, rgba(2,6,23,0.78) 100%)" }} />
            </>
          )}
          {!hasPhoto && (
            <div style={{ position: "absolute", right: -10, bottom: 54, width: "56%", height: 130, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
              <div style={{ width: "100%", height: "100%" }} dangerouslySetInnerHTML={{ __html: heroCar }} />
            </div>
          )}
          <div style={{ position: "relative" }}>
            <button onClick={() => go("home")} aria-label="Back" style={{ background: "rgba(255,255,255,0.16)", border: "none", color: "#fff", borderRadius: 20, padding: "8px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}>← Home</button>
            <div style={{ marginTop: 18, maxWidth: hasPhoto ? "85%" : "62%" }}>
              <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.2, textShadow: hasPhoto ? "0 2px 10px rgba(0,0,0,0.45)" : "none" }}>{greeting}{firstName ? "," : ""}</div>
              {firstName && <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.2, textShadow: hasPhoto ? "0 2px 10px rgba(0,0,0,0.45)" : "none" }}>{firstName}</div>}
              {vehicleName && <div style={{ fontSize: 12, color: hasPhoto ? "#e2e8f0" : "#94a3b8", marginTop: 8, textShadow: hasPhoto ? "0 1px 6px rgba(0,0,0,0.5)" : "none" }}>{vehicleName}</div>}
              {!vehicle && (
                <button onClick={() => go("myvehicles")} style={{ marginTop: 12, background: BLUE, color: "#fff", border: "none", borderRadius: 20, padding: "9px 16px", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>
                  Add your vehicle
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginTop: -44, padding: "0 16px", position: "relative" }}>
          <div style={{ display: "flex", gap: 12, marginBottom: 12 }}>
            <div style={{ ...card, flex: 1.15, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <div style={{ fontWeight: 800, fontSize: 14 }}>Battery</div>
                <button onClick={() => setShowBattery(true)} style={{ background: P.iconBg, color: P.blueText, border: "none", borderRadius: 14, padding: "5px 11px", fontSize: 11, fontWeight: 800, cursor: "pointer" }}>Update</button>
              </div>
              <div style={{ fontSize: 10, color: stale ? "#d97706" : P.subtle, fontWeight: stale ? 700 : 400, marginTop: 6, lineHeight: 1.4 }}>{battery.updatedAt ? (stale ? `Last set ${timeAgo(battery.updatedAt)}. Please update` : `Set by you ${timeAgo(battery.updatedAt)}`) : "Not set yet"}</div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 12, marginTop: 14 }}>
                <div style={{ width: 34, height: 88, borderRadius: 10, background: P.track, position: "relative", overflow: "hidden", flexShrink: 0 }}>
                  <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${battery.pct}%`, background: barColor, transition: "height .4s ease" }} />
                </div>
                <div>
                  <div style={{ fontWeight: 900, fontSize: 30, lineHeight: 1 }}>{battery.pct}<span style={{ fontSize: 16 }}>%</span></div>
                  <div style={{ fontSize: 11, color: P.muted, marginTop: 6 }}>{rangeKm != null ? `≈ ${rangeKm} km range${stale ? " (may be out of date)" : ""}` : "Range needs a saved vehicle"}</div>
                </div>
              </div>
            </div>

            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ ...card, padding: 14, flex: 1 }}>
                <div style={{ fontSize: 11, color: P.muted }}>Wallet</div>
                <div style={{ fontWeight: 800, fontSize: 20, marginTop: 6 }}>{walletPesewas != null ? `GH₵${(walletPesewas / 100).toFixed(2)}` : "—"}</div>
              </div>
              <div style={{ ...card, padding: 14, flex: 1 }}>
                <div style={{ fontSize: 11, color: P.muted }}>Nearest charger</div>
                <div style={{ fontWeight: 800, fontSize: 20, marginTop: 6 }}>{nearest ? fmtKm(route ? route.distanceKm : nearest.distanceKm) : "—"}</div>
              </div>
            </div>
          </div>

          <div style={{ ...card, padding: 0, overflow: "hidden", marginBottom: 18, display: "flex", minHeight: 150 }}>
            <div style={{ flex: 1.1, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 17, lineHeight: 1.25 }}>Find closest charging stations</div>
                <div style={{ fontSize: 11, color: P.muted, marginTop: 6, lineHeight: 1.5 }}>
                  {nearest ? `${nearest.name}${route ? ` · ${fmtMin(route.durationMin)} drive` : ""}` : pos ? "Looking for stations…" : "Turn on location to see chargers near you."}
                </div>
              </div>
              <button onClick={onFindChargers} style={{ background: BLUE, color: "#fff", border: "none", borderRadius: 30, padding: "12px 18px", fontSize: 14, fontWeight: 800, cursor: "pointer", alignSelf: "flex-start", marginTop: 12 }}>Get Directions</button>
            </div>
            <div onClick={onFindChargers} style={{ flex: 1, position: "relative", minWidth: 130, cursor: "pointer" }}>
              <div ref={mapEl} style={{ position: "absolute", inset: 0 }} />
              {nearest && (route || nearest.distanceKm != null) && (
                <div style={{ position: "absolute", top: 8, right: 8, zIndex: 1000, background: P.card, color: P.text, borderRadius: 12, padding: "4px 9px", fontSize: 10, fontWeight: 800, boxShadow: "0 3px 10px rgba(0,0,0,0.2)" }}>
                  {route ? `${fmtMin(route.durationMin)} · ${fmtKm(route.distanceKm)}` : fmtKm(nearest.distanceKm)}
                </div>
              )}
            </div>
          </div>

          <div style={{ fontWeight: 800, fontSize: 16, margin: "0 2px 10px" }}>Quick actions</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
            {quick.map((q) => (
              <button key={q.label} onClick={q.action} style={{ ...card, border: "none", padding: "16px 4px 12px", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, color: P.text, fontFamily: "inherit" }}>
                <span style={{ width: 40, height: 40, borderRadius: 14, background: P.iconBg, color: P.blueText, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>
                  <i className={`fas ${q.icon}`} />
                </span>
                <span style={{ fontSize: 11, fontWeight: 700 }}>{q.label}</span>
              </button>
            ))}
          </div>

          {nearbyList.length > 0 && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "22px 2px 10px" }}>
                <div style={{ fontWeight: 800, fontSize: 16 }}>Chargers near you</div>
                <button onClick={onFindChargers} style={{ background: "none", border: "none", color: P.blueText, fontWeight: 800, fontSize: 12, cursor: "pointer" }}>See all</button>
              </div>
              {nearbyList.map((st) => (
                <div key={st.id} onClick={onFindChargers} style={{ ...card, padding: "12px 14px", marginBottom: 10, display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}>
                  <div style={{ width: 40, height: 40, borderRadius: 13, background: BLUE, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: boltSvg("#fff") }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{st.name}</div>
                    <div style={{ fontSize: 11, color: P.muted, marginTop: 2 }}>{st.city || "Ghana"}</div>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 13, color: P.blueText }}>{fmtKm(st.distanceKm)}</div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, display: "flex", justifyContent: "space-around", padding: "10px 0 calc(10px + env(safe-area-inset-bottom, 0px))", borderTop: `1px solid ${P.border}`, background: P.nav, zIndex: 50 }}>
        {[
          { label: "Home", icon: "fa-home", action: () => go("home") },
          { label: "Stations", icon: "fa-map-marker-alt", action: () => go("map") },
          { label: "AI Planner", icon: "fa-route", action: () => {}, active: true },
          { label: "Bookings", icon: "fa-calendar-alt", action: () => go("reservations") },
          { label: "Account", icon: "fa-user", action: () => go("profile") },
        ].map((item) => (
          <button key={item.label} onClick={item.action} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, fontFamily: "inherit", minWidth: 56 }}>
            <i className={`fas ${item.icon}`} style={{ fontSize: 18, color: item.active ? P.blueText : P.navIdle }} />
            <span style={{ fontSize: 10, fontWeight: item.active ? 700 : 500, color: item.active ? P.blueText : P.navIdle }}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
