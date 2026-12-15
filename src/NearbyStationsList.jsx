// src/NearbyStationsList.jsx
// The "Nearby Stations" list on Home. It reads the same stations, chargers and
// review ratings as the Nearest Chargers screen, sorts by distance from the
// driver, and shows the same card look. Tapping a card opens Nearest Chargers.
// Nothing here is made up: if a price, plug count or review is not known,
// the card says so ("Price not listed", "No reviews yet").
import { useState, useEffect, useMemo } from "react";
import { haversine, fmtKm, fmtMin, fmtGHS, boltSvg, chargerSummary, plugInfo, makePalette, isDarkTheme, getRoute, BLUE } from "./NearestChargers.jsx";

export default function NearbyStationsList({ T, SUPABASE_URL, SUPABASE_ANON, getToken, search, limit = 3, onOpen }) {
  const dark = isDarkTheme(T);
  const P = makePalette(dark);

  const [pos, setPos] = useState(null);
  const [locOff, setLocOff] = useState(false);
  const [stations, setStations] = useState(null); // null while loading
  const [chargers, setChargers] = useState({});
  const [ratings, setRatings] = useState({});
  const [route, setRoute] = useState(null); // drive time for the nearest one only

  const rget = async (path) => {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${(getToken && getToken()) || SUPABASE_ANON}` } });
      return r.ok ? await r.json() : null;
    } catch (e) { return null; }
  };

  // where is the driver (one look, no live tracking needed on Home)
  useEffect(() => {
    if (!navigator.geolocation) { setLocOff(true); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setLocOff(true),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  // stations and their chargers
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
    return () => { off = true; };
  }, []);

  // nearest first (and filtered when the person is searching)
  const near = useMemo(() => {
    if (!stations) return [];
    const q = String(search || "").trim().toLowerCase();
    let list = stations.map((s) => ({ ...s, distanceKm: pos ? haversine(pos.lat, pos.lng, s.lat, s.lng) : null }));
    if (q) list = list.filter((s) => `${s.name || ""} ${s.city || ""} ${s.address || ""}`.toLowerCase().includes(q));
    if (pos) list.sort((a, b) => a.distanceKm - b.distanceKm);
    return list.slice(0, limit);
  }, [stations, pos, search, limit]);
  const nearKey = near.map((s) => s.id).join(",");

  // star ratings for the cards shown
  useEffect(() => {
    if (!near.length) return;
    let off = false;
    const list = near.map((s) => encodeURIComponent(s.id)).join(",");
    rget(`station_rating_summary?station_id=in.(${list})`).then((rows) => {
      if (off) return;
      const out = {};
      (Array.isArray(rows) ? rows : []).forEach((r) => { out[String(r.station_id)] = r; });
      setRatings(out);
    });
    return () => { off = true; };
  }, [nearKey]);

  // drive time for the nearest station, like the selected card on Nearest Chargers
  useEffect(() => {
    if (!pos || !near.length) { setRoute(null); return; }
    let off = false;
    getRoute(pos, near[0]).then((r) => { if (!off) setRoute({ id: near[0].id, durationMin: r.durationMin }); }).catch(() => {});
    return () => { off = true; };
  }, [nearKey, !!pos]);

  if (stations === null) {
    return <div style={{ fontSize: 13, color: T && T.muted ? T.muted : "#94a3b8", padding: "14px 4px" }}>Finding stations near you…</div>;
  }

  return (
    <div>
      {locOff && !pos && (
        <div style={{ fontSize: 12, color: T && T.muted ? T.muted : "#94a3b8", marginBottom: 8 }}>Turn on location to see the stations nearest to you.</div>
      )}
      {near.map((s) => {
        const rows = chargers[s.id] || [];
        const { price } = chargerSummary(rows);
        const plugs = plugInfo(s, rows);
        const rt = ratings[String(s.id)];
        const rc = rt ? Number(rt.review_count) : 0;
        const drive = route && route.id === s.id ? route.durationMin : null;
        return (
          <div key={s.id} className="tap" onClick={() => onOpen && onOpen(s)}
            style={{ background: P.sheet, borderRadius: 22, padding: 12, marginBottom: 10, cursor: "pointer", border: `1px solid ${P.border}`, boxSizing: "border-box" }}>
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
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{drive != null ? `${fmtMin(drive)} drive` : s.distanceKm != null ? `${fmtKm(s.distanceKm)} away` : s.city || ""}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
