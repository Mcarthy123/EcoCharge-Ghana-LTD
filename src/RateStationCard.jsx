// src/RateStationCard.jsx
// "Rate this station" card for the Charging Complete screen. Looks up the station of the charger that was
// used, then saves one review per driver (the database only allows it after a completed charge there).
import { useState, useEffect } from "react";

export default function RateStationCard({ T, chargerId, stationName, user, url, anon, token }) {
  const [stationId, setStationId] = useState(null);
  const [looked, setLooked] = useState(false);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState("");
  const headers = () => ({ apikey: anon, Authorization: `Bearer ${token || anon}` });

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        if (!url || !chargerId) { setLooked(true); return; }
        const r = await fetch(`${url}/rest/v1/chargers?id=eq.${encodeURIComponent(chargerId)}&select=station_id`, { headers: headers() });
        const j = r.ok ? await r.json() : [];
        if (!dead) setStationId(Array.isArray(j) && j[0] ? j[0].station_id : null);
      } catch (e) { /* shown below as unavailable */ }
      if (!dead) setLooked(true);
    })();
    return () => { dead = true; };
  }, [chargerId]);

  const submit = async () => {
    if (!stars) { setMsg("Tap a star to rate."); return; }
    setBusy(true); setMsg("");
    try {
      const res = await fetch(`${url}/rest/v1/station_reviews?on_conflict=station_id,user_id`, {
        method: "POST",
        headers: { ...headers(), "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ station_id: Number(stationId), user_id: user?.id, rating: stars, comment: comment.trim() || null }),
      });
      if (res.ok) setDone(true);
      else if (res.status === 401 || res.status === 403) setMsg("We could not find a completed charge at this station yet. Please try again in a minute.");
      else setMsg("Could not save your review. Please try again.");
    } catch (e) { setMsg("Could not save your review. Check your connection."); }
    setBusy(false);
  };

  const card = { background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "16px", margin: "16px 0", textAlign: "center" };
  if (!looked) return null;
  if (!stationId || !user?.id) return null;
  if (done) return (
    <div style={card}>
      <div style={{ fontWeight: 800, fontSize: 15, color: T.green }}>Thank you! Your review is saved.</div>
      <div style={{ fontSize: 12, color: T.muted, marginTop: 4 }}>{stationName}</div>
    </div>
  );
  return (
    <div style={card}>
      <div style={{ fontWeight: 800, fontSize: 15, color: T.text }}>Rate this station</div>
      <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>{stationName}</div>
      <div style={{ display: "flex", justifyContent: "center", gap: 6, margin: "10px 0" }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => setStars(n)} aria-label={`${n} star${n > 1 ? "s" : ""}`}
            style={{ background: "none", border: "none", fontSize: 34, lineHeight: 1, cursor: "pointer", padding: 2, color: n <= stars ? "#f59e0b" : T.border }}>★</button>
        ))}
      </div>
      <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} maxLength={400} placeholder="Add a comment (optional)"
        style={{ width: "100%", boxSizing: "border-box", background: T.bg, color: T.text, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px", fontSize: 13, fontFamily: "inherit", resize: "none" }} />
      {msg ? <div style={{ fontSize: 12, color: T.yellow || "#f59e0b", marginTop: 8 }}>{msg}</div> : null}
      <button onClick={submit} disabled={busy} className="tap"
        style={{ width: "100%", marginTop: 10, background: stars ? `linear-gradient(135deg,${T.green},${T.greenDark})` : T.border, border: "none", borderRadius: 12, padding: "12px", fontSize: 14, fontWeight: 800, color: stars ? "#000" : T.muted, cursor: "pointer", fontFamily: "inherit" }}>
        {busy ? "Saving…" : "Submit review"}
      </button>
    </div>
  );
}
