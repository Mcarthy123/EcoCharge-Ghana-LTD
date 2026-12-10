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
import { createPortal } from "react-dom";

const BLUE = "#2563eb";
const INK = "#0f172a";
const BATTERY_KEY = "eco_ai_battery_state";
const MAX_STATIONS = 8;
const DEFAULT_CENTER = [7.95, -1.03]; // middle of Ghana, used until we know where the driver is

// Key-free OpenStreetMap tiles by default (same setting as the AI Route Planner).
const MAP_TILE_URL = (import.meta.env && import.meta.env.VITE_MAP_TILE_URL) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const MAP_TILE_FILTER = (import.meta.env && import.meta.env.VITE_MAP_TILE_URL) ? "none" : "grayscale(1) contrast(0.74) brightness(1.2)";

const AMENITY_LABELS = {
  wifi: "Free Wi-Fi", cafe: "Café", shop: "Shop", restroom: "Restroom", security: "24/7 Security",
  parking: "Parking", solar: "Solar powered", lounge: "Waiting lounge", food: "Food",
};

// ── HELPERS ───────────────────────────────────────────────────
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

const Stars = ({ value, size = 13 }) => (
  <span style={{ color: "#f59e0b", fontSize: size, letterSpacing: 1 }}>
    {[1, 2, 3, 4, 5].map((n) => <span key={n} style={{ opacity: n <= Math.round(value) ? 1 : 0.25 }}>★</span>)}
  </span>
);

const IconBtn = ({ children, onClick, label, style }) => (
  <button onClick={onClick} aria-label={label}
    style={{ width: 42, height: 42, borderRadius: "50%", background: "#fff", border: "none", boxShadow: "0 4px 14px rgba(0,0,0,0.22)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: INK, fontSize: 18, fontWeight: 700, ...style }}>
    {children}
  </button>
);

// ── DETAILS PAGE ───────────────────────────────────────────────
function StationSheet({ s, rows, summary, route, distanceKm, battery, vehicle, onClose, onReserve, ctx }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let off = false;
    (async () => {
      const get = async (path) => {
        try {
          const r = await fetch(`${ctx.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: ctx.SUPABASE_ANON, Authorization: `Bearer ${(ctx.getToken && ctx.getToken()) || ctx.SUPABASE_ANON}` } });
          return r.ok ? await r.json() : null;
        } catch (e) { return null; }
      };
      const sid = encodeURIComponent(s.id);
      const [reviews, amenities] = await Promise.all([
        get(`station_reviews?station_id=eq.${sid}&order=created_at.desc&limit=10&select=id,rating,comment,author_name,created_at`),
        get(`station_amenities?station_id=eq.${sid}&select=amenity`),
      ]);
      if (off) return;
      setInfo({
        reviewsAvailable: Array.isArray(reviews),
        reviews: Array.isArray(reviews) ? reviews : [],
        amenities: Array.isArray(amenities) ? amenities.map((a) => a.amenity) : [],
      });
      setLoading(false);
    })();
    return () => { off = true; };
  }, [s.id]);

  const { price, kw } = chargerSummary(rows);
  const status = stationStatus(s, rows);
  const plugs = plugInfo(s, rows);
  const total = summary ? Number(summary.review_count) : 0;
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
    };
  });

  const tile = (label, value, sub) => (
    <div style={{ flex: 1, background: "#f1f5f9", borderRadius: 16, padding: "14px 10px", textAlign: "center", minWidth: 0 }}>
      <div style={{ fontWeight: 800, fontSize: 15 }}>{value}</div>
      <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>{label}</div>
      {sub && <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 2 }}>{sub}</div>}
    </div>
  );

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 5000, background: "#e2e8f0", display: "flex", flexDirection: "column", color: INK, fontFamily: "inherit" }}>
      <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
        <div style={{ position: "relative", height: 250, background: s.photo_url ? "#cbd5e1" : `linear-gradient(135deg, ${BLUE}22, #dbeafe)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {s.photo_url
            ? <img src={s.photo_url} alt={s.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
            : <span dangerouslySetInnerHTML={{ __html: boltSvg(BLUE).replace('width="18" height="18"', 'width="56" height="56"') }} />}
          <button onClick={onClose} aria-label="Back"
            style={{ position: "absolute", left: 14, top: "calc(14px + env(safe-area-inset-top, 0px))", background: "#fff", border: "none", borderRadius: 22, padding: "10px 16px", fontSize: 13, fontWeight: 700, color: INK, cursor: "pointer", boxShadow: "0 4px 14px rgba(0,0,0,0.2)" }}>
            ← Details
          </button>
        </div>

        <div style={{ background: INK, color: "#fff", borderRadius: "26px 26px 0 0", marginTop: -28, padding: "20px 20px 46px", position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: "50%", background: BLUE, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
              dangerouslySetInnerHTML={{ __html: boltSvg("#fff") }} />
            <div style={{ flex: 1, minWidth: 0, fontWeight: 800, fontSize: 17, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>
            {battery && (
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 16, color: "#38bdf8" }}>{battery.pct}%</div>
                <div style={{ fontSize: 10, color: "#94a3b8" }}>{batteryKmLeft != null ? `${batteryKmLeft} km left` : "battery"}</div>
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 28, marginTop: 18 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 20 }}>{fmtKm(km) || "—"}</div>
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>Distance{route ? "" : " (straight line)"}</div>
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 20 }}>{route ? fmtMin(route.durationMin) : "—"}</div>
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>Drive time</div>
            </div>
            {summary && total > 0 && (
              <div>
                <div style={{ fontWeight: 800, fontSize: 20 }}><span style={{ color: "#f59e0b" }}>★</span> {Number(summary.avg_rating).toFixed(1)}</div>
                <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>{total} review{total === 1 ? "" : "s"}</div>
              </div>
            )}
          </div>
        </div>

        <div style={{ position: "relative", zIndex: 1, background: "#fff", borderRadius: "26px 26px 0 0", marginTop: -24, padding: "26px 18px 24px", minHeight: 300 }}>
          <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 14 }}>Overview</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <div style={{ width: 40, height: 40, borderRadius: "50%", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>📍</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{s.address || s.name}</div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{s.city || "Ghana"}</div>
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
            <div style={{ background: "#f8fafc", borderRadius: 14, padding: "12px 14px", fontSize: 12, color: "#64748b" }}>Connector details aren't listed for this station yet.</div>
          ) : connectors.map((c) => (
            <div key={c.key} style={{ background: "#f8fafc", borderRadius: 14, padding: "12px 14px", marginBottom: 8, display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }} dangerouslySetInnerHTML={{ __html: boltSvg(BLUE) }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{c.type}</div>
                <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{c.kw ? `${c.kw} kW` : "Power not listed"}</div>
              </div>
              {c.state && <span style={{ fontSize: 11, fontWeight: 700, color: c.state === "Available" ? "#16a34a" : c.state === "Busy" ? "#dc2626" : "#64748b" }}>● {c.state}</span>}
            </div>
          ))}

          <div style={{ fontWeight: 800, fontSize: 15, margin: "22px 0 10px" }}>Amenities</div>
          {info && info.amenities.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {info.amenities.map((a) => <span key={a} style={{ background: "#f1f5f9", borderRadius: 20, padding: "8px 14px", fontSize: 12, fontWeight: 600 }}>{AMENITY_LABELS[a] || a}</span>)}
            </div>
          ) : <div style={{ fontSize: 12, color: "#94a3b8" }}>{loading ? "Loading…" : "No amenities listed for this station yet."}</div>}

          <div style={{ fontWeight: 800, fontSize: 15, margin: "22px 0 10px" }}>Reviews</div>
          {info && !info.reviewsAvailable ? (
            <div style={{ background: "#f8fafc", borderRadius: 14, padding: "12px 14px", fontSize: 12, color: "#64748b" }}>Reviews aren't available yet.</div>
          ) : (
            <>
              {summary && total > 0 && (
                <div style={{ background: "#f8fafc", borderRadius: 16, padding: 16, marginBottom: 12, display: "flex", alignItems: "center", gap: 16 }}>
                  <div style={{ fontWeight: 800, fontSize: 34, lineHeight: 1 }}>{Number(summary.avg_rating).toFixed(1)}</div>
                  <div>
                    <Stars value={Number(summary.avg_rating)} size={14} />
                    <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>{total} review{total === 1 ? "" : "s"}</div>
                  </div>
                </div>
              )}
              {info && info.reviews.length === 0 && !loading && <div style={{ fontSize: 12, color: "#94a3b8" }}>No reviews yet.</div>}
              {(info?.reviews || []).map((r) => (
                <div key={r.id} style={{ background: "#f8fafc", borderRadius: 16, padding: "12px 14px", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 32, height: 32, borderRadius: "50%", background: `${BLUE}1a`, color: BLUE, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 12 }}>{(r.author_name || "E").slice(0, 1).toUpperCase()}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{r.author_name || "EcoCharge driver"}</div>
                      <div style={{ fontSize: 10, color: "#94a3b8" }}>{timeAgo(r.created_at)}</div>
                    </div>
                    <Stars value={r.rating} size={12} />
                  </div>
                  {r.comment && <div style={{ fontSize: 12, color: "#334155", lineHeight: 1.6, marginTop: 8 }}>{r.comment}</div>}
                </div>
              ))}
            </>
          )}
          <div style={{ height: 24 }} />
        </div>
      </div>

      <div style={{ background: "#fff", borderTop: "1px solid #e2e8f0", padding: "12px 18px calc(14px + env(safe-area-inset-bottom, 0px))", display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {price ? (
            <div style={{ fontWeight: 800, fontSize: 20 }}>{fmtGHS(price)}<span style={{ fontSize: 12, fontWeight: 500, color: "#64748b" }}> /kWh</span></div>
          ) : (
            <div>
              <div style={{ fontSize: 11, color: "#64748b" }}>Price per kWh</div>
              <div style={{ fontWeight: 800, fontSize: 15, color: "#475569" }}>Not listed</div>
            </div>
          )}
        </div>
        <button onClick={() => onReserve && onReserve({ station: s, vehicle })}
          style={{ background: "#f1f5f9", color: INK, border: "none", borderRadius: 30, padding: "13px 18px", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
          Reserve
        </button>
        <a href={navUrl} target="_blank" rel="noopener noreferrer"
          style={{ display: "flex", alignItems: "center", gap: 8, background: BLUE, color: "#fff", borderRadius: 30, padding: "13px 22px", fontWeight: 800, fontSize: 14, textDecoration: "none" }}>
          Directions <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><path d="M3 11 21 3l-8 18-2-8z" /></svg>
        </a>
      </div>
    </div>,
    document.body
  );
}

// ── MAIN SCREEN ────────────────────────────────────────────────
export default function NearestChargers({ user, getToken, SUPABASE_URL, SUPABASE_ANON, onReserve, onBack, onPlanTrip, bottomOffset = 0 }) {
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
  const [detail, setDetail] = useState(null);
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

  // ratings for the cards
  useEffect(() => {
    if (!near.length) return;
    let off = false;
    const list = near.map((s) => `"${String(s.id).replace(/"/g, "")}"`).join(",");
    rget(`station_rating_summary?station_id=in.(${encodeURIComponent(list)})`).then((rows) => {
      if (off) return;
      const out = {};
      (Array.isArray(rows) ? rows : []).forEach((r) => { out[String(r.station_id)] = r; });
      setRatings(out);
    });
    return () => { off = true; };
  }, [nearKey]);

  // 4) create the map once
  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then(() => {
      if (cancelled || !mapEl.current || mapInst.current) return;
      const L = window.L;
      const map = L.map(mapEl.current, { attributionControl: false, zoomControl: false, zoomSnap: 0.25 });
      const tiles = L.tileLayer(MAP_TILE_URL, { maxZoom: 19 }).addTo(map);
      if (tiles.getContainer && tiles.getContainer()) tiles.getContainer().style.filter = MAP_TILE_FILTER;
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
    <div style={{ position: "relative", width: "100%", height: "100%", background: "#e5e7eb", overflow: "hidden" }}>
      <div ref={mapEl} style={{ position: "absolute", inset: 0 }} />

      <div style={{ position: "absolute", left: 12, top: topY, zIndex: 1000 }}>
        <button onClick={onBack}
          style={{ display: "flex", alignItems: "center", gap: 10, background: "#fff", border: "none", borderRadius: 24, padding: "11px 18px 11px 14px", fontSize: 14, fontWeight: 700, color: INK, boxShadow: "0 4px 14px rgba(0,0,0,0.22)", cursor: "pointer" }}>
          <span style={{ fontSize: 16 }}>←</span> Nearest chargers
        </button>
      </div>

      <div style={{ position: "absolute", right: 12, top: topY, zIndex: 1000, display: "flex", flexDirection: "column", gap: 10 }}>
        {onPlanTrip && (
          <IconBtn label="Plan a trip" onClick={onPlanTrip}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="5" r="2.5" /><path d="M8.5 19H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" /></svg>
          </IconBtn>
        )}
        <IconBtn label="Zoom in" onClick={() => mapInst.current && mapInst.current.zoomIn()}>+</IconBtn>
        <IconBtn label="Zoom out" onClick={() => mapInst.current && mapInst.current.zoomOut()}>−</IconBtn>
        <IconBtn label="Centre on me" onClick={recenter}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
        </IconBtn>
      </div>

      {(locError || stations === null || (stations && stations.length === 0)) && (
        <div style={{ position: "absolute", left: 12, right: 12, top: `calc(72px + env(safe-area-inset-top, 0px))`, zIndex: 1000, background: "#fff", borderRadius: 16, padding: "12px 14px", fontSize: 12, color: "#334155", boxShadow: "0 4px 14px rgba(0,0,0,0.2)", lineHeight: 1.6 }}>
          {stations === null ? "Loading chargers…" : stations.length === 0 ? "No stations with a location are listed yet." : locError}
        </div>
      )}

      {near.length > 0 && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: `calc(${12 + bottomOffset}px + env(safe-area-inset-bottom, 0px))`, zIndex: 1000 }}>
        {placeName && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
            <div style={{ background: INK, color: "#fff", borderRadius: 22, padding: "9px 16px", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 8, maxWidth: "86%", boxShadow: "0 4px 14px rgba(0,0,0,0.3)" }}>
              <span>📍</span><span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{placeName}</span>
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
                style={{ flex: "0 0 88%", scrollSnapAlign: "center", background: "#fff", borderRadius: 22, padding: 12, boxShadow: "0 10px 28px rgba(0,0,0,0.28)", cursor: "pointer", border: active ? `2px solid ${BLUE}` : "2px solid transparent", boxSizing: "border-box" }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <div style={{ width: 84, height: 68, borderRadius: 14, overflow: "hidden", background: `${BLUE}14`, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {s.photo_url
                      ? <img src={s.photo_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                      : <span dangerouslySetInnerHTML={{ __html: boltSvg(BLUE).replace('width="18" height="18"', 'width="30" height="30"') }} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 15, color: INK, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</div>
                    <div style={{ fontSize: 12, marginTop: 4, color: "#475569" }}>
                      <span style={{ color: BLUE, fontWeight: 700 }}>{price ? `${fmtGHS(price)}/kWh` : "Price not listed"}</span>
                      {plugs ? ` · ${plugs.open}/${plugs.total} plugs` : ""}
                    </div>
                    <div style={{ fontSize: 12, marginTop: 3, color: "#64748b" }}>
                      {rc > 0 && <><span style={{ color: "#f59e0b" }}>★</span> {Number(rt.avg_rating).toFixed(1)} · </>}
                      {route ? `${fmtMin(route.durationMin)} drive` : s.distanceKm != null ? `${fmtKm(s.distanceKm)} away` : s.city || ""}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, background: "#f1f5f9", borderRadius: 16, padding: "8px 8px 8px 12px" }}>
                  <span style={{ fontSize: 14 }}>📍</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 10, color: "#94a3b8" }}>Location</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: INK, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.address || s.city || s.name}</div>
                  </div>
                  <button onClick={(e) => { e.stopPropagation(); onReserve && onReserve({ station: s, vehicle }); }} aria-label="Reserve"
                    style={{ width: 40, height: 40, borderRadius: "50%", background: "#fff", border: "none", cursor: "pointer", fontSize: 16, boxShadow: "0 2px 8px rgba(0,0,0,0.12)" }}>📅</button>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`} target="_blank" rel="noopener noreferrer" aria-label="Directions" onClick={(e) => e.stopPropagation()}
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

      {detailStation && (
        <StationSheet
          s={detailStation} rows={chargers[detailStation.id] || []} summary={ratings[String(detailStation.id)] || null}
          route={routes[detailStation.id] || null} distanceKm={detailStation.distanceKm}
          battery={battery} vehicle={vehicle} ctx={ctx} onReserve={onReserve} onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
}
