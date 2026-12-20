// src/CarBatteryFeedCard.jsx
// "Car battery feed" card for one vehicle. The driver turns the permission on or off, can send a TEST
// reading (a number they type, labelled as test data), and can delete the saved readings.
// When a reading exists and the permission is on, the shared battery (VehicleLink) is set with
// source "car", so every screen shows "From the car". The real car-maker feed is not connected yet.
import { useState, useEffect } from "react";
import { setBattery, getBattery, ageText } from "./VehicleLink.js";

export default function CarBatteryFeedCard({ T, vehicle, user, url, anon, token }) {
  const [consent, setConsent] = useState(false);
  const [reading, setReading] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [testPct, setTestPct] = useState("");
  const vid = vehicle && vehicle.id;
  const H = () => ({ apikey: anon, Authorization: `Bearer ${token || anon}` });
  const J = () => ({ ...H(), "Content-Type": "application/json" });

  const load = async () => {
    if (!url || !vid) return;
    try {
      const [v, r] = await Promise.all([
        fetch(`${url}/rest/v1/user_vehicles?id=eq.${vid}&select=battery_feed_consent`, { headers: H() }).then((x) => (x.ok ? x.json() : [])),
        fetch(`${url}/rest/v1/vehicle_battery_readings?vehicle_id=eq.${vid}&order=recorded_at.desc&limit=1&select=soc_pct,range_km,capacity_kwh,is_test,provider,recorded_at`, { headers: H() }).then((x) => (x.ok ? x.json() : [])),
      ]);
      const on = !!(v[0] && v[0].battery_feed_consent);
      const rd = r[0] || null;
      setConsent(on);
      setReading(rd);
      if (on && rd && rd.soc_pct != null) {
        const t = Date.parse(rd.recorded_at);
        const b = getBattery();
        if (!b.updatedAt || t > b.updatedAt) setBattery(Number(rd.soc_pct), "car");
      }
    } catch (e) { /* the card just shows no data */ }
    setLoaded(true);
  };
  useEffect(() => { setLoaded(false); setMsg(""); load(); }, [vid]);

  const toggle = async () => {
    const next = !consent;
    setBusy(true); setMsg("");
    try {
      const res = await fetch(`${url}/rest/v1/user_vehicles?id=eq.${vid}`, {
        method: "PATCH", headers: { ...J(), Prefer: "return=minimal" },
        body: JSON.stringify({ battery_feed_consent: next, battery_feed_consent_at: next ? new Date().toISOString() : null }),
      });
      if (res.ok) { setConsent(next); if (next) await load(); } else setMsg("Could not save this choice. Please try again.");
    } catch (e) { setMsg("Could not save this choice. Check your connection."); }
    setBusy(false);
  };

  const sendTest = async () => {
    const p = Number(testPct);
    if (testPct === "" || !(p >= 0 && p <= 100)) { setMsg("Type a battery % from 0 to 100."); return; }
    setBusy(true); setMsg("");
    try {
      const res = await fetch(`${url}/rest/v1/vehicle_battery_readings`, {
        method: "POST", headers: { ...J(), Prefer: "return=minimal" },
        body: JSON.stringify({ vehicle_id: vid, user_id: user && user.id, soc_pct: p, provider: "test", is_test: true }),
      });
      if (res.ok) { setTestPct(""); await load(); setMsg("Test reading saved."); } else setMsg("Could not save the test reading.");
    } catch (e) { setMsg("Could not save the test reading. Check your connection."); }
    setBusy(false);
  };

  const erase = async () => {
    setBusy(true); setMsg("");
    try {
      const res = await fetch(`${url}/rest/v1/vehicle_battery_readings?vehicle_id=eq.${vid}`, { method: "DELETE", headers: H() });
      if (res.ok) { setReading(null); setMsg("Your saved readings were deleted."); } else setMsg("Could not delete the readings.");
    } catch (e) { setMsg("Could not delete the readings. Check your connection."); }
    setBusy(false);
  };

  if (!vid || !user || !user.id) return null;
  const card = { background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "16px", marginBottom: 16 };
  const small = { fontSize: 12, color: T.muted, lineHeight: 1.5 };
  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 15, color: T.text }}>Car battery feed</div>
          <div style={small}>Read this car's battery level from the car maker</div>
        </div>
        <button onClick={toggle} disabled={busy || !loaded} aria-pressed={consent} aria-label="Allow reading this car's battery"
          style={{ width: 52, height: 30, borderRadius: 15, border: "none", cursor: "pointer", position: "relative", flexShrink: 0, background: consent ? T.green : T.border }}>
          <span style={{ position: "absolute", top: 3, left: consent ? 25 : 3, width: 24, height: 24, borderRadius: "50%", background: "#fff", transition: "left .15s" }} />
        </button>
      </div>
      <div style={{ ...small, marginTop: 10 }}>
        This is off until you turn it on. You can turn it off and delete the saved readings at any time. The car maker connection is not live yet, so only test readings work for now.
      </div>
      {consent && (
        <div style={{ marginTop: 12 }}>
          {reading && reading.soc_pct != null ? (
            <div style={{ fontWeight: 800, fontSize: 16, color: T.text }}>
              {Math.round(Number(reading.soc_pct))}%
              <span style={{ ...small, fontWeight: 400 }}> · {reading.is_test ? "From the car (test data)" : "From the car"} · {ageText(Date.parse(reading.recorded_at))}</span>
            </div>
          ) : (
            <div style={small}>{loaded ? "No reading from the car yet." : "Loading…"}</div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <input value={testPct} onChange={(e) => setTestPct(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder="Test battery %"
              style={{ flex: 1, minWidth: 0, background: T.bg, color: T.text, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px", fontSize: 13, fontFamily: "inherit" }} />
            <button onClick={sendTest} disabled={busy} className="tap"
              style={{ background: T.card, border: `1px solid ${T.green}`, color: T.green, borderRadius: 10, padding: "10px 12px", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Send test</button>
          </div>
          {reading && (
            <button onClick={erase} disabled={busy} style={{ background: "none", border: "none", color: T.muted, fontSize: 12, textDecoration: "underline", cursor: "pointer", padding: "10px 0 0", fontFamily: "inherit" }}>Delete my saved readings</button>
          )}
        </div>
      )}
      {msg ? <div style={{ fontSize: 12, color: T.yellow || "#f59e0b", marginTop: 10 }}>{msg}</div> : null}
    </div>
  );
}
