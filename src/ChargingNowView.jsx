// src/ChargingNowView.jsx
// The live "Charging Now" screen: animated car, charger, energy flow and battery ring.
// Honest rules:
// - Nothing is invented. If a value is not known it shows "-" or is left out
//   (no made-up station rating, no made-up charger power, no made-up solar share).
// - While the numbers come from the built-in test simulation (no real charger meter),
//   a "Test session" chip says so. It disappears when real meter data arrives.
import { useEffect, useState } from "react";

const CSS = `
@keyframes ecoGlow { 0%,100% { opacity:.45; transform:scaleX(1); } 50% { opacity:1; transform:scaleX(1.05); } }
@keyframes ecoFlow { to { stroke-dashoffset: -26; } }
@keyframes ecoBolt { 0%,100% { opacity:.55; } 50% { opacity:1; } }
@keyframes ecoLive { 0% { box-shadow:0 0 0 0 rgba(74,222,128,.55); } 100% { box-shadow:0 0 0 9px rgba(74,222,128,0); } }
@media (prefers-reduced-motion: reduce) { .eco-anim { animation: none !important; } }
`;

const mmss = (s) => {
  const m = Math.floor(s / 60), r = s % 60;
  return m + " min " + String(r).padStart(2, "0") + " s";
};

function CarFallback({ color }) {
  return (
    <svg viewBox="0 0 200 90" width="100%" style={{ display: "block" }}>
      <path d="M12 62c0-9 5-14 14-16l22-5 18-16c4-4 8-5 14-5h42c7 0 12 2 17 7l16 14 20 4c9 2 15 7 15 17v6c0 3-2 5-5 5h-10a16 16 0 0 0-32 0H79a16 16 0 0 0-32 0H17c-3 0-5-2-5-5z" fill={color} opacity="0.9" />
      <circle cx="63" cy="73" r="11" fill="#0b0f14" /><circle cx="63" cy="73" r="5" fill="#94a3b8" />
      <circle cx="157" cy="73" r="11" fill="#0b0f14" /><circle cx="157" cy="73" r="5" fill="#94a3b8" />
    </svg>
  );
}

export default function ChargingNowView({
  T, phase, station, city, chargerId, vehicle, elapsed, liveKwh, livePower, costSoFar,
  startPct, simulated, priceKnown = true, balanceLeft = null, sessionId, onStop, onBack, helpHref, bell, onBell, nav,
}) {
  const [now] = useState(() => Date.now());
  useEffect(() => {
    const id = "eco-charging-css";
    if (!document.getElementById(id)) {
      const s = document.createElement("style"); s.id = id; s.textContent = CSS; document.head.appendChild(s);
    }
  }, []);

  const green = T.green || "#4ade80";
  const stopping = phase === "stopping";
  const cap = Number(vehicle && vehicle.battery_capacity) || null;
  const estRange = Number(vehicle && vehicle.estimated_range) || null;
  const health = vehicle ? (vehicle.battery_health_pct != null ? vehicle.battery_health_pct : vehicle.battery_health) : null;
  const pct = startPct != null && cap ? Math.min(100, startPct + (liveKwh / cap) * 100) : null;
  const rangeAdded = cap && estRange ? Math.round((liveKwh / cap) * estRange) : null;
  const rangeNow = pct != null && estRange ? Math.round((pct / 100) * estRange) : null;
  let remainMin = null, remainLabel = "";
  if (pct != null && cap && livePower > 0.5) {
    if (pct >= 80) { remainLabel = "80% reached"; }
    else { remainMin = Math.max(1, Math.round((((80 - pct) / 100) * cap / livePower) * 60)); remainLabel = "Until 80%"; }
  }
  const R = 44, C = 2 * Math.PI * R;
  const vName = vehicle ? (vehicle.nickname || [vehicle.manufacturer, vehicle.model].filter(Boolean).join(" ")) : "";
  const sub = vehicle ? [vehicle.manufacturer, vehicle.model].filter(Boolean).join(" ") : "";
  const card = { background: T.card, borderRadius: 18, border: "1px solid " + T.border, padding: 16, marginBottom: 14 };
  const stat = { background: T.surface, border: "1px solid " + T.border, borderRadius: 12, padding: "9px 11px" };
  const sLabel = { fontSize: 10, color: T.muted, marginBottom: 3 };
  const sVal = { fontWeight: 800, fontSize: 15, color: T.text };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: T.bg }}>
      {/* header */}
      <div style={{ padding: "calc(16px + env(safe-area-inset-top, 34px)) 18px 14px", display: "flex", alignItems: "center", gap: 10, borderBottom: "1px solid " + T.border, flexShrink: 0 }}>
        <button onClick={onBack} className="tap" style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }}>
          <i className="fas fa-chevron-left" style={{ fontSize: 18, color: T.text }} />
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 800, fontSize: 18, color: T.text }}>{stopping ? "Stopping" : "Charging Now"}</div>
          <div style={{ fontSize: 11, color: green, display: "flex", alignItems: "center", gap: 6 }}>
            <span className="eco-anim" style={{ width: 7, height: 7, borderRadius: "50%", background: green, animation: "ecoLive 1.4s ease-out infinite" }} />Session active
          </div>
        </div>
        <a href={helpHref} className="tap" style={{ background: T.surface, border: "1px solid " + T.border, borderRadius: 10, padding: "7px 12px", fontSize: 12, fontWeight: 600, color: T.text, textDecoration: "none" }}>
          <i className="fas fa-headset" style={{ marginRight: 6, fontSize: 12 }} />Help
        </a>
        <button onClick={onBell} className="tap" style={{ position: "relative", width: 34, height: 34, borderRadius: 10, background: T.surface, border: "1px solid " + T.border, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <i className="fas fa-bell" style={{ fontSize: 13, color: T.text }} />{bell}
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 110px" }}>
        {/* station */}
        <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", padding: 14 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: "rgba(37,99,235,0.14)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <i className="fas fa-charging-station" style={{ fontSize: 22, color: "#3b82f6" }} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: 15, color: T.text }}>{station || "Charging station"}</div>
            <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>{city || ""}{chargerId ? (city ? " · " : "") + chargerId : ""}</div>
          </div>
        </div>

        {/* hero */}
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 22, color: T.text }}>
                Charging <i className="fas fa-bolt eco-anim" style={{ color: green, fontSize: 18, animation: "ecoBolt 1.2s ease-in-out infinite" }} />
              </div>
              <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>{stopping ? "Finishing your session…" : "Your vehicle is charging."}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 10, color: T.muted }}>Est. time remaining</div>
              <div style={{ fontWeight: 900, fontSize: 24, color: T.text }}>{remainMin != null ? remainMin : "-"}<span style={{ fontSize: 13, fontWeight: 700, marginLeft: 3 }}>{remainMin != null ? "min" : ""}</span></div>
              <div style={{ fontSize: 10, color: T.muted }}>{remainLabel || "Needs your battery level"}</div>
            </div>
          </div>

          {simulated && (
            <div style={{ marginTop: 10, display: "inline-block", background: "rgba(251,191,36,0.12)", border: "1px solid rgba(251,191,36,0.35)", color: "#fbbf24", borderRadius: 10, padding: "4px 10px", fontSize: 11, fontWeight: 700 }}>
              Test session: numbers are simulated
            </div>
          )}

          {/* animated scene */}
          <div style={{ position: "relative", height: 200, marginTop: 10 }}>
            <div className="eco-anim" style={{ position: "absolute", left: "6%", right: "30%", bottom: 8, height: 34, borderRadius: "50%", border: "2px solid " + green, boxShadow: "0 0 22px " + green + "99, inset 0 0 16px " + green + "55", animation: "ecoGlow 2.2s ease-in-out infinite" }} />
            <div style={{ position: "absolute", left: "4%", right: "28%", bottom: 26 }}>
              {vehicle && vehicle.image_url
                ? <img src={vehicle.image_url} alt="" style={{ width: "100%", maxHeight: 130, objectFit: "contain", filter: "drop-shadow(0 8px 14px rgba(0,0,0,.55))" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                : <CarFallback color={T.muted || "#64748b"} />}
            </div>
            <svg viewBox="0 0 340 200" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
              {/* charger */}
              <rect x="282" y="36" width="46" height="112" rx="9" fill="#0f172a" stroke={green} strokeWidth="1.6" />
              <rect x="289" y="46" width="32" height="26" rx="4" fill={green} fillOpacity="0.2" />
              <path d="M307 49l-8 12h6l-2 9 9-13h-6z" fill={green} className="eco-anim" style={{ animation: "ecoBolt 1.2s ease-in-out infinite" }} />
              <rect x="276" y="148" width="58" height="8" rx="3" fill="#0f172a" stroke={green} strokeWidth="1.2" />
              {/* cable with moving energy */}
              <path id="ecoCable" d="M284 112 C 262 112, 250 128, 224 130" fill="none" stroke={green} strokeOpacity="0.35" strokeWidth="3" />
              <path d="M284 112 C 262 112, 250 128, 224 130" fill="none" stroke={green} strokeWidth="3" strokeDasharray="6 7" className="eco-anim" style={{ animation: "ecoFlow .8s linear infinite" }} />
              <circle r="4" fill="#fff"><animateMotion dur="1.4s" repeatCount="indefinite" path="M284 112 C 262 112, 250 128, 224 130" /></circle>
              <circle r="3" fill={green}><animateMotion dur="1.4s" begin="0.7s" repeatCount="indefinite" path="M284 112 C 262 112, 250 128, 224 130" /></circle>
            </svg>
          </div>

          {/* battery ring + stats */}
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <div style={{ position: "relative", width: 104, height: 104, flexShrink: 0 }}>
              <svg viewBox="0 0 104 104" width="104" height="104" style={{ transform: "rotate(-90deg)" }}>
                <circle cx="52" cy="52" r={R} fill="none" stroke={T.border} strokeWidth="9" />
                <circle cx="52" cy="52" r={R} fill="none" stroke={green} strokeWidth="9" strokeLinecap="round"
                  strokeDasharray={C} strokeDashoffset={pct != null ? C * (1 - pct / 100) : C}
                  style={{ transition: "stroke-dashoffset 1s linear" }} />
              </svg>
              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontWeight: 900, fontSize: 24, color: green, lineHeight: 1 }}>{pct != null ? Math.round(pct) + "%" : "-"}</div>
                <div style={{ fontSize: 9, color: T.muted, marginTop: 3 }}>Battery</div>
              </div>
            </div>
            <div style={{ flex: 1, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={stat}><div style={sLabel}>Charging speed</div><div style={sVal}>{Number(livePower || 0).toFixed(1)} kW</div></div>
              <div style={stat}><div style={sLabel}>Time elapsed</div><div style={sVal}>{mmss(elapsed || 0)}</div></div>
              <div style={stat}><div style={sLabel}>Energy delivered</div><div style={sVal}>{Number(liveKwh || 0).toFixed(2)} kWh</div></div>
              <div style={stat}><div style={sLabel}>Est. cost</div><div style={sVal}>{priceKnown ? "GH₵" + Number(costSoFar || 0).toFixed(2) : "Price not listed"}</div></div>
            </div>
          </div>
          {pct == null && (
            <div style={{ fontSize: 11, color: T.muted, marginTop: 10 }}>Add your vehicle's battery size and starting level to see the battery percentage.</div>
          )}
        </div>

        {/* vehicle */}
        {vehicle && (
          <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", padding: 14 }}>
            <div style={{ width: 72, height: 56, borderRadius: 12, overflow: "hidden", background: T.surface, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {vehicle.image_url
                ? <img src={vehicle.image_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                : <i className="fas fa-car" style={{ color: T.muted, fontSize: 20 }} />}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 14, color: T.text }}>{vName}</div>
              <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{vName !== sub ? sub : ""}{vehicle.registration_number ? (sub && vName !== sub ? " · " : "") + vehicle.registration_number : ""}</div>
            </div>
            <div style={{ display: "flex", gap: 14, textAlign: "center" }}>
              {rangeAdded != null && <div><div style={{ fontSize: 9, color: T.muted }}>Range added</div><div style={{ fontWeight: 800, fontSize: 13, color: green }}>~{rangeAdded} km</div></div>}
              {rangeNow != null && <div><div style={{ fontSize: 9, color: T.muted }}>Current range</div><div style={{ fontWeight: 800, fontSize: 13, color: T.text }}>~{rangeNow} km</div></div>}
              {health != null && <div><div style={{ fontSize: 9, color: T.muted }}>Battery health</div><div style={{ fontWeight: 800, fontSize: 13, color: T.text }}>{health}%</div></div>}
            </div>
          </div>
        )}

        {/* session details */}
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: 13, color: T.text, marginBottom: 10 }}>Session details</div>
          {[
            ["Started", new Date(now - (elapsed || 0) * 1000).toLocaleString("en-GH", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })],
            ["Station", station || "-"],
            ["Charger", chargerId || "-"],
            ["Session ID", sessionId ? String(sessionId).slice(0, 18) : "-"],
            ["Payment", "Wallet balance"],
          ].map(([k, v]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderTop: "1px solid " + T.border, fontSize: 12 }}>
              <span style={{ color: T.muted }}>{k}</span><span style={{ color: T.text, fontWeight: 600, textAlign: "right" }}>{v}</span>
            </div>
          ))}
        </div>

        <div style={{ fontSize: 11, color: T.muted, textAlign: "center", lineHeight: 1.7, marginBottom: 16 }}>
          {balanceLeft != null ? <span>Balance left: <b style={{ color: T.text }}>GH₵{Number(balanceLeft).toFixed(2)}</b>. Charging stops when it reaches zero.</span> : priceKnown ? "Your wallet will be debited GH₵" + Number(costSoFar || 0).toFixed(2) + " when you stop." : "This station has not listed a price yet, so no cost is shown."}
        </div>

        <button onClick={onStop} disabled={stopping} className="tap"
          style={{ width: "100%", background: "rgba(220,38,38,0.15)", border: "1px solid " + (T.red || "#dc2626"), borderRadius: 14, padding: 16, fontSize: 15, fontWeight: 800, color: T.red || "#dc2626", cursor: stopping ? "default" : "pointer", opacity: stopping ? 0.6 : 1, fontFamily: "inherit" }}>
          <i className="fas fa-stop-circle" style={{ marginRight: 8 }} />{stopping ? "Stopping…" : "Stop Charging"}
        </button>
      </div>
      {nav}
    </div>
  );
}
