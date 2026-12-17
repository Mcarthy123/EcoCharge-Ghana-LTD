// src/ChargeNowSheet.jsx
// "Charge now" for drivers who arrive without a reservation.
// The wallet balance is the spending limit: charging runs until the balance is used up.
// Honest: while no real charger meter or server-side billing exists, charging is a test
// and no money is taken. The sheet says so.
import { useEffect, useState } from "react";

const MIN_PESEWAS = 500; // GH₵5.00 needed to start
const isFree = (c) => /avail|idle|free/.test(String(c.status || "").toLowerCase());

export default function ChargeNowSheet({ station, rows, P, BLUE, userId, SUPABASE_URL, SUPABASE_ANON, getToken, onStart, onClose }) {
  const [bal, setBal] = useState(undefined); // undefined = loading, null = could not read
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        if (!userId || !SUPABASE_URL) { setBal(null); return; }
        const r = await fetch(`${SUPABASE_URL}/rest/v1/wallets?user_id=eq.${userId}&select=balance_pesewas`, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${(getToken && getToken()) || SUPABASE_ANON}` } });
        const d = await r.json();
        if (!off) setBal(d && d[0] ? Number(d[0].balance_pesewas) : null);
      } catch (e) { if (!off) setBal(null); }
    })();
    return () => { off = true; };
  }, [userId]);

  const list = rows || [];
  const charger = list.find(isFree) || null;
  const priceOf = (c) => { const n = Number(c && (c.price_per_kwh || c.rate_per_kwh)); return n > 0 ? n : null; };
  const price = charger ? priceOf(charger) : null;
  const dist = Number(station && station.distanceKm);
  const far = Number.isFinite(dist) && dist > 0.5;
  let blocker = "";
  if (!list.length) blocker = "No charger is listed for this station yet.";
  else if (!charger) blocker = "No free plug right now.";
  else if (bal === null) blocker = "Could not read your wallet. Check your connection and try again.";
  else if (bal !== undefined && bal < MIN_PESEWAS) blocker = "You need at least GH₵5.00 in your wallet to start. Top up from Home, then come back.";
  const canStart = !!charger && typeof bal === "number" && bal >= MIN_PESEWAS;
  const row = { display: "flex", justifyContent: "space-between", padding: "9px 0", borderTop: "1px solid " + P.border, fontSize: 13 };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 3000, display: "flex", alignItems: "flex-end", background: "rgba(0,0,0,0.55)" }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", background: P.sheet, borderRadius: "24px 24px 0 0", padding: "20px 20px calc(22px + env(safe-area-inset-bottom, 0px))", boxShadow: "0 -8px 30px rgba(0,0,0,0.5)" }}>
        <div style={{ fontWeight: 900, fontSize: 20, color: P.text }}>Charge now</div>
        <div style={{ fontSize: 13, color: P.muted, marginTop: 3, marginBottom: 12 }}>{station.name}{station.city ? " · " + station.city : ""}</div>

        <div style={row}><span style={{ color: P.muted }}>Price</span><b style={{ color: BLUE }}>{price ? "GH₵" + price.toFixed(2) + "/kWh" : "Not listed"}</b></div>
        <div style={row}><span style={{ color: P.muted }}>Free plugs</span><b style={{ color: P.text }}>{list.length ? list.filter(isFree).length + "/" + list.length : "-"}</b></div>
        <div style={row}><span style={{ color: P.muted }}>Your wallet</span><b style={{ color: P.text }}>{bal === undefined ? "Checking…" : typeof bal === "number" ? "GH₵" + (bal / 100).toFixed(2) : "-"}</b></div>

        {far && (
          <div style={{ marginTop: 10, background: "rgba(251,191,36,0.12)", border: "1px solid rgba(251,191,36,0.35)", color: "#fbbf24", borderRadius: 12, padding: "9px 12px", fontSize: 12 }}>
            You are {dist.toFixed(1)} km from this station. Charging starts when you plug in.
          </div>
        )}
        <div style={{ fontSize: 12, color: P.muted, marginTop: 12, lineHeight: 1.6 }}>
          Charging stops when your wallet balance is used up. Test mode: no real charger is connected yet, so no money is taken.
        </div>
        {blocker && <div style={{ fontSize: 12, color: "#f87171", marginTop: 8 }}>{blocker}</div>}

        <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
          <button onClick={onClose} style={{ flex: 1, background: P.tile, color: P.text, border: "none", borderRadius: 30, padding: "14px 0", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>Cancel</button>
          <button disabled={!canStart} onClick={() => canStart && onStart({ station, charger, price })}
            style={{ flex: 2, background: canStart ? BLUE : P.tile, color: canStart ? "#fff" : P.muted, border: "none", borderRadius: 30, padding: "14px 0", fontWeight: 800, fontSize: 14, cursor: canStart ? "pointer" : "default" }}>
            Start charging
          </button>
        </div>
      </div>
    </div>
  );
}
