// src/VehicleLink.js
// One shared "vehicle data" layer. Every screen reads the battery from here, and every
// reading says WHERE IT CAME FROM and how fresh it is:
//   manual (the driver typed it) | estimated (worked out from distance driven)
//   charger (reported by a charger) | car (reported by the car, later) | default (never set)
// Today it runs on typed and estimated values. A charger feed, an OBD dongle or the car
// maker's own data can be plugged in later through setBattery(pct, "charger" | "car")
// without changing any screen.
//
// Honest limits:
// - The estimate uses the car's published range (a lab figure) times a cautious real-world
//   factor (80% by default). It learns a better factor each time the driver corrects it.
// - It only counts distance while the app is open with navigation or a trip running
//   (a web app cannot track in the background).
// - It stays the same storage key the old screens used, so they keep working.

const KEY = "eco_ai_battery_state";
const VEH_KEY = "eco_active_vehicle";
const FACTOR_KEY = "eco_range_factor";
const DEFAULT_FACTOR = 0.8;
const MIN_MOVE_KM = 0.015;   // ignore GPS jitter smaller than 15 m
const MIN_SPEED_KMH = 8;     // walking around with the phone does not use battery
const MAX_SPEED_KMH = 220;   // a GPS jump, not driving
const MAX_ACCURACY_M = 100;  // ignore very rough fixes

const listeners = new Set();
const owners = new Set();
let watchId = null;
let lastFix = null;

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

export function haversineKm(a, b) {
  const R = 6371, r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

// ── the active car (so the estimate knows its range) ──
export function setVehicle(v) {
  if (!v) return;
  wr(VEH_KEY, {
    id: v.id || null,
    name: v.nickname || [v.manufacturer, v.model].filter(Boolean).join(" ") || "",
    estimated_range: Number(v.estimated_range) || null,
    battery_capacity: Number(v.battery_capacity) || null,
    powertrain: v.powertrain || null,
  });
}
export const getVehicle = () => rd(VEH_KEY, null);

export function getFactor() {
  const f = Number(rd(FACTOR_KEY, null));
  return f >= 0.4 && f <= 1.2 ? f : DEFAULT_FACTOR;
}
// battery percent used per km, or null if the range is not known (then we do not estimate)
export function pctPerKm(vehicle) {
  const v = vehicle === undefined ? getVehicle() : vehicle;
  const r = Number(v && v.estimated_range);
  return r > 0 ? 100 / (r * getFactor()) : null;
}

// ── the battery state ──
export function getBattery() {
  const s = rd(KEY, null);
  if (!s || typeof s.pct !== "number") {
    return { pct: 70, exact: 70, updatedAt: null, source: "default", baseExact: 70, kmSinceBase: 0, vehicleId: null };
  }
  const exact = typeof s.exact === "number" && Math.round(s.exact) === s.pct ? s.exact : s.pct;
  return {
    pct: s.pct, exact, updatedAt: s.updatedAt || null, source: s.source || "manual",
    baseExact: typeof s.baseExact === "number" ? s.baseExact : exact,
    kmSinceBase: Number(s.kmSinceBase) || 0, vehicleId: s.vehicleId || null,
  };
}
function save(st) {
  wr(KEY, { pct: st.pct, exact: st.exact, updatedAt: st.updatedAt, source: st.source, baseExact: st.baseExact, kmSinceBase: st.kmSinceBase, vehicleId: st.vehicleId || null });
  const now = getBattery();
  listeners.forEach((fn) => { try { fn(now); } catch (e) {} });
}

// learn the car's real consumption from a correction after an estimated drive
function learn(prev, actualPct) {
  const v = getVehicle();
  const r = Number(v && v.estimated_range);
  const used = prev.baseExact - actualPct;
  if (!(used > 1) || !(r > 0) || !(prev.kmSinceBase >= 10)) return;
  const observed = used / prev.kmSinceBase;          // % per km really used
  const f = clamp(100 / (observed * r), 0.5, 1.1);   // what factor would have matched
  wr(FACTOR_KEY, Math.round((getFactor() * 0.5 + f * 0.5) * 1000) / 1000);
}

// pct comes from the driver ("manual"), a charger ("charger") or the car ("car")
export function setBattery(pct, source = "manual") {
  const prev = getBattery();
  const v = clamp(Math.round(Number(pct)), 0, 100);
  if (prev.source === "estimated") learn(prev, v);
  const veh = getVehicle();
  save({ pct: v, exact: v, updatedAt: Date.now(), source, baseExact: v, kmSinceBase: 0, vehicleId: veh ? veh.id : null });
}

export function addDistance(km) {
  const ppk = pctPerKm();
  if (ppk == null || !(km > 0)) return getBattery();
  const prev = getBattery();
  const exact = Math.max(0, prev.exact - km * ppk);
  save({
    ...prev, exact, pct: Math.round(exact), updatedAt: Date.now(), source: "estimated",
    baseExact: prev.source === "estimated" ? prev.baseExact : prev.exact,
    kmSinceBase: (prev.source === "estimated" ? prev.kmSinceBase : 0) + km,
  });
  return getBattery();
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// ── live tracking while driving (shared by navigation and trip mode) ──
export function onFix(p) {
  const c = p.coords;
  const fix = { lat: c.latitude, lng: c.longitude, t: p.timestamp || Date.now() };
  if (c.accuracy != null && c.accuracy > MAX_ACCURACY_M) return;
  if (!lastFix) { lastFix = fix; return; }
  const dtH = (fix.t - lastFix.t) / 3600000;
  if (!(dtH > 0) || dtH * 3600 > 60) { lastFix = fix; return; } // long gap: start again
  const km = haversineKm(lastFix, fix);
  if (km < MIN_MOVE_KM) return;                                  // jitter: wait for more movement
  const v = km / dtH;
  if (v >= MIN_SPEED_KMH && v <= MAX_SPEED_KMH) addDistance(km);
  lastFix = fix;
}
export function startTracking(owner = "app") {
  owners.add(owner);
  if (watchId == null && typeof navigator !== "undefined" && navigator.geolocation) {
    lastFix = null;
    watchId = navigator.geolocation.watchPosition(onFix, () => {}, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  }
}
export function stopTracking(owner = "app") {
  owners.delete(owner);
  if (owners.size === 0 && watchId != null) {
    try { navigator.geolocation.clearWatch(watchId); } catch (e) {}
    watchId = null; lastFix = null;
  }
}

// ── words for the screen ──
export const sourceLabel = (s) => ({ manual: "You set this", estimated: "Estimated", charger: "From the charger", car: "From the car", default: "Not set" }[s] || "You set this");
export function ageText(t) {
  if (!t) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  const h = Math.round(m / 60);
  return h < 24 ? h + " h ago" : Math.round(h / 24) + " d ago";
}
