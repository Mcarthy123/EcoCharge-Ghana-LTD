// ============================================================
// EcoCharge Ghana — Nearest Chargers
// Full-screen map with floating controls, a route line to the selected
// station, swipeable station cards (with the owner's photo) and a details page.
//
// Self-contained: it loads its own stations, chargers and ratings from
// Supabase, so it does not depend on what App.jsx passes in.
//
// HONESTY NOTES:
// - Price and power show only when the chargers table has them; otherwise
//   the screen says "Price not listed" instead of inventing a number.
// - Drive time and road distance come from OSRM for the SELECTED station.
//   Other cards show the straight-line distance.
// - Ratings, reviews and amenities come from your Supabase tables. If a
//   table does not exist the screen says so.
// - Battery is shown only if the driver has set it in the AI assistant.
// ============================================================
import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom"; import NavigationScreen from "./NavigationScreen.jsx"; import ChargeNowSheet from "./ChargeNowSheet.jsx";

const BLUE = "#2563eb";
const INK = "#0f172a";
const BATTERY_KEY = "eco_ai_battery_state";
const MAX_STATIONS = 8;
const DEFAULT_CENTER = [7.95, -1.03]; // middle of Ghana, used until we know where the driver is

// Key-free OpenStreetMap tiles by default (same setting as the AI Route Planner).
const MAP_TILE_URL = (import.meta.env && import.meta.env.VITE_MAP_TILE_URL) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

// Every amenity a station can offer. A station that lists its amenities shows all of
// these: the ones it has are normal, the ones it does not have are crossed out.
const AMENITY_OPTIONS = [
  { key: "wifi", label: "Free Wi-Fi", icon: "fa-wifi" },
  { key: "cafe", label: "Café", icon: "fa-mug-hot" },
  { key: "food", label: "Food", icon: "fa-utensils" },
  { key: "shop", label: "Shop", icon: "fa-bag-shopping" },
  { key: "restroom", label: "Restroom", icon: "fa-restroom" },
  { key: "security", label: "24/7 Security", icon: "fa-shield-halved" },
  { key: "parking", label: "Parking", icon: "fa-square-parking" },
  { key: "lounge", label: "Waiting lounge", icon: "fa-couch" },
];

const AMENITY_LABELS = {
  wifi: "Free Wi-Fi", cafe: "Café", shop: "Shop", restroom: "Restroom", security: "24/7 Security",
  parking: "Parking", solar: "Solar powered", lounge: "Waiting lounge", food: "Food",
};

// ── HELPERS ───────────────────────────────────────────────────
// ── THEME: follows the app's dark / light mode (T is the app's theme object) ──
const isDarkTheme = (T) => {
  const c = String((T && T.bg) || "").replace("#", "");
  if (c.length === 6) {
    const n = parseInt(c, 16);
    if (!Number.isNaN(n)) return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 110;
  }
  // no theme passed in: look at the colour of the page behind this screen
  try {
    const m = String(getComputedStyle(document.body).backgroundColor).match(/\d+/g);
    if (m && m.length >= 3) return (+m[0] * 0.299 + +m[1] * 0.587 + +m[2] * 0.114) < 110;
  } catch (e) {}
  return false;
};
const makePalette = (dark) => dark
  ? { dark: true, pageBg: "#0B0F14", sheet: "#111827", tile: "#1a1f2a", tile2: "#161c27", track: "#2a3040", border: "#222632", text: "#ffffff", body: "#cbd5e1", muted: "#9ca3af", subtle: "#6b7280", mapBg: "#0B0F14", headerBg: "#020617" }
  : { dark: false, pageBg: "#f1f5f9", sheet: "#ffffff", tile: "#f1f5f9", tile2: "#f8fafc", track: "#e2e8f0", border: "#e2e8f0", text: "#0f172a", body: "#334155", muted: "#64748b", subtle: "#94a3b8", mapBg: "#e5e7eb", headerBg: "#0f172a" };
const LIGHT_TILE_FILTER = "grayscale(1) contrast(0.74) brightness(1.2)";
const DARK_TILE_FILTER = "invert(1) hue-rotate(180deg) grayscale(0.6) brightness(0.82) contrast(0.95)";
const tileFilterFor = (dark) => ((import.meta.env && import.meta.env.VITE_MAP_TILE_URL) ? "none" : (dark ? DARK_TILE_FILTER : LIGHT_TILE_FILTER));

const toRad = (d) => (d * Math.PI) / 180;
const haversine = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
const fmtKm = (km) => {
  if (km == null || !Number.isFinite(km)) return "";
  if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
};
const fmtMin = (min) => {
  if (min == null || !Number.isFinite(min)) return "";
  if (min < 60) return `${Math.max(1, Math.round(min))} min`;
  return `${Math.floor(min / 60)}h ${Math.round(min % 60)}m`;
};
const fmtGHS = (n) => `GH₵${Number(n).toFixed(2)}`;
const timeAgo = (iso) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} days ago`;
  return new Date(iso).toLocaleDateString("en-GH", { day: "numeric", month: "short", year: "numeric" });
};

// Location smoothing: ignore poor readings, average the recent good ones,
// and only move the dot when the driver has really moved (same idea as the
// reservation screen, so the position does not jump while standing still).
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
  return {
    coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    distanceKm: r.distance / 1000,
    durationMin: r.duration / 60,
  };
};

// EV charging station icon: pedestal with a screen and a bolt, and a hose ending in a plug.
const boltSvg = (fill) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="10" height="16" rx="2"/><rect x="6.3" y="5.4" width="5.4" height="4" rx="0.8" fill="${fill}" fill-opacity="0.28" stroke="none"/><path d="M9.6 11.3 8.6 14h1.6l-.6 2.6 2-3.1h-1.6z" fill="${fill}" stroke="none"/><path d="M2.5 21h13"/><path d="M14 9h2.2a2 2 0 0 1 2 2v5.3a1.6 1.6 0 0 0 3.2 0V9.2"/><rect x="20" y="5.6" width="2.8" height="3.6" rx="0.8" fill="${fill}" stroke="none"/></svg>`;
const carSvg = `<svg width="44" height="22" viewBox="0 0 44 22"><ellipse cx="22" cy="20" rx="18" ry="2" fill="rgba(0,0,0,0.25)"/><path d="M3 15c0-3 1-4 4-5l5-4c1-1 3-2 5-2h8c3 0 5 1 7 3l5 2c3 1 4 2 4 5v2c0 1-1 2-2 2H5c-1 0-2-1-2-2z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/><path d="M14 9l4-3h6c2 0 3 1 5 3z" fill="#334155"/><circle cx="12" cy="18" r="3" fill="#1e293b"/><circle cx="32" cy="18" r="3" fill="#1e293b"/></svg>`;

// Clean outlined icons (they replace the red pin and calendar emoji).
const PinIcon = ({ color = "#64748b", size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
    <path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 12 3.5 6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.4" />
  </svg>
);
const CalendarIcon = ({ color = "#64748b", size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </svg>
);

const chargerSummary = (rows) => {
  const prices = (rows || []).map((c) => Number(c.price_per_kwh || c.rate_per_kwh)).filter((n) => n > 0);
  const kws = (rows || []).map((c) => Number(c.power_kw || c.max_power_kw)).filter((n) => n > 0);
  return { price: prices.length ? Math.min(...prices) : null, kw: kws.length ? Math.max(...kws) : null };
};

const stationStatus = (s, rows) => {
  if (rows && rows.length) {
    const st = rows.map((c) => String(c.status || "").toLowerCase());
    if (st.some((x) => /avail|idle|free/.test(x))) return "Available";
    if (st.some((x) => /charg|busy|occup|prepar|reserv/.test(x))) return "Busy";
    return "Offline";
  }
  if (Number.isFinite(s.open) && s.open > 0) return "Available";
  return "Busy";
};
// Plugs free / total, counted from the real charger rows. The old station-level
// numbers can be out of date, so they are only used when a station has no chargers listed.
const plugInfo = (s, rows) => {
  if (rows && rows.length) {
    const open = rows.filter((c) => /avail|idle|free/.test(String(c.status || "").toLowerCase())).length;
    return { open, total: rows.length };
  }
  if (Number.isFinite(s.open) && Number.isFinite(s.bays) && s.bays > 0) return { open: s.open, total: s.bays };
  return null;
};
const statusColor = (st) => (st === "Available" ? "#16a34a" : st === "Busy" ? "#dc2626" : "#64748b");

// What each connector type is, in plain words. General facts, not station-specific claims.
const CONNECTOR_INFO = {
  type2: { name: "Type 2", about: "AC charging connector, common on many electric cars and motorbikes. Good for charging while you park for a while." },
  ccs2: { name: "CCS2", about: "Combined connector for DC fast charging, found on many newer electric cars. Built for quicker top-ups." },
  chademo: { name: "CHAdeMO", about: "DC fast-charging connector used by some cars, for example older Nissan Leaf models." },
  gbt: { name: "GB/T", about: "Chinese standard connector, used by many vehicles made in China." },
};
const connectorKey = (t) => {
  const x = String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!x) return null;
  if (x.includes("ccs")) return "ccs2";
  if (x.includes("type2") || x.includes("mennekes")) return "type2";
  if (x.includes("chademo")) return "chademo";
  if (x.includes("gb")) return "gbt";
  return null;
};
const fmtAgo = (iso) => {
  if (!iso) return null;
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

const AmenityChip = ({ icon, label, on, P }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8, background: on ? P.tile : "transparent", border: `1px solid ${on ? P.tile : P.border}`, borderRadius: 20, padding: "8px 14px", opacity: on ? 1 : 0.75 }}>
    <span style={{ position: "relative", width: 20, height: 18, display: "inline-flex", alignItems: "center", justifyContent: "center", color: on ? BLUE : P.subtle }}>
      <i className={`fas ${icon}`} style={{ fontSize: 14 }} />
      {!on && <span style={{ position: "absolute", left: -2, right: -2, top: "50%", height: 2, marginTop: -1, background: "#dc2626", transform: "rotate(-40deg)", borderRadius: 1 }} />}
    </span>
    <span style={{ fontSize: 12, fontWeight: 600, color: on ? P.text : P.subtle, textDecoration: on ? "none" : "line-through" }}>{label}</span>
  </div>
);

const Stars = ({ value, size = 13 }) => (
  <span style={{ color: "#f59e0b", fontSize: size, letterSpacing: 1 }}>
    {[1, 2, 3, 4, 5].map((n) => <span key={n} style={{ opacity: n <= Math.round(value) ? 1 : 0.25 }}>★</span>)}
  </span>
);

const IconBtn = ({ children, onClick, label, style, P }) => (
  <button onClick={onClick} aria-label={label}
    style={{ width: 42, height: 42, borderRadius: "50%", background: P.sheet, border: "none", boxShadow: "0 4px 14px rgba(0,0,0,0.22)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: P.text, fontSize: 18, fontWeight: 700, ...style }}>
    {children}
  </button>
);

// ── DETAILS PAGE ───────────────────────────────────────────────
function StationSheet({ s, rows, summary, route, distanceKm, battery, vehicle, onClose, onReserve, onNavigate, onChargeNow, ctx, P, userId }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [myRating, setMyRating] = useState(0);
  const [myComment, setMyComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [conn, setConn] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const authHeaders = () => ({ apikey: ctx.SUPABASE_ANON, Authorization: `Bearer ${(ctx.getToken && ctx.getToken()) || ctx.SUPABASE_ANON}` });

  const get = async (path) => {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 9000);
    try {
      const r = await fetch(`${ctx.SUPABASE_URL}/rest/v1/${path}`, { headers: authHeaders(), signal: ctl ? ctl.signal : undefined });
      return r.ok ? await r.json() : null;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  };
  const load = async () => {
    setLoadError(false);
    try {
      const sid = encodeURIComponent(s.id);
      const [reviews, amenities, sum] = await Promise.all([
        get(`station_reviews?station_id=eq.${sid}&order=created_at.desc&limit=10&select=id,user_id,rating,comment,created_at`),
        get(`station_amenities?station_id=eq.${sid}&select=amenity`),
        get(`station_rating_summary?station_id=eq.${sid}`),
      ]);
      if (reviews === null && amenities === null && sum === null) setLoadError(true);
      const list = Array.isArray(reviews) ? reviews : [];
      setInfo({
        reviewsAvailable: Array.isArray(reviews),
        reviews: list,
        amenities: Array.isArray(amenities) ? amenities.map((a) => a.amenity) : [],
        amenitiesOk: Array.isArray(amenities),
        summary: Array.isArray(sum) && sum[0] ? sum[0] : null,
      });
      const mine = userId ? list.find((r) => r.user_id === userId) : null;
      if (mine) { setMyRating(mine.rating); setMyComment(mine.comment || ""); }
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { setMsg(""); load(); }, [s.id]);

  const submitReview = async () => {
    if (!myRating) { setMsg("Tap a star to rate."); return; }
    setBusy(true); setMsg("");
    try {
      const res = await fetch(`${ctx.SUPABASE_URL}/rest/v1/station_reviews?on_conflict=station_id,user_id`, {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ station_id: Number(s.id), user_id: userId, rating: myRating, comment: (myComment || "").trim() || null }),
      });
      if (res.ok) { setMsg("Thank you. Your review is saved."); await load(); }
      else if (res.status === 401 || res.status === 403) setMsg("You can review a station after you have completed a charge there.");
      else setMsg("Could not save your review. Please try again.");
    } catch (e) { setMsg("Could not save your review. Check your connection."); }
    setBusy(false);
  };
  const deleteReview = async () => {
    const mine = info?.reviews.find((r) => r.user_id === userId);
    if (!mine) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch(`${ctx.SUPABASE_URL}/rest/v1/station_reviews?id=eq.${mine.id}`, { method: "DELETE", headers: authHeaders() });
      if (res.ok) { setMyRating(0); setMyComment(""); setMsg("Review removed."); await load(); }
      else setMsg("Could not remove your review.");
    } catch (e) { setMsg("Could not remove your review."); }
    setBusy(false);
  };

  const { price, kw } = chargerSummary(rows);
  const status = stationStatus(s, rows);
  const plugs = plugInfo(s, rows);
  const sumData = (info && info.summary) || summary;
  const total = sumData ? Number(sumData.review_count) : 0;
  const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
  const km = route ? route.distanceKm : distanceKm;
  const batteryKmLeft = battery && vehicle?.estimated_range ? Math.round(Number(vehicle.estimated_range) * battery.pct / 100) : null;

  const connectors = (rows || []).map((c, i) => {
    const raw = String(c.status || "").toLowerCase();
    let state = null;
    if (/avail|idle|free/.test(raw)) state = "Available";
    else if (/charg|busy|occup|prepar|reserv/.test(raw)) state = "Busy";
    else if (/fault|unavail|offline|out/.test(raw)) state = "Unavailable";
    else if (raw) state = c.status;
    return {
      key: c.id ?? i,
      type: c.connector_type || c.connector || c.plug_type || c.socket_type || "Connector type not listed",
      kw: c.power_kw || c.max_power_kw || null,
      state,
      lastSeen: c.last_heartbeat || c.last_status_update || null,
      online: c.online,
    };
  });

  const tile = (label, value, sub) => (
    <div style={{ flex: 1, background: P.tile, borderRadius: 16, padding: "14px 10px", textAlign: "center", minWidth: 0 }}>
      <div style={{ fontWeight: 800, fontSize: 15 }}>{value}</div>
      <div style={{ fontSize: 11, color: P.muted, marginTop: 4 }}>{label}</div>
      {sub && <div style={{ fontSize: 10, color: P.subtle, marginTop: 2 }}>{sub}</div>}
    </div>
  );

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 5000, background: P.pageBg, display: "flex", flexDirection: "column", color: P.text, fontFamily: "inherit" }}>
      <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
        <div style={{ position: "relative", height: 250, background: s.photo_url ? "#cbd5e1" : `linear-gradient(135deg, ${BLUE}22, #dbeafe)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {s.photo_url
            ? <img src={s.photo_url} alt={s.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
            : <span dangerouslySetInnerHTML={{ __html: boltSvg(BLUE).replace('width="18" height="18"', 'width="56" height="56"') }} />}
          <button onClick={onClose} aria-label="Back"
            style={{ position: "absolute", left: 14, top: "calc(14px + env(safe-area-inset-top, 0px))", background: P.sheet, border: "none", borderRadius: 22, padding: "10px 16px", fontSize: 13, fontWeight: 700, color: P.text, cursor: "pointer", boxShadow: "0 4px 14px rgba(0,0,0,0.2)" }}>
            ← Details
          </button>
        </div>

        <div style={{ background: P.headerBg, color: "#fff", borderRadius: "26px 26px 0 0", marginTop: -28, padding: "20px 20px 46px", position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: "50%", background: BLUE, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
              dangerouslySetInnerHTML={{ __html: boltSvg("#fff") }} />
            <div style={{ flex: 1, minWidth: 0, fontWeight: 800, fontSize: 17, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>
            {battery && (
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 16, color: "#38bdf8" }}>{battery.pct}%</div>
                <div style={{ fontSize: 10, color: P.subtle }}>{batteryKmLeft != null ? `${batteryKmLeft} km left` : "battery"}</div>
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 28, marginTop: 18 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 20 }}>{fmtKm(km) || "—"}</div>
              <div style={{ fontSize: 11, color: P.subtle, marginTop: 2 }}>Distance{route ? "" : " (straight line)"}</div>
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 20 }}>{route ? fmtMin(route.durationMin) : "—"}</div>
              <div style={{ fontSize: 11, color: P.subtle, marginTop: 2 }}>Drive time</div>
            </div>
            {sumData && total > 0 && (
              <div>
                <div style={{ fontWeight: 800, fontSize: 20 }}><span style={{ color: "#f59e0b" }}>★</span> {Number(sumData.avg_rating).toFixed(1)}</div>
                <div style={{ fontSize: 11, color: P.subtle, marginTop: 2 }}>{total} review{total === 1 ? "" : "s"}</div>
              </div>
            )}
          </div>
        </div>

        <div style={{ position: "relative", zIndex: 1, background: P.sheet, borderRadius: "26px 26px 0 0", marginTop: -24, padding: "26px 18px 24px", minHeight: 300 }}>
          <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 14 }}>Overview</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <div style={{ width: 40, height: 40, borderRadius: "50%", background: P.tile, display: "flex", alignItems: "center", justifyContent: "center" }}><PinIcon color={P.muted} size={19} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{s.address || s.name}</div>
              <div style={{ fontSize: 12, color: P.muted, marginTop: 2 }}>{s.city || "Ghana"}</div>
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: statusColor(status), background: `${statusColor(status)}14`, borderRadius: 20, padding: "5px 12px" }}>● {status}</span>
          </div>

          <div style={{ display: "flex", gap: 10, marginBottom: 6 }}>
            {tile("Power", kw ? `${kw} kW` : "—", kw ? null : "not listed")}
            {tile("Plugs available", plugs ? `${plugs.open}/${plugs.total}` : "—")}
            {tile("Price per kWh", price ? fmtGHS(price) : "—", price ? null : "not listed")}
          </div>

          <div style={{ fontWeight: 800, fontSize: 15, margin: "22px 0 10px" }}>Connectors</div>
          {connectors.length === 0 ? (
            <div style={{ background: P.tile2, borderRadius: 14, padding: "12px 14px", fontSize: 12, color: P.muted }}>Connector details aren't listed for this station yet.</div>
          ) : connectors.map((c) => (
            <div key={c.key} onClick={() => setConn(c)} role="button" style={{ background: P.tile2, borderRadius: 14, padding: "12px 14px", marginBottom: 8, display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: P.sheet, display: "flex", alignItems: "center", justifyContent: "center" }} dangerouslySetInnerHTML={{ __html: boltSvg(BLUE) }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{c.type}</div>
                <div style={{ fontSize: 11, color: P.muted, marginTop: 2 }}>{c.kw ? `${c.kw} kW` : "Power not listed"}</div>
              </div>
              {c.state && <span style={{ fontSize: 11, fontWeight: 700, color: c.state === "Available" ? "#16a34a" : c.state === "Busy" ? "#dc2626" : "#64748b" }}>● {c.state}</span>}
              <span style={{ color: P.subtle, fontSize: 18, marginLeft: 2 }}>›</span>
            </div>
          ))}

          <div style={{ fontWeight: 800, fontSize: 15, margin: "22px 0 10px" }}>Amenities</div>
          {(() => {
            const have = (info && info.amenities) || [];
            const listed = !!s.amenities_listed || have.length > 0;
            if (loading) return <div style={{ fontSize: 12, color: P.subtle }}>Loading…</div>;
            if (loadError || (info && info.amenitiesOk === false)) return <div onClick={() => { setLoading(true); load(); }} style={{ fontSize: 12, color: BLUE, fontWeight: 700, cursor: "pointer" }}>Couldn't load amenities. Tap to try again.</div>;
            if (!listed) return <div style={{ fontSize: 12, color: P.subtle }}>The owner hasn't listed this station's amenities yet.</div>;
            const known = AMENITY_OPTIONS.map((a) => a.key);
            const extra = have.filter((k) => !known.includes(k));
            return (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {AMENITY_OPTIONS.map((a) => <AmenityChip key={a.key} icon={a.icon} label={a.label} on={have.includes(a.key)} P={P} />)}
                {extra.map((k) => <AmenityChip key={k} icon="fa-circle-check" label={AMENITY_LABELS[k] || k} on P={P} />)}
              </div>
            );
          })()}

          <div style={{ fontWeight: 800, fontSize: 15, margin: "22px 0 10px" }}>Reviews</div>
          {info && !info.reviewsAvailable ? (
            <div style={{ background: P.tile2, borderRadius: 14, padding: "12px 14px", fontSize: 12, color: P.muted }}>Reviews aren't available yet.</div>
          ) : (
            <>
              {sumData && total > 0 && (
                <div style={{ background: P.tile2, borderRadius: 16, padding: 16, marginBottom: 12, display: "flex", alignItems: "center", gap: 16 }}>
                  <div style={{ fontWeight: 800, fontSize: 34, lineHeight: 1 }}>{Number(sumData.avg_rating).toFixed(1)}</div>
                  <div>
                    <Stars value={Number(sumData.avg_rating)} size={14} />
                    <div style={{ fontSize: 11, color: P.muted, marginTop: 4 }}>{total} review{total === 1 ? "" : "s"}</div>
                  </div>
                </div>
              )}
              {info && info.reviews.length === 0 && !loading && <div style={{ fontSize: 12, color: P.subtle }}>No reviews yet.</div>}
              {(info?.reviews || []).map((r) => (
                <div key={r.id} style={{ background: P.tile2, borderRadius: 16, padding: "12px 14px", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 32, height: 32, borderRadius: "50%", background: `${BLUE}1a`, color: BLUE, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 12 }}>E</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{r.user_id === userId ? "You" : "EcoCharge driver"}</div>
                      <div style={{ fontSize: 10, color: P.subtle }}>{timeAgo(r.created_at)}</div>
                    </div>
                    <Stars value={r.rating} size={12} />
                  </div>
                  {r.comment && <div style={{ fontSize: 12, color: P.body, lineHeight: 1.6, marginTop: 8 }}>{r.comment}</div>}
                </div>
              ))}
              <div style={{ fontWeight: 700, fontSize: 14, margin: "16px 0 8px" }}>{info?.reviews.some((r) => r.user_id === userId) ? "Your review" : "Rate this station"}</div>
              {userId ? (
                <div style={{ background: P.tile2, borderRadius: 16, padding: 14 }}>
                  <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} onClick={() => setMyRating(n)} aria-label={`${n} star`} style={{ background: "none", border: "none", fontSize: 28, cursor: "pointer", padding: 0, color: n <= myRating ? "#f59e0b" : P.track }}>★</button>
                    ))}
                  </div>
                  <textarea value={myComment} onChange={(e) => setMyComment(e.target.value)} maxLength={500} rows={3} placeholder="How did charging go? (optional)"
                    style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${P.border}`, borderRadius: 12, padding: 10, fontSize: 16, fontFamily: "inherit", resize: "none", background: P.sheet, color: P.text }} />
                  <div style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <button onClick={submitReview} disabled={busy} style={{ background: BLUE, color: "#fff", border: "none", borderRadius: 20, padding: "10px 22px", fontWeight: 800, fontSize: 13, cursor: "pointer", opacity: busy ? 0.7 : 1 }}>{busy ? "Saving…" : "Submit"}</button>
                    {info?.reviews.some((r) => r.user_id === userId) && <button onClick={deleteReview} disabled={busy} style={{ background: "none", border: "none", color: "#dc2626", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Delete</button>}
                  </div>
                  {msg && <div style={{ fontSize: 12, color: P.muted, marginTop: 10, lineHeight: 1.5 }}>{msg}</div>}
                  <div style={{ fontSize: 10, color: P.subtle, marginTop: 8 }}>Reviews are open to drivers who have completed a charge at this station.</div>
                </div>
              ) : <div style={{ fontSize: 12, color: P.subtle }}>Sign in to leave a review.</div>}
            </>
          )}
          <div style={{ height: 24 }} />
        </div>
      </div>

      <div style={{ background: P.sheet, borderTop: `1px solid ${P.border}`, padding: "12px 18px calc(14px + env(safe-area-inset-bottom, 0px))", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <div style={{ flex: "1 1 100%", minWidth: 0 }}>
          {price ? (
            <div style={{ fontWeight: 800, fontSize: 20 }}>{fmtGHS(price)}<span style={{ fontSize: 12, fontWeight: 500, color: P.muted }}> /kWh</span></div>
          ) : (
            <div>
              <div style={{ fontSize: 11, color: P.muted }}>Price per kWh</div>
              <div style={{ fontWeight: 800, fontSize: 15, color: P.body }}>Not listed</div>
            </div>
          )}
        </div>
        <button onClick={() => onReserve && onReserve({ station: s, vehicle })}
          style={{ flex: "1 1 auto", background: P.tile, color: P.text, border: "none", borderRadius: 30, padding: "13px 12px", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
          Reserve
        </button>
        <button onClick={() => onChargeNow && onChargeNow({ station: s, rows, vehicle })} style={{ flex: "1 1 auto", background: BLUE, color: "#fff", border: "none", borderRadius: 30, padding: "13px 12px", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>Charge now</button><a href={navUrl} onClick={(e) => { e.preventDefault(); onNavigate && onNavigate({ name: s.name, lat: Number(s.lat), lng: Number(s.lng) }); }} target="_blank" rel="noopener noreferrer"
          style={{ flex: "1 1 auto", justifyContent: "center", display: "flex", alignItems: "center", gap: 8, background: BLUE, color: "#fff", borderRadius: 30, padding: "13px 12px", fontWeight: 800, fontSize: 14, textDecoration: "none" }}>
          Directions <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><path d="M3 11 21 3l-8 18-2-8z" /></svg>
        </a>
      </div>

      {conn && (() => {
        const key = connectorKey(conn.type);
        const info2 = key ? CONNECTOR_INFO[key] : null;
        const carKey = connectorKey(vehicle?.connector_type);
        const compat = !vehicle ? { tone: "muted", text: "Add your vehicle to check that this connector fits your car." }
          : !carKey ? { tone: "muted", text: `We don't know which connector ${vehicle.nickname || "your vehicle"} uses. Add it in My Vehicles to check.` }
          : !key ? { tone: "muted", text: "This station hasn't listed its connector type yet." }
          : carKey === key ? { tone: "good", text: `Fits your ${vehicle.nickname || "vehicle"}.` }
          : { tone: "bad", text: `Does not fit your ${vehicle.nickname || "vehicle"}, which uses ${CONNECTOR_INFO[carKey].name}.` };
        const toneColor = compat.tone === "good" ? "#16a34a" : compat.tone === "bad" ? "#dc2626" : P.muted;
        const stateText = conn.state === "Available" ? "Free to use now."
          : conn.state === "Busy" ? "In use right now."
          : conn.state === "Unavailable" ? `Not available. It is offline or not connected${conn.lastSeen ? `, last seen ${fmtAgo(conn.lastSeen)}` : ""}.`
          : "Status unknown.";
        return (
          <div onClick={() => setConn(null)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 10, display: "flex", alignItems: "flex-end" }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", background: P.sheet, borderRadius: "24px 24px 0 0", padding: "20px 20px calc(24px + env(safe-area-inset-bottom, 0px))", color: P.text }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                <div style={{ width: 44, height: 44, borderRadius: 14, background: P.tile, display: "flex", alignItems: "center", justifyContent: "center" }} dangerouslySetInnerHTML={{ __html: boltSvg(BLUE).replace('width="18" height="18"', 'width="26" height="26"') }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 800, fontSize: 18 }}>{info2 ? info2.name : conn.type}</div>
                  <div style={{ fontSize: 12, color: P.muted, marginTop: 2 }}>{conn.kw ? `${conn.kw} kW` : "Power not listed"}</div>
                </div>
                <button onClick={() => setConn(null)} style={{ background: P.tile, border: "none", borderRadius: 20, padding: "7px 14px", fontWeight: 700, fontSize: 12, color: P.text, cursor: "pointer" }}>Close</button>
              </div>
              <div style={{ background: P.tile2, borderRadius: 14, padding: "12px 14px", marginBottom: 10 }}>
                <div style={{ fontSize: 11, color: P.subtle, marginBottom: 4 }}>Status</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: conn.state === "Available" ? "#16a34a" : conn.state === "Busy" ? "#dc2626" : P.muted }}>● {conn.state || "Unknown"}</div>
                <div style={{ fontSize: 12, color: P.body, marginTop: 4, lineHeight: 1.6 }}>{stateText}</div>
              </div>
              <div style={{ background: P.tile2, borderRadius: 14, padding: "12px 14px", marginBottom: 10 }}>
                <div style={{ fontSize: 11, color: P.subtle, marginBottom: 4 }}>Does it fit your car?</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: toneColor, lineHeight: 1.5 }}>{compat.tone === "good" ? "✓ " : compat.tone === "bad" ? "✕ " : ""}{compat.text}</div>
              </div>
              {info2 && (
                <div style={{ fontSize: 12, color: P.body, lineHeight: 1.7 }}>
                  <strong style={{ color: P.text }}>About {info2.name}:</strong> {info2.about}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>,
    document.body
  );
}

// ── MAIN SCREEN ────────────────────────────────────────────────
export default function NearestChargers({ T, user, getToken, SUPABASE_URL, SUPABASE_ANON, onReserve, onChargeNow, onBack, onPlanTrip, bottomOffset = 0 }) {
  const dark = isDarkTheme(T);
  const P = makePalette(dark);
  const ctx = useMemo(() => ({ SUPABASE_URL, SUPABASE_ANON, getToken }), [SUPABASE_URL, SUPABASE_ANON, getToken]);
  const rget = async (path) => {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${(getToken && getToken()) || SUPABASE_ANON}` } });
      return r.ok ? await r.json() : null;
    } catch (e) { return null; }
  };

  const [pos, setPos] = useState(null);
  const [locError, setLocError] = useState("");
  const [stations, setStations] = useState(null); // null while loading
  const [chargers, setChargers] = useState({});
  const [ratings, setRatings] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [routes, setRoutes] = useState({});
  const [detail, setDetail] = useState(null); const [navDest, setNavDest] = useState(null); const [chargeFor, setChargeFor] = useState(null);
  const [vehicle, setVehicle] = useState(null);
  const [mapReady, setMapReady] = useState(false);
  const [placeName, setPlaceName] = useState("");
  const placeFetched = useRef(false);

  const mapEl = useRef(null);
  const mapInst = useRef(null);
  const routeLayer = useRef(null);
  const pinLayer = useRef(null);
  const carMarker = useRef(null);
  const carousel = useRef(null);
  const scrollTimer = useRef(null);
  const posRef = useRef(null);
  const routeReq = useRef({});

  const battery = useMemo(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(BATTERY_KEY) || "null");
      return raw && raw.updatedAt ? { pct: raw.pct } : null;
    } catch (e) { return null; }
  }, []);

  // 1) where is the driver
  useEffect(() => {
    if (!navigator.geolocation) { setLocError("This browser can't share your location."); return; }
    const smooth = createLocationFilter();
    const onOk = (p) => {
      const s = smooth({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
      if (!s) return;
      setLocError("");
      setPos((prev) => (prev && prev.lat === s.lat && prev.lng === s.lng ? prev : { lat: s.lat, lng: s.lng }));
    };
    const onErr = () => setLocError("Turn on location for this site so we can find chargers near you.");
    navigator.geolocation.getCurrentPosition(onOk, onErr, { enableHighAccuracy: true, timeout: 10000 });
    const id = navigator.geolocation.watchPosition(onOk, () => {}, { enableHighAccuracy: true, maximumAge: 5000 });
    return () => navigator.geolocation.clearWatch(id);
  }, []);
  useEffect(() => { posRef.current = pos; }, [pos]);

  // the "where am I" chip above the cards (looked up once, from OpenStreetMap)
  useEffect(() => {
    if (!pos || placeFetched.current) return;
    placeFetched.current = true;
    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${pos.lat}&lon=${pos.lng}`, { headers: { "Accept-Language": "en" } })
      .then((r) => r.json())
      .then((d) => {
        const a = d?.address || {};
        const area = a.suburb || a.neighbourhood || a.city_district || a.village || a.town;
        const city = a.city || a.town || a.county || a.state;
        const label = [area, city].filter((x, i, arr) => x && arr.indexOf(x) === i).join(", ");
        if (label) setPlaceName(label);
      })
      .catch(() => {});
  }, [!!pos]);

  // 2) stations, chargers, vehicle
  useEffect(() => {
    let off = false;
    (async () => {
      const rows = await rget("stations?select=*");
      if (off) return;
      const list = (Array.isArray(rows) ? rows : [])
        .map((s) => ({ ...s, lat: Number(s.lat), lng: Number(s.lng), open: s.open == null ? null : Number(s.open), bays: s.bays == null ? null : Number(s.bays) }))
        .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
      setStations(list);
      if (list.length) {
        const ids = list.map((s) => s.id).join(",");
        const ch = await rget(`chargers?select=*&station_id=in.(${ids})`);
        if (off) return;
        const by = {};
        (Array.isArray(ch) ? ch : []).forEach((c) => { (by[c.station_id] = by[c.station_id] || []).push(c); });
        setChargers(by);
      }
    })();
    if (user?.id) {
      rget(`user_vehicles?user_id=eq.${user.id}&order=created_at.asc`).then((v) => {
        if (off || !Array.isArray(v) || !v.length) return;
        setVehicle(v.find((x) => x.is_default) || v[0]);
      });
    }
    return () => { off = true; };
  }, []);

  // 3) the cards: nearest first
  const near = useMemo(() => {
    if (!stations) return [];
    const withDist = stations.map((s) => ({ ...s, distanceKm: pos ? haversine(pos.lat, pos.lng, s.lat, s.lng) : null }));
    if (pos) withDist.sort((a, b) => a.distanceKm - b.distanceKm);
    return withDist.slice(0, MAX_STATIONS);
  }, [stations, pos]);
  const nearKey = near.map((s) => s.id).join(",");

  useEffect(() => {
    if (near.length && !near.some((s) => s.id === selectedId)) setSelectedId(near[0].id);
  }, [nearKey]);

  // star ratings for the cards (loaded again when the details page closes,
  // so a new review shows on the card straight away)
  useEffect(() => {
    if (!near.length || detail) return;
    let off = false;
    const list = near.map((s) => encodeURIComponent(s.id)).join(",");
    rget(`station_rating_summary?station_id=in.(${list})`).then((rows) => {
      if (off) return;
      const out = {};
      (Array.isArray(rows) ? rows : []).forEach((r) => { out[String(r.station_id)] = r; });
      setRatings(out);
    });
    return () => { off = true; };
  }, [nearKey, detail]);

  // 4) create the map once
  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then(() => {
      if (cancelled || !mapEl.current || mapInst.current) return;
      const L = window.L;
      const map = L.map(mapEl.current, { attributionControl: false, zoomControl: false, zoomSnap: 0.25 });
      const tiles = L.tileLayer(MAP_TILE_URL, { maxZoom: 19 }).addTo(map);
      if (tiles.getContainer && tiles.getContainer()) tiles.getContainer().style.filter = tileFilterFor(isDarkTheme(T));
      L.control.attribution({ position: "bottomleft", prefix: false }).addAttribution("© OpenStreetMap contributors").addTo(map);
      routeLayer.current = L.layerGroup().addTo(map);
      pinLayer.current = L.layerGroup().addTo(map);
      map.setView(DEFAULT_CENTER, 7);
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
    mapInst.current.eachLayer((layer) => {
      if (layer instanceof L.TileLayer && layer.getContainer && layer.getContainer()) layer.getContainer().style.filter = tileFilterFor(dark);
    });
  }, [mapReady, dark]);

  // 5) the car (driver's position)
  useEffect(() => {
    if (!mapReady || !pos) return;
    const L = window.L;
    if (carMarker.current) carMarker.current.setLatLng([pos.lat, pos.lng]);
    else {
      carMarker.current = L.marker([pos.lat, pos.lng], { icon: L.divIcon({ html: carSvg, className: "", iconSize: [44, 22], iconAnchor: [22, 11] }), interactive: false, zIndexOffset: 800 }).addTo(mapInst.current);
    }
  }, [mapReady, pos]);

  // 6) pins
  const pinHtml = (s, active) => {
    const routed = routes[s.id];
    const kmVal = routed ? routed.distanceKm : s.distanceKm;
    const km = kmVal != null ? `<div style="position:absolute;left:50%;top:-22px;transform:translateX(-50%);background:${INK};color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:8px;white-space:nowrap;">${routed ? "" : "~"}${fmtKm(kmVal)}</div>` : "";
    return `<div style="position:relative;width:34px;height:34px;">${km}<div style="width:34px;height:34px;border-radius:12px;background:${active ? BLUE : "#fff"};border:2px solid ${BLUE};box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">${boltSvg(active ? "#fff" : BLUE).replace('width="18" height="18"', 'width="24" height="24"')}</div></div>`;
  };
  useEffect(() => {
    if (!mapReady) return;
    const L = window.L;
    pinLayer.current.clearLayers();
    near.forEach((s) => {
      L.marker([s.lat, s.lng], { icon: L.divIcon({ html: pinHtml(s, s.id === selectedId), className: "", iconSize: [34, 34], iconAnchor: [17, 17] }), zIndexOffset: s.id === selectedId ? 700 : 500 })
        .on("click", () => chooseStation(s.id, true))
        .addTo(pinLayer.current);
    });
  }, [mapReady, nearKey, selectedId, routes[selectedId]]);

  // when we have no location, show all the stations we found
  useEffect(() => {
    if (!mapReady || pos || !near.length) return;
    const L = window.L;
    mapInst.current.fitBounds(L.latLngBounds(near.map((s) => [s.lat, s.lng])), { padding: [50, 50], maxZoom: 13 });
  }, [mapReady, nearKey, !!pos]);

  // 7) the road route to the selected station
  useEffect(() => {
    if (!selectedId || !pos) return;
    if (routes[selectedId]) return;
    const s = near.find((x) => x.id === selectedId);
    if (!s) return;
    const origin = posRef.current || pos;
    const reqId = (routeReq.current[selectedId] = (routeReq.current[selectedId] || 0) + 1);
    getRoute(origin, { lat: s.lat, lng: s.lng })
      .then((r) => { if (routeReq.current[selectedId] === reqId) setRoutes((prev) => ({ ...prev, [selectedId]: r })); })
      .catch(() => {});
  }, [selectedId, !!pos, nearKey]);

  // draw the selected route and frame it above the cards
  useEffect(() => {
    if (!mapReady) return;
    const L = window.L, map = mapInst.current;
    routeLayer.current.clearLayers();
    const r = routes[selectedId];
    if (!r) return;
    L.polyline(r.coords, { color: "#ffffff", weight: 10, opacity: 1, lineCap: "round", lineJoin: "round" }).addTo(routeLayer.current);
    L.polyline(r.coords, { color: BLUE, weight: 5, opacity: 1, lineCap: "round", lineJoin: "round" }).addTo(routeLayer.current);
    map.invalidateSize();
    map.fitBounds(L.latLngBounds(r.coords), { paddingTopLeft: [40, 150], paddingBottomRight: [40, 250 + bottomOffset] });
  }, [mapReady, selectedId, routes[selectedId]]);

  // selecting a station (from a pin or from swiping the cards)
  const chooseStation = (id, scrollCard) => {
    setSelectedId(id);
    if (scrollCard) {
      const el = carousel.current?.querySelector(`[data-stop="${id}"]`);
      if (el) el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  };
  useEffect(() => { try { const v = sessionStorage.getItem("eco_focus_station"); if (!v || !near.length) return; sessionStorage.removeItem("eco_focus_station"); const st = near.find((x) => String(x.id) === v); if (st) setTimeout(() => chooseStation(st.id, true), 300); } catch (e) { /* open on the nearest */ } }, [nearKey]);
  const onCarouselScroll = () => {
    clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      const box = carousel.current; if (!box) return;
      const mid = box.getBoundingClientRect().left + box.clientWidth / 2;
      let best = null, bestD = Infinity;
      box.querySelectorAll("[data-stop]").forEach((el) => {
        const r = el.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - mid);
        if (d < bestD) { bestD = d; best = el.getAttribute("data-stop"); }
      });
      const st = near.find((x) => String(x.id) === best);
      if (st && st.id !== selectedId) setSelectedId(st.id);
    }, 120);
  };

  const recenter = () => {
    if (!mapInst.current) return;
    if (pos) mapInst.current.setView([pos.lat, pos.lng], Math.max(mapInst.current.getZoom(), 14), { animate: true });
  };

  const topY = "calc(14px + env(safe-area-inset-top, 0px))";
  const detailStation = detail ? near.find((s) => s.id === detail) || (stations || []).find((s) => s.id === detail) : null;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: P.mapBg, overflow: "hidden" }}>
      <div ref={mapEl} style={{ position: "absolute", inset: 0 }} />

      <div style={{ position: "absolute", left: 12, top: topY, zIndex: 1000 }}>
        <button onClick={onBack}
          style={{ display: "flex", alignItems: "center", gap: 10, background: P.sheet, border: "none", borderRadius: 24, padding: "11px 18px 11px 14px", fontSize: 14, fontWeight: 700, color: P.text, boxShadow: "0 4px 14px rgba(0,0,0,0.22)", cursor: "pointer" }}>
          <span style={{ fontSize: 16 }}>←</span> Nearest chargers
        </button>
      </div>

      <div style={{ position: "absolute", right: 12, top: topY, zIndex: 1000, display: "flex", flexDirection: "column", gap: 10 }}>
        {onPlanTrip && (
          <IconBtn P={P} label="Plan a trip" onClick={onPlanTrip}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={P.text} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="5" r="2.5" /><path d="M8.5 19H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" /></svg>
          </IconBtn>
        )}
        <IconBtn P={P} label="Zoom in" onClick={() => mapInst.current && mapInst.current.zoomIn()}>+</IconBtn>
        <IconBtn P={P} label="Zoom out" onClick={() => mapInst.current && mapInst.current.zoomOut()}>−</IconBtn>
        <IconBtn P={P} label="Centre on me" onClick={recenter}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={P.text} strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
        </IconBtn>
      </div>

      {(locError || stations === null || (stations && stations.length === 0)) && (
        <div style={{ position: "absolute", left: 12, right: 12, top: `calc(72px + env(safe-area-inset-top, 0px))`, zIndex: 1000, background: P.sheet, borderRadius: 16, padding: "12px 14px", fontSize: 12, color: P.body, boxShadow: "0 4px 14px rgba(0,0,0,0.2)", lineHeight: 1.6 }}>
          {stations === null ? "Loading chargers…" : stations.length === 0 ? "No stations with a location are listed yet." : locError}
        </div>
      )}

      {near.length > 0 && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: `calc(${12 + bottomOffset}px + env(safe-area-inset-bottom, 0px))`, zIndex: 1000 }}>
        {placeName && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
            <div style={{ background: INK, color: "#fff", borderRadius: 22, padding: "9px 16px", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 8, maxWidth: "86%", boxShadow: "0 4px 14px rgba(0,0,0,0.3)" }}>
              <PinIcon color="#ffffff" size={16} /><span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{placeName}</span>
            </div>
          </div>
        )}
        <div ref={carousel} onScroll={onCarouselScroll}
          style={{ display: "flex", gap: 10, overflowX: "auto", scrollSnapType: "x mandatory", padding: "0 10px", scrollbarWidth: "none" }}>
          {near.map((s) => {
            const rows = chargers[s.id] || [];
            const { price } = chargerSummary(rows);
            const plugs = plugInfo(s, rows);
            const rt = ratings[String(s.id)];
            const rc = rt ? Number(rt.review_count) : 0;
            const route = routes[s.id];
            const active = s.id === selectedId;
            return (
              <div key={s.id} data-stop={s.id} onClick={() => { chooseStation(s.id, false); setDetail(s.id); }}
                style={{ flex: "0 0 88%", scrollSnapAlign: "center", background: P.sheet, borderRadius: 22, padding: 12, boxShadow: "0 10px 28px rgba(0,0,0,0.28)", cursor: "pointer", border: active ? `2px solid ${BLUE}` : "2px solid transparent", boxSizing: "border-box" }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <div style={{ width: 84, height: 68, borderRadius: 14, overflow: "hidden", background: `${BLUE}14`, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {s.photo_url
                      ? <img src={s.photo_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                      : <span dangerouslySetInnerHTML={{ __html: boltSvg(BLUE).replace('width="18" height="18"', 'width="30" height="30"') }} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 15, color: P.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</div>
                    <div style={{ fontSize: 12, marginTop: 4, color: P.body }}>
                      <span style={{ color: BLUE, fontWeight: 700 }}>{price ? `${fmtGHS(price)}/kWh` : "Price not listed"}</span>
                      {plugs ? ` · ${plugs.open}/${plugs.total} plugs` : ""}
                    </div>
                    <div style={{ fontSize: 12, marginTop: 3, color: P.muted, display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap", overflow: "hidden" }}>
                      {rc > 0
                        ? <><span style={{ color: "#f59e0b", fontSize: 13 }}>★</span><span style={{ fontWeight: 700, color: P.body }}>{Number(rt.avg_rating).toFixed(1)}</span></>
                        : <span>No reviews yet</span>}
                      <span>·</span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{route ? `${fmtMin(route.durationMin)} drive` : s.distanceKm != null ? `${fmtKm(s.distanceKm)} away` : s.city || ""}</span>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, background: P.tile, borderRadius: 16, padding: "8px 8px 8px 12px" }}>
                  <PinIcon color={P.muted} size={18} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 10, color: P.subtle }}>Location</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: P.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.address || s.city || s.name}</div>
                  </div>
                  <button onClick={(e) => { e.stopPropagation(); setChargeFor({ station: s, rows: chargers[s.id] || [], vehicle }); }} aria-label="Charge now" style={{ width: 40, height: 40, borderRadius: "50%", background: BLUE, border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22v-5" /><path d="M9 8V2" /><path d="M15 8V2" /><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" /></svg></button><button onClick={(e) => { e.stopPropagation(); onReserve && onReserve({ station: s, vehicle }); }} aria-label="Reserve"
                    style={{ width: 40, height: 40, borderRadius: "50%", background: P.sheet, border: `1px solid ${P.border}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
                    <CalendarIcon color={P.muted} size={18} />
                  </button>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`} target="_blank" rel="noopener noreferrer" aria-label="Directions" onClick={(e) => { e.stopPropagation(); e.preventDefault(); setNavDest({ name: s.name, lat: Number(s.lat), lng: Number(s.lng) }); }}
                    style={{ width: 40, height: 40, borderRadius: "50%", background: BLUE, display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M3 11 21 3l-8 18-2-8z" /></svg>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
        </div>
      )}

      {chargeFor && createPortal(<ChargeNowSheet station={chargeFor.station} rows={chargeFor.rows} P={P} BLUE={BLUE} userId={user?.id} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON} getToken={getToken} onClose={() => setChargeFor(null)} onStart={(w) => { setChargeFor(null); onChargeNow && onChargeNow(w); }} />, document.body)}{navDest && createPortal(<NavigationScreen T={T} dest={navDest} onExit={() => setNavDest(null)} />, document.body)}{detailStation && (
        <StationSheet
          P={P} userId={user?.id || null} s={detailStation} rows={chargers[detailStation.id] || []} summary={ratings[String(detailStation.id)] || null}
          route={routes[detailStation.id] || null} distanceKm={detailStation.distanceKm}
          battery={battery} vehicle={vehicle} ctx={ctx} onReserve={onReserve} onNavigate={(d) => { setDetail(null); setNavDest(d); }} onChargeNow={(x) => { setDetail(null); setChargeFor(x); }} onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
}
export { haversine, fmtKm, fmtMin, fmtGHS, boltSvg, chargerSummary, plugInfo, makePalette, isDarkTheme, getRoute, BLUE };
