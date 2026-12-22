// ============================================================
// EcoCharge Ghana — Trip Results
// The screen shown after "Plan My Journey": a map with the car, the blue route,
// numbered charging stops and the charger at the destination, and a white
// details sheet underneath. Same look as the Nearest Chargers screen.
//
// HONESTY NOTES:
// - Everything shown comes from the trip plan the app calculated (route from
//   OSRM, energy from the vehicle's saved range and consumption).
// - Where a charger has no power or price saved, the planner uses a default and
//   this screen marks it "(est.)".
// - Arrival time and battery on arrival are estimates, not guarantees.
// - Battery is the level the driver set; the car does not report it.
// ============================================================
import { useState, useEffect, useRef } from "react"; import { openNavigation } from "./NavigationScreen.jsx";

const BLUE = "#2563eb";
const INK = "#0f172a";

const MAP_TILE_URL = (import.meta.env && import.meta.env.VITE_MAP_TILE_URL) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const MAP_TILE_FILTER = (import.meta.env && import.meta.env.VITE_MAP_TILE_URL) ? "none" : "grayscale(1) contrast(0.74) brightness(1.2)";

const fmtKm = (km) => {
  if (km == null || !Number.isFinite(km)) return "—";
  if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
};
const fmtMin = (min) => {
  if (min == null || !Number.isFinite(min)) return "—";
  if (min < 60) return `${Math.max(1, Math.round(min))} min`;
  return `${Math.floor(min / 60)}h ${Math.round(min % 60)}m`;
};
const fmtGHS = (n) => `GH₵${Number(n).toFixed(2)}`;
const fmtClock = (d) => {
  try { return new Date(d).toLocaleTimeString("en-GH", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return "—"; }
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

const chargerSvg = (fill, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="10" height="16" rx="2"/><rect x="6.3" y="5.4" width="5.4" height="4" rx="0.8" fill="${fill}" fill-opacity="0.28" stroke="none"/><path d="M9.6 11.3 8.6 14h1.6l-.6 2.6 2-3.1h-1.6z" fill="${fill}" stroke="none"/><path d="M2.5 21h13"/><path d="M14 9h2.2a2 2 0 0 1 2 2v5.3a1.6 1.6 0 0 0 3.2 0V9.2"/><rect x="20" y="5.6" width="2.8" height="3.6" rx="0.8" fill="${fill}" stroke="none"/></svg>`;
const carSvg = `<svg width="44" height="22" viewBox="0 0 44 22"><ellipse cx="22" cy="20" rx="18" ry="2" fill="rgba(0,0,0,0.25)"/><path d="M3 15c0-3 1-4 4-5l5-4c1-1 3-2 5-2h8c3 0 5 1 7 3l5 2c3 1 4 2 4 5v2c0 1-1 2-2 2H5c-1 0-2-1-2-2z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/><path d="M14 9l4-3h6c2 0 3 1 5 3z" fill="#334155"/><circle cx="12" cy="18" r="3" fill="#1e293b"/><circle cx="32" cy="18" r="3" fill="#1e293b"/></svg>`;

const batteryColor = (pct) => (pct <= 15 ? "#dc2626" : pct <= 35 ? "#f59e0b" : "#16a34a");
const TONE = { urgent: "#dc2626", caution: "#f59e0b", good: "#16a34a", info: BLUE };

export default function TripResults({ trip, fromPlace, toPlace, vehicle, batteryPct, endCharger, recs, walletBal, onBack, onEdit, onStart, onReserve }) {
  const mapEl = useRef(null);
  const mapInst = useRef(null);
  const layer = useRef(null);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then(() => {
      if (cancelled || !mapEl.current || mapInst.current) return;
      const L = window.L;
      const map = L.map(mapEl.current, { attributionControl: false, zoomControl: false, zoomSnap: 0.25 });
      const tiles = L.tileLayer(MAP_TILE_URL, { maxZoom: 19 }).addTo(map);
      if (tiles.getContainer && tiles.getContainer()) tiles.getContainer().style.filter = MAP_TILE_FILTER;
      L.control.attribution({ position: "bottomleft", prefix: false }).addAttribution("© OpenStreetMap contributors").addTo(map);
      layer.current = L.layerGroup().addTo(map);
      map.setView([7.95, -1.03], 7);
      mapInst.current = map;
      setTimeout(() => map.invalidateSize(), 200);
      setMapReady(true);
    });
    return () => { cancelled = true; if (mapInst.current) { mapInst.current.remove(); mapInst.current = null; } };
  }, []);

  useEffect(() => {
    if (!mapReady || !trip?.route?.coords?.length) return;
    const L = window.L, map = mapInst.current;
    layer.current.clearLayers();
    const coords = trip.route.coords;
    L.polyline(coords, { color: "#ffffff", weight: 10, opacity: 1, lineCap: "round", lineJoin: "round" }).addTo(layer.current);
    L.polyline(coords, { color: BLUE, weight: 5, opacity: 1, lineCap: "round", lineJoin: "round" }).addTo(layer.current);

    const pinBase = (inner, active, extra = "") => `<div style="position:relative;width:36px;height:36px;">${extra}<div style="width:36px;height:36px;border-radius:12px;background:${active ? BLUE : "#fff"};border:2px solid ${BLUE};box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">${inner}</div></div>`;

    (trip.stops || []).forEach((s, i) => {
      const badge = `<div style="position:absolute;right:-7px;top:-9px;min-width:18px;height:18px;border-radius:9px;background:${INK};color:#fff;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;padding:0 4px;">${i + 1}</div>`;
      L.marker([s.lat, s.lng], { icon: L.divIcon({ html: pinBase(chargerSvg(BLUE, 24), false, badge), className: "", iconSize: [36, 36], iconAnchor: [18, 18] }), interactive: false, zIndexOffset: 500 }).addTo(layer.current);
    });

    if (fromPlace) {
      L.marker([fromPlace.lat, fromPlace.lng], { icon: L.divIcon({ html: carSvg, className: "", iconSize: [44, 22], iconAnchor: [22, 11] }), interactive: false, zIndexOffset: 800 }).addTo(layer.current);
    }

    if (toPlace && !(endCharger && endCharger.isDestination)) {
      L.marker([toPlace.lat, toPlace.lng], { icon: L.divIcon({ html: `<div style="width:28px;height:28px;border-radius:50%;background:#dc2626;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:50%;background:#fff;"></div></div>`, className: "", iconSize: [28, 28], iconAnchor: [14, 14] }), interactive: false, zIndexOffset: 600 }).addTo(layer.current);
    }
    if (endCharger) {
      const bubbleKm = endCharger.isDestination ? trip.distanceKm : endCharger.distKm;
      const bubble = Number.isFinite(bubbleKm) ? `<div style="position:absolute;left:50%;top:-24px;transform:translateX(-50%);background:${INK};color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:8px;white-space:nowrap;">${fmtKm(bubbleKm)}</div>` : "";
      L.marker([endCharger.lat, endCharger.lng], { icon: L.divIcon({ html: pinBase(chargerSvg("#fff", 24), true, bubble), className: "", iconSize: [36, 36], iconAnchor: [18, 18] }), interactive: false, zIndexOffset: 700 }).addTo(layer.current);
    }

    map.invalidateSize();
    map.fitBounds(L.latLngBounds(coords), { paddingTopLeft: [40, 110], paddingBottomRight: [40, 60] });
  }, [mapReady, trip, fromPlace?.lat, fromPlace?.lng, toPlace?.lat, toPlace?.lng, endCharger?.lat, endCharger?.lng]);

  const card = { background: "#f8fafc", borderRadius: 18 };
  const section = { fontWeight: 800, fontSize: 16, margin: "22px 0 10px" };
  const stops = trip?.stops || [];

  // distance and time of each leg, from the plan itself
  let legs = null;
  if (trip?.feasible) {
    let prevKm = 0;
    const arr = stops.map((s) => { const leg = { km: s.alongKm - prevKm, min: s.driveMinToReach }; prevKm = s.alongKm; return leg; });
    const usedMin = stops.reduce((a, s) => a + (s.driveMinToReach || 0), 0);
    legs = { arr, lastKm: trip.distanceKm - prevKm, lastMin: Math.max(0, trip.driveDurationMin - usedMin) };
  }

  const tile = (label, value, sub) => (
    <div style={{ flex: 1, background: "#f1f5f9", borderRadius: 16, padding: "12px 6px", textAlign: "center", minWidth: 0 }}>
      <div style={{ fontWeight: 800, fontSize: 15 }}>{value}</div>
      <div style={{ fontSize: 10, color: "#64748b", marginTop: 4 }}>{label}</div>
      {sub && <div style={{ fontSize: 9, color: "#94a3b8", marginTop: 1 }}>{sub}</div>}
    </div>
  );

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: "#e5e7eb", overflow: "hidden", color: INK, fontFamily: "inherit" }}>
      <div ref={mapEl} style={{ position: "absolute", left: 0, right: 0, top: 0, height: "56%" }} />

      <div style={{ position: "absolute", left: 12, top: "calc(14px + env(safe-area-inset-top, 0px))", zIndex: 1000 }}>
        <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 10, background: "#fff", border: "none", borderRadius: 24, padding: "11px 18px 11px 14px", fontSize: 14, fontWeight: 700, color: INK, boxShadow: "0 4px 14px rgba(0,0,0,0.22)", cursor: "pointer" }}>
          <span style={{ fontSize: 16 }}>←</span> Trip plan
        </button>
      </div>
      <div style={{ position: "absolute", right: 12, top: "calc(14px + env(safe-area-inset-top, 0px))", zIndex: 1000 }}>
        <button onClick={onEdit} style={{ background: "#fff", border: "none", borderRadius: 24, padding: "11px 18px", fontSize: 14, fontWeight: 700, color: BLUE, boxShadow: "0 4px 14px rgba(0,0,0,0.22)", cursor: "pointer" }}>Edit</button>
      </div>

      <div style={{ position: "absolute", left: 0, right: 0, top: "46%", bottom: 0, background: "#fff", borderRadius: "26px 26px 0 0", boxShadow: "0 -8px 28px rgba(15,23,42,0.18)", zIndex: 1000, display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "18px 18px 24px" }}>
          <div style={{ width: 42, height: 4, borderRadius: 2, background: "#e2e8f0", margin: "-6px auto 14px" }} />

          {!trip?.feasible ? (
            <div style={{ ...card, padding: 20, textAlign: "center" }}>
              <div style={{ fontSize: 30, marginBottom: 8 }}>⚠️</div>
              <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 8 }}>Route not feasible</div>
              <div style={{ fontSize: 13, color: "#64748b", lineHeight: 1.7 }}>{trip?.reason}</div>
              {trip?.help && (<div style={{ marginTop: 12, textAlign: "left", fontSize: 13, lineHeight: 1.7, color: "#0f172a" }}><div>{trip.help.needPct > 100 ? `Even a full battery cannot cover the ${trip.help.gapKm} km to ${trip.help.targetName || "your destination"}${trip.help.afterStop ? ` after ${trip.help.afterStop}` : ""}. Choose a closer destination or a route with more chargers.` : `You need about ${trip.help.needPct}% battery to reach ${trip.help.targetName || "your destination"} (${trip.help.gapKm} km${trip.help.afterStop ? ` after ${trip.help.afterStop}` : ""}). You have ${trip.help.haveBatteryPct}%.`}</div>{trip.help.needPct <= 100 && trip.help.chargeFirst && (<div style={{ marginTop: 8 }}>Charge at <b>{trip.help.chargeFirst.name}</b> ({trip.help.chargeFirst.distanceKm} km from you) first, then plan the trip again.</div>)}</div>)}
              <button onClick={onEdit} style={{ marginTop: 16, background: BLUE, color: "#fff", border: "none", borderRadius: 30, padding: "13px 24px", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>Change the trip</button>
            </div>
          ) : (
            <>
              <div style={{ fontWeight: 800, fontSize: 19, lineHeight: 1.3 }}>{toPlace?.label || "Destination"}</div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>From {fromPlace?.label || "your start"}</div>

              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                {tile("Distance", fmtKm(trip.distanceKm))}
                {tile("Drive time", fmtMin(trip.driveDurationMin))}
                {tile("Charging", trip.totalChargingTime > 0 ? fmtMin(trip.totalChargingTime) : "None")}
                {tile("Stops", stops.length)}
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                {tile("Arrive around", trip.estimatedArrivalTime ? fmtClock(trip.estimatedArrivalTime) : "—", "estimate")}
                <div style={{ flex: 1, background: "#f1f5f9", borderRadius: 16, padding: "12px 6px", textAlign: "center", minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: 15, color: batteryColor(trip.batteryAtArrivalPct) }}>{trip.batteryAtArrivalPct}%</div>
                  <div style={{ fontSize: 10, color: "#64748b", marginTop: 4 }}>Battery on arrival</div>
                  <div style={{ fontSize: 9, color: "#94a3b8", marginTop: 1 }}>estimate</div>
                </div>
                {trip.totalChargingCost > 0 && tile("Charging cost", fmtGHS(trip.totalChargingCost), "estimate")}
              </div>

              <div style={{ ...card, padding: "12px 14px", marginTop: 12, display: "flex", alignItems: "center", gap: 12 }}>
                <span dangerouslySetInnerHTML={{ __html: chargerSvg(endCharger ? BLUE : "#94a3b8", 24) }} />
                <div style={{ fontSize: 12, color: "#475569", lineHeight: 1.6 }}>
                  {endCharger
                    ? (endCharger.isDestination
                        ? <>Your destination is an EcoCharge charger: <strong style={{ color: INK }}>{endCharger.name}</strong>.</>
                        : <>EcoCharge charger near your destination: <strong style={{ color: INK }}>{endCharger.name}</strong> ({fmtKm(endCharger.distKm)} away).</>)
                    : "No EcoCharge charger within 5 km of your destination."}
                </div>
              </div>

              {recs && recs.length > 0 && (
                <>
                  <div style={section}>Smart tips</div>
                  <div style={{ ...card, padding: 14 }}>
                    {recs.map((r, i) => (
                      <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: i < recs.length - 1 ? 10 : 0 }}>
                        <div style={{ width: 7, height: 7, borderRadius: "50%", background: TONE[r.tone] || BLUE, marginTop: 6, flexShrink: 0 }} />
                        <div style={{ fontSize: 12, color: "#334155", lineHeight: 1.7 }}>{r.text}</div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div style={section}>Route overview</div>
              <div style={{ ...card, padding: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", border: "2px solid #16a34a", display: "flex", alignItems: "center", justifyContent: "center" }}><div style={{ width: 8, height: 8, borderRadius: "50%", background: "#16a34a" }} /></div>
                  <div style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{fromPlace?.label || "Start"}</div>
                  <div style={{ fontWeight: 800, fontSize: 12, color: batteryColor(batteryPct) }}>{batteryPct}%</div>
                </div>
                {stops.map((s, i) => (
                  <div key={s.id}>
                    <div style={{ margin: "6px 0 6px 10px", paddingLeft: 20, borderLeft: "2px dashed #cbd5e1", fontSize: 11, color: "#64748b", minHeight: 22, display: "flex", alignItems: "center" }}>
                      Drive {fmtKm(legs.arr[i].km)} · {fmtMin(legs.arr[i].min)}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ width: 22, height: 22, borderRadius: "50%", background: BLUE, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800 }}>{i + 1}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</div>
                        <div style={{ fontSize: 11, color: "#64748b" }}>Charge {s.chargeMinutes} min ({s.arrivalBatteryPct}% → {s.chargeToPct}%)</div>
                      </div>
                      <div style={{ fontWeight: 800, fontSize: 12, color: batteryColor(s.chargeToPct) }}>{s.chargeToPct}%</div>
                    </div>
                  </div>
                ))}
                <div style={{ margin: "6px 0 6px 10px", paddingLeft: 20, borderLeft: "2px dashed #cbd5e1", fontSize: 11, color: "#64748b", minHeight: 22, display: "flex", alignItems: "center" }}>
                  Drive {fmtKm(legs.lastKm)} · {fmtMin(legs.lastMin)}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#dc2626", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 10 }}>⚑</div>
                  <div style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{toPlace?.label || "Destination"}</div>
                  <div style={{ fontWeight: 800, fontSize: 12, color: batteryColor(trip.batteryAtArrivalPct) }}>{trip.batteryAtArrivalPct}%</div>
                </div>
              </div>

              {stops.length === 0 ? (
                <div style={{ ...card, padding: 16, marginTop: 14, textAlign: "center", fontSize: 13, fontWeight: 700, color: "#16a34a" }}>No charging stop needed. Your battery covers this trip.</div>
              ) : (
                <>
                  <div style={section}>Charging stops</div>
                  {stops.map((s, i) => (
                    <div key={s.id} style={{ ...card, padding: 14, marginBottom: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                        <div style={{ width: 30, height: 30, borderRadius: 10, background: BLUE, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13 }}>{i + 1}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</div>
                          <div style={{ fontSize: 11, color: "#64748b" }}>{s.city}</div>
                        </div>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                        {[
                          `${s.powerKw} kW${s.powerIsDefault ? " (est.)" : ""}`,
                          `${fmtGHS(s.pricePerKwh)}/kWh${s.priceIsDefault ? " (est.)" : ""}`,
                          `${s.chargeMinutes} min`,
                          `Arrive ${s.arrivalBatteryPct}%`,
                          `Charge to ${s.chargeToPct}%`,
                          `≈ ${fmtGHS(s.cost)}`,
                        ].map((t) => <span key={t} style={{ background: "#fff", borderRadius: 20, padding: "5px 11px", fontSize: 11, fontWeight: 700, color: "#334155" }}>{t}</span>)}
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button onClick={() => onReserve && onReserve({ station: s, vehicle, suggestedArrivalTime: s.arrivalClockTime, suggestedDurationMin: s.chargeMinutes })} style={{ flex: 1, background: "#fff", color: INK, border: "none", borderRadius: 30, padding: "11px", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>Reserve</button>
                        <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`} onClick={(e) => { e.preventDefault(); openNavigation({ name: s.name, lat: Number(s.lat), lng: Number(s.lng) }); }} target="_blank" rel="noopener noreferrer" style={{ flex: 1, textAlign: "center", background: BLUE, color: "#fff", borderRadius: 30, padding: "11px", fontWeight: 800, fontSize: 13, textDecoration: "none" }}>Directions</a>
                      </div>
                    </div>
                  ))}
                </>
              )}

              <div style={section}>Your vehicle</div>
              <div style={{ ...card, padding: 14, display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 62, height: 48, borderRadius: 12, overflow: "hidden", background: "#e2e8f0", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {vehicle?.image_url
                    ? <img src={vehicle.image_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                    : <span dangerouslySetInnerHTML={{ __html: carSvg }} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{vehicle?.nickname || "No vehicle selected"}</div>
                  <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                    {[vehicle?.manufacturer, vehicle?.model].filter(Boolean).join(" ")}
                    {vehicle?.estimated_range ? ` · ${vehicle.estimated_range} km range` : ""}
                    {trip.consumptionPerKm ? ` · ${Math.round(trip.consumptionPerKm * 1000)} Wh/km` : ""}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 800, fontSize: 16, color: batteryColor(batteryPct) }}>{batteryPct}%</div>
                  <div style={{ fontSize: 10, color: "#94a3b8" }}>at start</div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                {tile("Wallet", walletBal != null ? fmtGHS(walletBal / 100) : "—")}
                {tile("Traffic", trip.traffic?.label || "—")}
              </div>
            </>
          )}
        </div>

        {trip?.feasible && (
          <div style={{ borderTop: "1px solid #e2e8f0", padding: "12px 18px calc(14px + env(safe-area-inset-bottom, 0px))", background: "#fff", display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, color: "#64748b" }}>{trip.totalChargingCost > 0 ? "Estimated charging cost" : "Charging cost"}</div>
              <div style={{ fontWeight: 800, fontSize: 18 }}>{trip.totalChargingCost > 0 ? fmtGHS(trip.totalChargingCost) : "None"}</div>
            </div>
            <button onClick={onStart} style={{ display: "flex", alignItems: "center", gap: 8, background: BLUE, color: "#fff", border: "none", borderRadius: 30, padding: "14px 26px", fontWeight: 800, fontSize: 15, cursor: "pointer" }}>
              Start <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><path d="M3 11 21 3l-8 18-2-8z" /></svg>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
