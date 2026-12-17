// src/PlannerMapInput.jsx
// Map-first "Plan a trip" screen (replaces the old full-page form).
// The map fills the screen. A floating card holds From and Destination (like Google Maps).
// A bottom sheet holds the car, battery and route preference, and the Plan button.
// All planning logic stays in TripPlannerFlow (AIRoutePlanner.jsx); this file is the screen only.
import { useState, useEffect, useRef } from "react";

const BLUE = "#2563eb";
const MAP_TILE_URL = (import.meta.env && import.meta.env.VITE_MAP_TILE_URL) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const LIGHT_TILE_FILTER = "grayscale(1) contrast(0.74) brightness(1.2)";
const DARK_TILE_FILTER = "invert(1) hue-rotate(180deg) grayscale(0.6) brightness(0.82) contrast(0.95)";
const tileFilterFor = (dark) => ((import.meta.env && import.meta.env.VITE_MAP_TILE_URL) ? "none" : (dark ? DARK_TILE_FILTER : LIGHT_TILE_FILTER));
const ROUTE_URL = "https://router.project-osrm.org/route/v1/driving";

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

// same charger pin as Nearest Chargers
const boltSvg = (fill) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="10" height="16" rx="2"/><rect x="6.3" y="5.4" width="5.4" height="4" rx="0.8" fill="${fill}" fill-opacity="0.28" stroke="none"/><path d="M9.6 11.3 8.6 14h1.6l-.6 2.6 2-3.1h-1.6z" fill="${fill}" stroke="none"/><path d="M2.5 21h13"/><path d="M14 9h2.2a2 2 0 0 1 2 2v5.3a1.6 1.6 0 0 0 3.2 0V9.2"/><rect x="20" y="5.6" width="2.8" height="3.6" rx="0.8" fill="${fill}" stroke="none"/></svg>`;

const fmtKm = (km) => (km < 10 ? km.toFixed(1) : Math.round(km)) + " km";
const fmtDur = (s) => {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min";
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

const PREFS = ["Fastest", "Cheapest", "Least Charging Stops", "Eco-Friendly"];

export default function PlannerMapInput({
  T, go, onBack, stations, fromPlace, setFromPlace, toPlace, setToPlace, useMyLocation,
  vehicles, selectedVehicle, setSelectedVehicle, batteryPct, setBatteryPct, preference, setPreference,
  error, planJourney, SearchInput,
}) {
  const dark = isDarkTheme(T);
  const mapEl = useRef(null);
  const mapInst = useRef(null);
  const layers = useRef({ stations: null, trip: null, route: null });
  const [mapReady, setMapReady] = useState(false);
  const [preview, setPreview] = useState(null); // { km, sec }
  const [fetchingPreview, setFetchingPreview] = useState(false);

  // start from the driver's location, like a map app does
  const askedLoc = useRef(false);
  useEffect(() => {
    if (!askedLoc.current && !fromPlace && useMyLocation) { askedLoc.current = true; useMyLocation(); }
  }, []);

  // map
  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then(() => {
      if (cancelled || !mapEl.current || mapInst.current) return;
      const L = window.L;
      const map = L.map(mapEl.current, { attributionControl: false, zoomControl: false, zoomSnap: 0.25 });
      L.tileLayer(MAP_TILE_URL, { maxZoom: 19 }).addTo(map);
      map.setView([7.9465, -1.0232], 7); // Ghana
      layers.current.stations = L.layerGroup().addTo(map);
      layers.current.route = L.layerGroup().addTo(map);
      layers.current.trip = L.layerGroup().addTo(map);
      mapInst.current = map;
      setTimeout(() => map.invalidateSize(), 200);
      setMapReady(true);
    });
    return () => { cancelled = true; if (mapInst.current) { mapInst.current.remove(); mapInst.current = null; } };
  }, []);

  // dark / light tiles
  useEffect(() => {
    const L = window.L;
    if (!mapReady || !L || !mapInst.current) return;
    mapInst.current.eachLayer((layer) => {
      if (layer instanceof L.TileLayer && layer.getContainer && layer.getContainer()) layer.getContainer().style.filter = tileFilterFor(dark);
    });
  }, [mapReady, dark]);

  // charger pins
  useEffect(() => {
    const L = window.L;
    if (!mapReady || !L || !layers.current.stations) return;
    layers.current.stations.clearLayers();
    (stations || []).forEach((s) => {
      const lat = Number(s.lat), lng = Number(s.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      L.marker([lat, lng], {
        icon: L.divIcon({
          className: "",
          html: '<div style="width:30px;height:30px;border-radius:10px;background:#fff;border:2px solid ' + BLUE + ';box-shadow:0 3px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center">' + boltSvg(BLUE) + "</div>",
          iconSize: [30, 30], iconAnchor: [15, 15],
        }),
      }).addTo(layers.current.stations);
    });
  }, [mapReady, stations]);

  // start / end markers and a quick route preview
  const lastKey = useRef("");
  useEffect(() => {
    const L = window.L;
    if (!mapReady || !L || !layers.current.trip) return;
    const g = layers.current.trip;
    g.clearLayers();
    const map = mapInst.current;
    const hasFrom = fromPlace && Number.isFinite(Number(fromPlace.lat));
    const hasTo = toPlace && Number.isFinite(Number(toPlace.lat));
    if (hasFrom) {
      L.marker([fromPlace.lat, fromPlace.lng], { icon: L.divIcon({ className: "", html: '<div style="width:18px;height:18px;border-radius:50%;background:' + BLUE + ';border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(g);
    }
    if (hasTo) {
      L.marker([toPlace.lat, toPlace.lng], { icon: L.divIcon({ className: "", html: '<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:#ef4444;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center"><div style="width:10px;height:10px;border-radius:50%;background:#fff;transform:rotate(45deg)"></div></div>', iconSize: [30, 30], iconAnchor: [15, 30] }) }).addTo(g);
    }
    const key = (hasFrom ? fromPlace.lat + "," + fromPlace.lng : "") + "|" + (hasTo ? toPlace.lat + "," + toPlace.lng : "");
    if (key === lastKey.current) return;
    lastKey.current = key;
    layers.current.route.clearLayers();
    setPreview(null);
    if (hasFrom && !hasTo) { map.setView([fromPlace.lat, fromPlace.lng], 13); return; }
    if (!hasFrom && hasTo) { map.setView([toPlace.lat, toPlace.lng], 12); return; }
    if (hasFrom && hasTo) {
      let off = false;
      setFetchingPreview(true);
      fetch(ROUTE_URL + "/" + fromPlace.lng + "," + fromPlace.lat + ";" + toPlace.lng + "," + toPlace.lat + "?overview=full&geometries=geojson")
        .then((r) => r.json())
        .then((j) => {
          if (off || !j || !j.routes || !j.routes[0] || !mapInst.current) return;
          const r = j.routes[0];
          const ll = r.geometry.coordinates.map((c) => [c[1], c[0]]);
          L.polyline(ll, { color: "#ffffff", weight: 10, opacity: 0.95, lineCap: "round", lineJoin: "round" }).addTo(layers.current.route);
          L.polyline(ll, { color: BLUE, weight: 6, opacity: 1, lineCap: "round", lineJoin: "round" }).addTo(layers.current.route);
          setPreview({ km: r.distance / 1000, sec: r.duration });
          mapInst.current.fitBounds(L.latLngBounds(ll), { paddingTopLeft: [30, 200], paddingBottomRight: [30, 330] });
        })
        .catch(() => { try { mapInst.current.fitBounds(L.latLngBounds([[fromPlace.lat, fromPlace.lng], [toPlace.lat, toPlace.lng]]), { paddingTopLeft: [30, 200], paddingBottomRight: [30, 330] }); } catch (e) {} })
        .finally(() => { if (!off) setFetchingPreview(false); });
      return () => { off = true; };
    }
  }, [mapReady, fromPlace, toPlace]);

  const swap = () => {
    const a = fromPlace, b = toPlace;
    setFromPlace(b || null);
    setToPlace(a || null);
  };

  const card = { background: T.card || T.bg, border: "1px solid " + T.border, boxShadow: "0 8px 28px rgba(0,0,0,0.38)" };
  const ready = !!(fromPlace && toPlace && selectedVehicle);
  const chip = (active) => ({ flexShrink: 0, background: active ? `${T.green}18` : (T.inputBg || "transparent"), border: `1.5px solid ${active ? T.green : T.border}`, borderRadius: 20, padding: "7px 13px", cursor: "pointer", fontFamily: "inherit", color: T.text, fontSize: 12, fontWeight: 700 });

  return (
    <div style={{ position: "relative", height: "100%", background: T.bg, overflow: "hidden" }}>
      <div ref={mapEl} style={{ position: "absolute", inset: 0 }} />

      {/* floating From / To card */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 1200, padding: "calc(10px + env(safe-area-inset-top, 30px)) 12px 0" }}>
        <div style={{ ...card, borderRadius: 20, padding: "10px 12px 12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <button onClick={onBack} className="tap" aria-label="Back" style={{ background: "none", border: "none", cursor: "pointer", padding: 6 }}>
              <i className="fas fa-arrow-left" style={{ fontSize: 17, color: T.text }} />
            </button>
            <div style={{ flex: 1, fontWeight: 800, fontSize: 15, color: T.text }}>Plan a trip</div>
            <button onClick={() => go && go("__assistant_mode")} className="tap" style={{ background: "none", border: `1px solid ${T.border}`, borderRadius: 18, padding: "6px 11px", fontSize: 11, fontWeight: 700, color: T.green, cursor: "pointer", fontFamily: "inherit" }}>
              <i className="fas fa-robot" style={{ marginRight: 5 }} />Assistant
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "stretch", gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <SearchInput key={"f" + (fromPlace ? fromPlace.lat + "," + fromPlace.lng : "")} T={T} label="" icon="fa-circle-dot" value={fromPlace} placeholder="From (search or use my location)" onSelect={setFromPlace} />
              <div style={{ height: 6 }} />
              <SearchInput key={"t" + (toPlace ? toPlace.lat + "," + toPlace.lng : "")} T={T} label="" icon="fa-flag-checkered" value={toPlace} placeholder="Where are you going?" onSelect={setToPlace} stationOptions={stations} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, justifyContent: "center" }}>
              <button onClick={useMyLocation} className="tap" aria-label="Use my location" style={{ width: 38, height: 38, borderRadius: "50%", background: T.inputBg || "transparent", border: `1px solid ${T.border}`, color: T.green, cursor: "pointer" }}>
                <i className="fas fa-location-crosshairs" />
              </button>
              <button onClick={swap} className="tap" aria-label="Swap" style={{ width: 38, height: 38, borderRadius: "50%", background: T.inputBg || "transparent", border: `1px solid ${T.border}`, color: T.text, cursor: "pointer" }}>
                <i className="fas fa-arrow-up-arrow-down" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* bottom sheet */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 1100, padding: "0 12px calc(12px + env(safe-area-inset-bottom, 0px))" }}>
        <div style={{ ...card, borderRadius: 24, padding: "14px 14px 14px", maxHeight: "46vh", overflowY: "auto" }}>
          {toPlace && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 800, fontSize: 15, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{toPlace.label}</div>
              <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>
                {preview ? fmtKm(preview.km) + " · about " + fmtDur(preview.sec) + " driving, before charging" : fetchingPreview ? "Finding the route…" : fromPlace ? "Route preview unavailable" : "Choose where to start"}
              </div>
            </div>
          )}

          {/* car */}
          {(!vehicles || vehicles.length === 0) ? (
            <div style={{ fontSize: 12, color: T.muted, marginBottom: 10 }}>
              No vehicle on file. <span onClick={() => go && go("myvehicles")} style={{ color: T.green, fontWeight: 700, cursor: "pointer" }}>Add a vehicle</span> for accurate range.
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 8 }}>
              {vehicles.map((v) => (
                <button key={v.id} onClick={() => setSelectedVehicle(v)} className="tap" style={chip(selectedVehicle && selectedVehicle.id === v.id)}>
                  <i className="fas fa-car" style={{ marginRight: 6, color: T.green }} />{v.nickname || [v.manufacturer, v.model].filter(Boolean).join(" ")}
                </button>
              ))}
            </div>
          )}

          {/* battery */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "4px 0 10px" }}>
            <i className="fas fa-battery-half" style={{ color: T.green, fontSize: 15 }} />
            <input type="range" min={5} max={100} value={batteryPct} onChange={(e) => setBatteryPct(parseInt(e.target.value))} style={{ flex: 1, accentColor: T.green }} />
            <span style={{ fontWeight: 800, fontSize: 15, color: T.green, minWidth: 42, textAlign: "right" }}>{batteryPct}%</span>
          </div>

          {/* preference */}
          <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 10 }}>
            {PREFS.map((p) => (
              <button key={p} onClick={() => setPreference(p)} className="tap" style={chip(preference === p)}>{p}</button>
            ))}
          </div>

          {error && <div style={{ background: "rgba(248,113,113,.08)", border: "1px solid rgba(248,113,113,.2)", borderRadius: 10, padding: "9px 12px", marginBottom: 10, color: T.red, fontSize: 12, lineHeight: 1.5 }}>{error}</div>}

          <button onClick={planJourney} disabled={!ready} className="tap"
            style={{ width: "100%", background: ready ? `linear-gradient(135deg,${T.green},${T.greenDark})` : (T.inputBg || "#1f2937"), border: "none", borderRadius: 16, padding: 15, fontSize: 15, fontWeight: 800, color: ready ? "#000" : T.muted, cursor: ready ? "pointer" : "default", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <i className="fas fa-route" /> {ready ? "Plan trip with charging stops" : !toPlace ? "Choose a destination" : !fromPlace ? "Choose a start" : "Choose a vehicle"}
          </button>
        </div>
      </div>
    </div>
  );
}
