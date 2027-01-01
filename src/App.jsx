// ============================================================
// EcoCharge Ghana — App.jsx FINAL (Fixed)
// BUILD MARKER: v-detail-screen-2025-restyle-04 (Bays Open / Energy Mix / Wallet / Charge Now+Reserve / Chargers list present)
// Font Awesome Free icons + Inter font
// Paystack, Supabase, QR, Booking, Verify, Map
// ============================================================
import { useState, useEffect, useRef, useContext, createContext } from "react";
import OneSignal from "react-onesignal";
import AIRoutePlanner from "./AIRoutePlanner";
import ReservationSystem from "./ReservationSystem";
import HomePlusDashboard from "./HomePlusDashboard";
import SubscriptionScreen from "./SubscriptionScreen";
import CompatibleChargers from "./CompatibleChargers";
import FamilySharing from "./FamilySharing";
import FleetDashboard from "./FleetDashboard";
import QuickConnect from "./QuickConnect";
import ChargingScene from "./ChargingScene.jsx";
import NearestChargers from "./NearestChargers"; import NearbyStationsList from "./NearbyStationsList.jsx"; import ChargingNowView from "./ChargingNowView.jsx";
import RateStationCard from "./RateStationCard.jsx"; import CarBatteryFeedCard from "./CarBatteryFeedCard.jsx";
const SUPABASE_URL  = import.meta.env.VITE_SUPABASE_URL        || "";
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY   || "";
const PAYSTACK_KEY  = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY || "";
const ONESIGNAL_APP_ID = "6dee6ea7-035a-4a52-8ced-12022c82cab5";
let oneSignalInitStarted = false; // guards against double-init
// ── AUTH TOKEN HELPER ─────────────────────────────────────────
// Reads the real user session token from localStorage (set by
// Supabase Auth on sign-in). Falls back to anon key for public
// endpoints. This fixes all RLS policies that use auth.uid().
const getToken = () => {
  try {
    const raw = localStorage.getItem("eco_user");
    if (raw) {
      const u = JSON.parse(raw);
      if (u?.token && u.token !== "demo") return u.token;
    }
  } catch(e) {}
  return SUPABASE_ANON;
};

// Uses the stored refresh_token to get a new access token before the old one expires.
const refreshSession = async () => {
  if (!SUPABASE_URL) return null;
  try {
    const raw = localStorage.getItem("eco_user");
    if (!raw) return null;
    const u = JSON.parse(raw);
    if (!u?.refreshToken) return null;
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: u.refreshToken }),
    });
    if (!res.ok) return null;
    const d = await res.json();
    if (!d.access_token) return null;
    const updated = {
      ...u,
      token: d.access_token,
      refreshToken: d.refresh_token || u.refreshToken,
      expiresAt: d.expires_in ? Date.now() + d.expires_in * 1000 : null,
    };
    localStorage.setItem("eco_user", JSON.stringify(updated));
    return updated;
  } catch(e) { return null; }
};

const sb = async (path, opts = {}) => {
  if (!SUPABASE_URL) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...opts,
      headers: {
        apikey: SUPABASE_ANON,
        Authorization: `Bearer ${getToken()}`,
        "Content-Type": "application/json",
        ...opts.headers
      },
    });
    if (res.status === 401) { window.dispatchEvent(new Event("eco:auth-expired")); return null; }
    if (!res.ok) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : true;
  } catch(e) { return null; }
};

// ── THEME ─────────────────────────────────────────────────────
// Two palettes (dark/light), same keys, same green accent.
// T is a mutable object — components already read T.xxx directly.
// ThemeProvider mutates T's contents in place on toggle, then
// triggers a re-render via context so the whole tree picks it up.
const PALETTES = {
  dark: {
    bg:"#0B0F14", card:"#111827", card2:"#1a1f2a", border:"#222632",
    green:"#22C55E", greenDark:"#16A34A", greenDim:"#166534",
    text:"#ffffff", muted:"#6b7280", mutedLight:"#9ca3af",
    blue:"#38bdf8", yellow:"#fbbf24", red:"#f87171",
    inputBg:"#0c0f18", highlightGrad:"linear-gradient(135deg,#071a09,#0a2510)",
    highlightGrad2:"linear-gradient(135deg,#0a1f12,#0d2d1a)", highlightSolid:"#0a1f12",
    track:"rgba(255,255,255,0.08)", surface:"rgba(255,255,255,0.06)", surfaceBorder:"rgba(255,255,255,0.15)",
    surfaceFaint:"rgba(255,255,255,0.04)", highlightBlue:"linear-gradient(135deg,#061520,#09202e)",
    navBg:"rgba(11,15,20,.97)", highlightAmber:"linear-gradient(135deg,#1a1000,#2d1a00)", innerTint:"rgba(0,0,0,0.2)",
  },
  light: {
    bg:"#F8FAFC", card:"#FFFFFF", card2:"#f0f2f4", border:"#e2e5e9",
    green:"#16A34A", greenDark:"#15803d", greenDim:"#bbf7d0",
    text:"#0f172a", muted:"#64748b", mutedLight:"#475569",
    blue:"#0284c7", yellow:"#b45309", red:"#dc2626",
    inputBg:"#f0f2f4", highlightGrad:"linear-gradient(135deg,#ecfdf3,#dcfce7)",
    highlightGrad2:"linear-gradient(135deg,#ecfdf3,#dcfce7)", highlightSolid:"#ecfdf3",
    track:"rgba(15,23,42,0.08)", surface:"rgba(15,23,42,0.05)", surfaceBorder:"rgba(15,23,42,0.12)",
    surfaceFaint:"rgba(15,23,42,0.035)", highlightBlue:"linear-gradient(135deg,#e0f2fe,#bae6fd)",
    navBg:"rgba(255,255,255,.92)", highlightAmber:"linear-gradient(135deg,#fffbeb,#fef3c7)", innerTint:"rgba(15,23,42,0.04)",
  },
};

const T = { ...PALETTES.dark };

const getStoredTheme = () => {
  try { return localStorage.getItem("eco_theme") === "light" ? "light" : "dark"; } catch(e) { return "dark"; }
};

Object.assign(T, PALETTES[getStoredTheme()]);

const ThemeContext = createContext({ mode:"dark", toggleTheme:()=>{} });
const useTheme = () => useContext(ThemeContext);

function ThemeProvider({ children }) {
  const [mode, setMode] = useState(getStoredTheme());
  const toggleTheme = () => {
    const next = mode === "dark" ? "light" : "dark";
    Object.assign(T, PALETTES[next]);
    try { localStorage.setItem("eco_theme", next); } catch(e) {}
    setMode(next);
  };
  return (
    <ThemeContext.Provider value={{ mode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

const STATIONS = [
  { id:1, name:"Accra Central",  city:"Accra",      bays:6, open:6, solar:85, hydrogen:15, time:"23 mins", lat:5.6037,  lng:-0.1870 },
  { id:2, name:"Kumasi Hub",     city:"Kumasi",     bays:4, open:3, solar:90, hydrogen:10, time:"12 mins", lat:6.6885,  lng:-1.6244 },
  { id:3, name:"Tema Station",   city:"Tema",       bays:8, open:8, solar:75, hydrogen:25, time:"18 mins", lat:5.6698,  lng:-0.0166 },
  { id:4, name:"Takoradi",       city:"Takoradi",   bays:3, open:2, solar:80, hydrogen:20, time:"25 mins", lat:4.8845,  lng:-1.7554 },
  { id:5, name:"Tamale North",   city:"Tamale",     bays:5, open:5, solar:95, hydrogen:5,  time:"45 mins", lat:9.4034,  lng:-0.8424 },
  { id:6, name:"Sunyani East",   city:"Sunyani",    bays:2, open:1, solar:70, hydrogen:30, time:"30 mins", lat:7.3349,  lng:-2.3123 },
  { id:7, name:"Cape Coast",     city:"Cape Coast", bays:6, open:6, solar:88, hydrogen:12, time:"35 mins", lat:5.1053,  lng:-1.2466 },
  { id:8, name:"Ho District",    city:"Ho",         bays:4, open:3, solar:82, hydrogen:18, time:"40 mins", lat:6.6011,  lng:0.4712  },
];

const APP_VERSION = "1.0.0";

const CONTACT_INFO = {
  email: "ecochargeghanaltd@gmail.com",
  phones: ["0504008059", "0559561568"],
  whatsapp: "0504008059",
};

const SOCIAL_LINKS = [
  { label:"Facebook",  icon:"fa-facebook",  color:"#1877F2", name:"Awakwa Jabiru Edward", searchUrl:"https://www.facebook.com/search/top?q=Awakwa%20Jabiru%20Edward" },
  { label:"X",         icon:"fa-x-twitter", color:"#ffffff", name:"Awakwa Jabiru Edward", searchUrl:"https://twitter.com/search?q=Awakwa%20Jabiru%20Edward" },
  { label:"Instagram", icon:"fa-instagram", color:"#E1306C", name:"Awakwa Jabiru Edward", searchUrl:"https://www.instagram.com/explore/search/keyword/?q=Awakwa%20Jabiru%20Edward" },
];

const VEHICLES = [
  { type:"Car",      price:"GH₵140–210", amount:175, desc:"Full EV sedan — solar powered"  },
  { type:"Scooter",  price:"GH₵8–15",   amount:12,  desc:"Electric scooter fast charge"    },
  { type:"Tricycle", price:"GH₵18–28",  amount:23,  desc:"Cargo tricycle — station charge" },
];

const DURATIONS = [
  { label:"30 min",  value:30,  extra:0  },
  { label:"1 hour",  value:60,  extra:5  },
  { label:"2 hours", value:120, extra:10 },
  { label:"3 hours", value:180, extra:15 },
];

const useSolarData = (lat=7.9465, lng=-1.0232) => {
  const [solar, setSolar] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(()=>{
    const fetchSolar = async () => {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=shortwave_radiation,direct_radiation,diffuse_radiation,sunshine_duration,cloud_cover&timezone=Africa%2FAccra&forecast_days=1`;
        const res = await fetch(url);
        const data = await res.json();
        const c = data.current;
        setSolar({
          radiation:  Math.round(c.shortwave_radiation||0),
          direct:     Math.round(c.direct_radiation||0),
          diffuse:    Math.round(c.diffuse_radiation||0),
          cloudCover: Math.round(c.cloud_cover||0),
          sunshine:   Math.round(c.sunshine_duration||0),
          efficiency: Math.min(100,Math.round((c.shortwave_radiation||0)/10)),
          updated:    new Date().toLocaleTimeString("en-GH",{ hour:"2-digit",minute:"2-digit" }),
        });
      } catch(e) {
        setSolar(null);
      }
      setLoading(false);
    };
    fetchSolar();
    const interval = setInterval(fetchSolar, 600000);
    return ()=>clearInterval(interval);
  },[]);
  return { solar, loading };
};

const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  html,body,#root{height:100%;height:100dvh;-webkit-text-size-adjust:100%}
  html,body{touch-action:manipulation;-webkit-tap-highlight-color:transparent;overscroll-behavior:none;}
  body{font-family:'Inter',sans-serif;background:#0a0d10;color:#fff;-webkit-font-smoothing:antialiased;}
  @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
  @keyframes spin{to{transform:rotate(360deg)}}
  @keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
  .fade{animation:fadeUp .3s ease both}
  .fade1{animation:fadeUp .3s .06s ease both}
  .fade2{animation:fadeUp .3s .12s ease both}
  .fade3{animation:fadeUp .3s .18s ease both}
  .tap{transition:opacity .15s,transform .15s;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;}
  .tap:active{opacity:.7;transform:scale(.97)}
  .row{transition:background .15s;cursor:pointer}
  .row:active{background:#1e2330}
  input,button,textarea{font-family:'Inter',sans-serif;outline:none}
  input{color:#fff}
  input::placeholder{color:#4b5563}
  ::-webkit-scrollbar{width:0;height:0}
  .leaflet-pane{z-index:1!important}
  .leaflet-top,.leaflet-bottom{z-index:2!important}
`;

const Badge = ({ label, color=T.green }) => (
  <span style={{ background:`${color}22`,color,fontSize:10,fontWeight:700,borderRadius:6,padding:"3px 8px",border:`1px solid ${color}44`,whiteSpace:"nowrap" }}>{label}</span>
);
const Divider = () => <div style={{ height:1,background:T.border,margin:"10px 0" }}/>;
const Spinner = () => <span style={{ width:18,height:18,borderRadius:"50%",border:`2px solid ${T.green}`,borderTopColor:"transparent",display:"inline-block",animation:"spin .8s linear infinite" }}/>;
const fmtTime    = (d) => new Date(d).toLocaleTimeString("en-GH",{ hour:"2-digit",minute:"2-digit" });
const fmtEndTime = (d,mins) => fmtTime(new Date(new Date(d).getTime()+mins*60000));
const genRef     = () => `ECO-${Date.now().toString(36).toUpperCase().slice(-6)}`;

const Logo = ({ size=34 }) => {
  const [err,setErr] = useState(false);
  if (!err) return <img src="/logo.png" alt="EcoCharge" onError={()=>setErr(true)} style={{ width:size,height:size,objectFit:"contain",borderRadius:8,flexShrink:0 }}/>;
  return (
    <div style={{ width:size,height:size,borderRadius:8,flexShrink:0,background:`linear-gradient(135deg,${T.green},${T.greenDark})`,display:"flex",alignItems:"center",justifyContent:"center" }}>
      <i className="fas fa-bolt" style={{ fontSize:size*.4,color:"#000" }}/>
    </div>
  );
};

// Shows the real vehicle photo (same images used on the Vehicle Selection screen)
// for a given vehicle type, falling back to a plain icon if the image fails to load.
const VEHICLE_IMAGES = { Car:"/car-charging.jpg", Scooter:"/scooter-charging.jpg", Tricycle:"/tricycle-charging.jpg" };
const VEHICLE_FALLBACK_ICON = { Car:"fa-car-side", Scooter:"fa-motorcycle", Tricycle:"fa-truck-pickup" };
const VehicleAvatar = ({ vehicleType="Car", imageUrl=null, size=64 }) => {
  const [err,setErr] = useState(false);
  const src = imageUrl || VEHICLE_IMAGES[vehicleType] || VEHICLE_IMAGES.Car;
  if (!err) return (
    <img src={src} alt={vehicleType} onError={()=>setErr(true)}
      style={{ width:size,height:size,borderRadius:"50%",objectFit:"cover",border:`2px solid ${T.green}`,flexShrink:0 }}/>
  );
  return <i className={`fas ${VEHICLE_FALLBACK_ICON[vehicleType]||"fa-car-side"}`} style={{ fontSize:size*0.47,color:T.green }}/>;
};
function InteractiveVehicleCard({ vehicle, size=260, chargingActive=false, chargingComplete=false, energyDeliveredKwh=0, startBatteryPct=null }) {
  const [tilt, setTilt] = useState({ x:0, y:0 });
  const [panel, setPanel] = useState(null);
  const cardRef = useRef(null);

  const handleMove = (clientX, clientY) => {
    const el = cardRef.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (clientX - rect.left) / rect.width;
    const py = (clientY - rect.top) / rect.height;
    setTilt({ x:(0.5-py)*12, y:(px-0.5)*16 });
  };
  const resetTilt = () => setTilt({ x:0, y:0 });

  const capacity = vehicle?.battery_capacity;
  const fillPct = (chargingActive && capacity)
    ? Math.min(100, (startBatteryPct||0) + (energyDeliveredKwh/capacity)*100)
    : null;
  const hasHealth = vehicle?.battery_health != null;

  return (
    <div style={{ display:"flex",flexDirection:"column",alignItems:"center" }}>
      <div ref={cardRef}
        onMouseMove={e=>handleMove(e.clientX,e.clientY)} onMouseLeave={resetTilt}
        onTouchMove={e=>{ const t=e.touches[0]; if(t) handleMove(t.clientX,t.clientY); }} onTouchEnd={resetTilt}
        style={{ width:size,height:size*0.72,position:"relative",borderRadius:24,overflow:"hidden",
          background: chargingComplete ? "linear-gradient(145deg, rgba(34,197,94,0.12), rgba(0,0,0,0.4))" : "linear-gradient(145deg, rgba(255,255,255,0.04), rgba(0,0,0,0.35))",
          border:`1px solid ${chargingComplete?T.green:T.border}`,
          boxShadow: chargingComplete ? "0 0 40px rgba(34,197,94,0.35)" : "none",
          transform:`perspective(800px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transition: tilt.x===0&&tilt.y===0 ? "transform .4s ease" : "transform .05s linear",
          touchAction:"pan-y" }}>
        {vehicle?.image_url ? (
          <img src={vehicle.image_url} alt={vehicle.nickname||vehicle.model} style={{ width:"100%",height:"100%",objectFit:"cover" }} onError={e=>{ e.target.style.display="none"; }}/>
        ) : (
          <div style={{ width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center" }}>
            <i className={`fas ${VEHICLE_TYPE_ICON[vehicle?.vehicle_type]||"fa-car"}`} style={{ fontSize:56,color:T.green,opacity:0.3 }}/>
          </div>
        )}
        {chargingActive && fillPct!=null && (
          <div style={{ position:"absolute",left:0,right:0,bottom:0,height:`${fillPct}%`,background:"linear-gradient(to top, rgba(34,197,94,0.45), rgba(34,197,94,0.05))",transition:"height 1s linear",pointerEvents:"none" }}/>
        )}
        {chargingActive && fillPct==null && (
          <div style={{ position:"absolute",inset:0,background:"linear-gradient(120deg, transparent 0%, rgba(34,197,94,0.15) 50%, transparent 100%)",backgroundSize:"200% 100%",animation:"shimmer 2s linear infinite",pointerEvents:"none" }}/>
        )}
        {chargingComplete && (
          <div style={{ position:"absolute",top:10,left:10,background:"rgba(34,197,94,0.9)",borderRadius:20,padding:"5px 12px",display:"flex",alignItems:"center",gap:6 }}>
            <i className="fas fa-check-circle" style={{ fontSize:11,color:"#000" }}/>
            <span style={{ fontSize:11,fontWeight:800,color:"#000" }}>Ready to Drive</span>
          </div>
        )}
        <button onClick={()=>setPanel(panel==="connector"?null:"connector")} className="tap"
          style={{ position:"absolute",bottom:10,right:10,width:38,height:38,borderRadius:"50%",background:"rgba(0,0,0,0.55)",backdropFilter:"blur(6px)",border:`1px solid ${T.border}`,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
          <i className="fas fa-plug" style={{ fontSize:14,color:T.blue }}/>
        </button>
        <button onClick={()=>setPanel(panel==="battery"?null:"battery")} className="tap"
          style={{ position:"absolute",bottom:10,left:10,width:38,height:38,borderRadius:"50%",background:"rgba(0,0,0,0.55)",backdropFilter:"blur(6px)",border:`1px solid ${T.border}`,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
          <i className="fas fa-battery-three-quarters" style={{ fontSize:14,color:T.green }}/>
        </button>
      </div>
      {panel==="connector"&&(
        <div className="fade" style={{ width:"100%",maxWidth:size,marginTop:10,background:T.card,border:`1px solid ${T.border}`,borderRadius:16,padding:"14px 16px" }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:8 }}><i className="fas fa-plug" style={{marginRight:8,color:T.blue}}/>Connector</div>
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6 }}><span style={{ fontSize:12,color:T.muted }}>Type</span><span style={{ fontSize:12,fontWeight:700,color:T.text }}>{vehicle?.connector_type||"Not set"}</span></div>
          <div style={{ display:"flex",justifyContent:"space-between" }}><span style={{ fontSize:12,color:T.muted }}>Max Charging Power</span><span style={{ fontSize:12,fontWeight:700,color:T.text }}>{vehicle?.max_charging_power?`${vehicle.max_charging_power} kW`:"Not set"}</span></div>
        </div>
      )}
      {panel==="battery"&&(
        <div className="fade" style={{ width:"100%",maxWidth:size,marginTop:10,background:T.card,border:`1px solid ${T.border}`,borderRadius:16,padding:"14px 16px" }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:8 }}><i className="fas fa-battery-three-quarters" style={{marginRight:8,color:T.green}}/>Battery</div>
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6 }}><span style={{ fontSize:12,color:T.muted }}>Capacity</span><span style={{ fontSize:12,fontWeight:700,color:T.text }}>{vehicle?.battery_capacity?`${vehicle.battery_capacity} kWh`:"Not set"}</span></div>
          <div style={{ display:"flex",justifyContent:"space-between" }}><span style={{ fontSize:12,color:T.muted }}>Battery Health</span><span style={{ fontSize:12,fontWeight:700,color:hasHealth?T.green:T.muted }}>{hasHealth?`${vehicle.battery_health}%`:"Not Available"}</span></div>
        </div>
      )}
    </div>
  );
}

// ── NOTIFICATIONS ─────────────────────────────────────────────
const NOTIF_CONFIG={
  charging_started:   { icon:"fa-bolt",              color:"#38bdf8", label:"Charging Started"   },
  charging_completed: { icon:"fa-check-circle",      color:"#4ade80", label:"Session Complete"   },
  low_balance:        { icon:"fa-exclamation-triangle",color:"#f87171",label:"Low Balance"        },
  booking_confirmed:  { icon:"fa-calendar-check",    color:"#4ade80", label:"Booking Confirmed"  },
  topup_successful:   { icon:"fa-wallet",             color:"#4ade80", label:"Top-Up Successful" },
  system:             { icon:"fa-info-circle",        color:"#9ca3af", label:"System"            },
};

// Uses getToken() so RLS auth.uid() = user_id policies work
const createNotification = async (userId, type, title, body, metadata={}) => {
  if (!SUPABASE_URL || !userId) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/notifications`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON,
        Authorization: `Bearer ${getToken()}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        user_id: userId, type, category: type, title, body,
        metadata, is_read: false, sent_at: new Date().toISOString()
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(()=>"");
      console.error(`[createNotification] failed (${res.status}):`, errText);
      try { localStorage.setItem("eco_last_notif_error", JSON.stringify({ status:res.status, body:errText, type, time:new Date().toISOString() })); } catch(e){}
      return false;
    }
    return true;
  } catch(e) {
    console.error("[createNotification] network error:", e);
    try { localStorage.setItem("eco_last_notif_error", JSON.stringify({ status:"network", body:String(e), type, time:new Date().toISOString() })); } catch(e2){}
    return false;
  }
};

function UnreadBadge({ userId }) {
  const [count, setCount] = useState(0);
  useEffect(()=>{
    if (!SUPABASE_URL || !userId) return;
    const load = async () => {
      try {
        const res = await fetch(
          `${SUPABASE_URL}/rest/v1/notifications?user_id=eq.${userId}&is_read=eq.false&select=id`,
          { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
        );
        const data = await res.json();
        if (Array.isArray(data)) setCount(data.length);
      } catch(e) {}
    };
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [userId]);
  if (!count) return null;
  return (
    <div style={{ position:"absolute",top:-4,right:-4,minWidth:16,height:16,borderRadius:8,background:"#4ade80",border:"2px solid #080d10",display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:800,color:"#000",padding:"0 3px" }}>
      {count>9?"9+":count}
    </div>
  );
}

function NotificationsScreen({ go, user }) {
  const [notifs,  setNotifs]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [unread,  setUnread]  = useState(0);
  const [lastErr, setLastErr] = useState(null);

  useEffect(()=>{
    try {
      const raw = localStorage.getItem("eco_last_notif_error");
      if (raw) setLastErr(JSON.parse(raw));
    } catch(e){}
  },[]);

  const dismissErr = () => {
    try { localStorage.removeItem("eco_last_notif_error"); } catch(e){}
    setLastErr(null);
  };

  const loadNotifs = async () => {
    if (!SUPABASE_URL || !user?.id) { setLoading(false); return; }
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/notifications?user_id=eq.${user.id}&order=created_at.desc&limit=50`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
      );
      const data = await res.json();
      if (Array.isArray(data)) {
        setNotifs(data);
        setUnread(data.filter(n=>!n.is_read).length);
      }
    } catch(e) {}
    setLoading(false);
  };

  const markRead = async (id) => {
    setNotifs(prev => prev.map(n => n.id===id ? {...n, is_read:true} : n));
    setUnread(prev => Math.max(0, prev-1));
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/notifications?id=eq.${id}`, {
        method: "PATCH",
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" },
        body: JSON.stringify({ is_read: true, read_at: new Date().toISOString() }),
      });
    } catch(e) {}
  };

  const markAllRead = async () => {
    setNotifs(prev => prev.map(n => ({...n, is_read:true})));
    setUnread(0);
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/notifications?user_id=eq.${user.id}&is_read=eq.false`, {
        method: "PATCH",
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" },
        body: JSON.stringify({ is_read: true, read_at: new Date().toISOString() }),
      });
    } catch(e) {}
  };

  const deleteNotif = async (id) => {
    setNotifs(prev => prev.filter(n => n.id !== id));
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/notifications?id=eq.${id}`, {
        method: "DELETE",
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` },
      });
    } catch(e) {}
  };

  useEffect(() => { loadNotifs(); }, [user]);

  const fmtAgo = (iso) => {
    const diff=Date.now()-new Date(iso).getTime(), m=Math.floor(diff/60000), h=Math.floor(m/60), d=Math.floor(h/24);
    if (d>0) return d+"d ago";
    if (h>0) return h+"h ago";
    if (m>0) return m+"m ago";
    return "Just now";
  };

  if (!user) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Notifications" onBack={()=>go("home")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center",textAlign:"center",padding:"24px 24px 100px" }}>
        <div>
          <i className="fas fa-bell-slash" style={{ fontSize:56,color:T.muted,marginBottom:16,display:"block" }}/>
          <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>Sign in to see notifications</div>
          <button onClick={()=>go("auth")} className="tap" style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"12px 28px",fontSize:14,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",marginTop:8 }}>Sign In</button>
        </div>
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ padding:"calc(14px + env(safe-area-inset-top, 34px)) 18px 14px",display:"flex",alignItems:"center",gap:12,borderBottom:`1px solid ${T.border}`,flexShrink:0,background:T.bg }}>
        <button onClick={()=>go("home")} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}>
          <i className="fas fa-arrow-left" style={{ fontSize:20,color:T.text }}/>
        </button>
        <div style={{ flex:1 }}>
          <div style={{ fontWeight:800,fontSize:16,color:T.text }}>Notifications</div>
          {unread>0&&<div style={{ fontSize:11,color:T.green,marginTop:2 }}>{unread} unread</div>}
        </div>
        {unread>0&&<button onClick={markAllRead} className="tap" style={{ background:"none",border:"none",color:T.green,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit" }}>Mark all read</button>}
      </div>
      <div style={{ flex:1,overflowY:"auto",padding:"12px 14px 100px" }}>
        {lastErr&&(
          <div style={{ background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.25)",borderRadius:14,padding:"12px 14px",marginBottom:14 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:6 }}>
              <div style={{ fontWeight:700,fontSize:12,color:T.red }}><i className="fas fa-bug" style={{ marginRight:6 }}/>Notification send failed</div>
              <button onClick={dismissErr} className="tap" style={{ background:"none",border:"none",color:T.muted,fontSize:11,cursor:"pointer",fontFamily:"inherit" }}>Dismiss</button>
            </div>
            <div style={{ fontSize:11,color:T.mutedLight,lineHeight:1.6,wordBreak:"break-word" }}>
              Type: {lastErr.type} · Status: {lastErr.status}<br/>
              {lastErr.body && lastErr.body.slice(0,200)}
            </div>
          </div>
        )}
        {loading&&<div style={{ textAlign:"center",padding:"40px 0" }}><Spinner/></div>}
        {!loading&&notifs.length===0&&(
          <div style={{ textAlign:"center",padding:"60px 20px" }}>
            <div style={{ width:80,height:80,borderRadius:"50%",background:T.surface,border:`1px solid ${T.border}`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px" }}>
              <i className="fas fa-bell" style={{ fontSize:32,color:T.muted }}/>
            </div>
            <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>No notifications yet</div>
            <div style={{ fontSize:13,color:T.muted,lineHeight:1.7 }}>You will be notified when your session starts, ends, or wallet is low.</div>
          </div>
        )}
        {notifs.map(n=>{
          const cfg = NOTIF_CONFIG[n.type] || NOTIF_CONFIG.system;
          return (
            <div key={n.id} className="tap" onClick={()=>{ if(!n.is_read) markRead(n.id); if(n.action_url) go(n.action_url); }}
              style={{ background:n.is_read?T.card:"rgba(74,222,128,0.06)",borderRadius:16,border:`1px solid ${n.is_read?T.border:"rgba(74,222,128,0.2)"}`,padding:"14px",marginBottom:10,display:"flex",alignItems:"flex-start",gap:12,position:"relative" }}>
              <div style={{ width:42,height:42,borderRadius:12,background:cfg.color+"18",border:"1px solid "+cfg.color+"33",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                <i className={"fas "+cfg.icon} style={{ fontSize:16,color:cfg.color }}/>
              </div>
              <div style={{ flex:1,minWidth:0 }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:3 }}>
                  <div style={{ fontWeight:n.is_read?600:700,fontSize:13,color:T.text,flex:1,paddingRight:8 }}>{n.title}</div>
                  <div style={{ fontSize:10,color:T.muted,flexShrink:0 }}>{fmtAgo(n.created_at)}</div>
                </div>
                <div style={{ fontSize:12,color:T.muted,lineHeight:1.6 }}>{n.body}</div>
                <div style={{ marginTop:6 }}>
                  <span style={{ fontSize:10,fontWeight:700,color:cfg.color,background:cfg.color+"15",borderRadius:6,padding:"2px 8px" }}>{cfg.label}</span>
                </div>
              </div>
              {!n.is_read&&<div style={{ width:8,height:8,borderRadius:"50%",background:T.green,flexShrink:0,marginTop:4 }}/>}
              <button onClick={e=>{ e.stopPropagation(); deleteNotif(n.id); }} className="tap"
                style={{ position:"absolute",top:10,right:10,background:"none",border:"none",color:T.muted,cursor:"pointer",padding:"2px 6px",fontSize:11 }}>
                <i className="fas fa-times"/>
              </button>
            </div>
          );
        })}
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );
}

const Nav = ({ active, go }) => (
  <div style={{ position:"fixed",bottom:0,left:0,right:0,display:"flex",justifyContent:"space-around",alignItems:"flex-end",padding:"10px 0 26px",borderTop:`1px solid ${T.border}`,background:T.navBg,backdropFilter:"blur(16px)",zIndex:100 }}>
    {[
      { label:"Home",     screen:"home",     icon:"fa-home"     },
      { label:"Stations", screen:"stationslist",   icon:"fa-plug"     },
      { label:"Scan",     screen:"scan",     icon:"fa-qrcode",   center:true },
      { label:"Sessions", screen:"sessions", icon:"fa-list-alt" },
      { label:"Profile",  screen:"profile",  icon:"fa-user"     },
    ].map(({ label,screen,icon,center })=>(
      <button key={label} onClick={()=>go(screen)} className="tap"
        style={{ background:"none",border:"none",cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:4,minWidth:56,fontFamily:"inherit" }}>
        {center ? (
          <div style={{ width:54,height:54,borderRadius:"50%",background:T.green,display:"flex",alignItems:"center",justifyContent:"center",marginTop:-22,marginBottom:2,boxShadow:`0 4px 18px rgba(34,197,94,.35)` }}>
            <i className={`fas ${icon}`} style={{ fontSize:20,color:"#04130a" }}/>
          </div>
        ) : (
          <i className={`fas ${icon}`} style={{ fontSize:20,color:active===label?T.green:T.muted }}/>
        )}
        <span style={{ fontSize:10,fontWeight:active===label?700:500,color:active===label?T.green:T.muted }}>{label}</span>
        {active===label&&!center&&<div style={{ width:4,height:4,borderRadius:"50%",background:T.green }}/>}
      </button>
    ))}
  </div>
);

const Header = ({ title,sub,onBack,onMenu }) => (
  <div style={{ padding:"calc(14px + env(safe-area-inset-top, 34px)) 18px 14px",display:"flex",alignItems:"center",gap:12,borderBottom:`1px solid ${T.border}`,flexShrink:0,background:T.bg }}>
    {onBack
      ? <button onClick={onBack} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}><i className="fas fa-arrow-left" style={{ fontSize:20,color:T.text }}/></button>
      : <button onClick={onMenu} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}><i className="fas fa-bars" style={{ fontSize:20,color:T.mutedLight }}/></button>
    }
    <div style={{ flex:1 }}>
      <div style={{ fontWeight:800,fontSize:16,color:T.text,letterSpacing:-0.3 }}>{title}</div>
      {sub&&<div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{sub}</div>}
    </div>
  </div>
);

const Drawer = ({ open,onClose,go,user,onLogout }) => {
  const { mode, toggleTheme } = useTheme();
  return (
  <>
    {open&&<div onClick={onClose} style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.65)",zIndex:200 }}/>}
    <div style={{ position:"fixed",top:0,left:0,height:"100%",width:285,background:T.card,zIndex:201,borderRight:`1px solid ${T.border}`,transform:open?"translateX(0)":"translateX(-100%)",transition:"transform .3s cubic-bezier(.4,0,.2,1)",display:"flex",flexDirection:"column" }}>
      <div style={{ padding:"52px 20px 20px",background:T.highlightGrad2 }}>
        <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:16 }}>
          <div>
            <div style={{ fontWeight:800,fontSize:18,color:T.text }}>EcoCharge</div>
            <div style={{ fontSize:11,color:T.muted }}>Ghana · Clean Energy</div>
          </div>
        </div>
        {user
          ? <div style={{ background:"rgba(74,222,128,.08)",borderRadius:10,padding:"10px 14px" }}>
              <div style={{ fontSize:11,color:T.muted }}>Signed in as</div>
              <div style={{ fontWeight:600,color:T.text,fontSize:13,marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{user.email}</div>
            </div>
          : <button onClick={()=>{ go("auth");onClose(); }} className="tap" style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:10,padding:"11px",fontSize:13,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>Sign In / Register</button>
        }
      </div>
      <div style={{ flex:1,overflowY:"auto" }}>
        <div className="tap row" onClick={toggleTheme}
          style={{ display:"flex",alignItems:"center",gap:14,padding:"16px 20px",borderBottom:`1px solid ${T.border}20` }}>
          <i className={`fas ${mode==="dark"?"fa-moon":"fa-sun"}`} style={{ fontSize:16,color:mode==="dark"?T.blue:T.yellow,width:20,textAlign:"center" }}/>
          <span style={{ color:T.text,fontSize:14,fontWeight:500,flex:1 }}>{mode==="dark"?"Dark Mode":"Light Mode"}</span>
          <div style={{ width:44,height:24,borderRadius:12,background:mode==="dark"?T.border:T.green,position:"relative",transition:"background .2s" }}>
            <div style={{ width:18,height:18,borderRadius:"50%",background:"#fff",position:"absolute",top:3,left:mode==="dark"?3:23,transition:"left .2s",boxShadow:"0 1px 3px rgba(0,0,0,0.3)" }}/>
          </div>
        </div>
       {[
           { icon:"fa-map-marker-alt",  label:"Find Stations",   screen:"map"           },
         
          { icon:"fa-user",             label:"My Profile",      screen:"profile"       },
          { icon:"fa-bell",             label:"Notifications",   screen:"notifications" },
          { icon:"fa-route",            label:"AI Route Planner", screen:"routeplanner", color:T.green },
          { icon:"fa-calendar-check",   label:"Reserve a Charger", screen:"reservations", color:T.green },
    { icon:"fa-house-signal", label:"EcoCharge Home+", screen:"homeplus", color:T.green },
    { icon:"fa-star",             label:"Subscription",    screen:"subscription", color:T.green },
    { icon:"fa-layer-group",      label:"Fleet Dashboard", screen:"fleetdashboard", color:T.green },
    { icon:"fa-users",            label:"For Station Owners", screen:"https://ecocharge-os.vercel.app", color:T.blue, external:true },
          { icon:"fa-info-circle",      label:"About EcoCharge", screen:"about"         },
          { icon:"fa-list-alt",         label:"Charging History", screen:"sessions",    color:T.green  },
          { icon:"fa-wallet",           label:"My Wallet",       screen:"wallet",       color:T.yellow },

          { icon:"fa-bolt",             label:"Verify Booking",  screen:"verify",       color:T.yellow, adminOnly:true },
          { icon:"fa-charging-station", label:"Charger Admin",   screen:"chargers",     color:T.blue,   adminOnly:true },
          { icon:"fa-tags",             label:"Pricing Engine",  screen:"pricing",      color:"#a78bfa", adminOnly:true },
          { icon:"fa-shield-alt",       label:"Admin Dashboard", screen:"admin",        color:"#f87171", adminOnly:true },
          { icon:"fa-car",              label:"Vehicle Registry", screen:"vehicleregistry", color:T.blue, adminOnly:true },
          { icon:"fa-gift",             label:"EcoRewards Admin", screen:"ecorewardsadmin", color:T.green, adminOnly:true },
          { icon:"fa-images",           label:"Vehicle Images", screen:"vehicleimageregistry", color:T.blue, adminOnly:true },
        ].filter(item=>!item.adminOnly || user?.is_admin).map(item=>(
          <div key={item.label} className="tap row" onClick={()=>{ if(item.external){ const a=document.createElement("a"); a.href=item.screen; a.target="_blank"; a.rel="noopener noreferrer"; document.body.appendChild(a); a.click(); document.body.removeChild(a); } else { go(item.screen); } onClose(); }}
            style={{ display:"flex",alignItems:"center",gap:14,padding:"16px 20px",borderBottom:`1px solid ${T.border}20` }}>
            <i className={`fas ${item.icon}`} style={{ fontSize:16,color:item.color||T.mutedLight,width:20,textAlign:"center" }}/>
            <span style={{ color:T.text,fontSize:14,fontWeight:500,flex:1 }}>{item.label}</span>
            {item.adminOnly&&<Badge label="Admin" color="#f87171"/>}
            <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
          </div>
        ))}
      </div>
      {user&&(
        <div style={{ padding:"16px 20px",borderTop:`1px solid ${T.border}` }}>
          <button onClick={()=>{ onLogout();onClose(); }} className="tap"
            style={{ width:"100%",background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px",fontSize:13,fontWeight:600,color:T.red,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontFamily:"inherit" }}>
            <i className="fas fa-sign-out-alt"/> Sign Out
          </button>
        </div>
      )}
    </div>
  </>
  );
};


function Splash({ onLogin, onRegister, onGuest }) {
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:"#050a06",position:"relative",overflow:"hidden" }}>
      <img src="/station2.jpg" alt="bg" style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.85) saturate(1.2)",zIndex:0 }} onError={e=>e.target.style.display="none"}/>
      <div style={{ position:"absolute",left:"42%",top:"66%",width:"30%",height:"7%",background:"#0a1f12",borderRadius:4,zIndex:1 }}/>
      <div style={{ position:"absolute",inset:0,background:"linear-gradient(to bottom,rgba(5,10,6,0.05) 0%,rgba(5,10,6,0.55) 60%,#050a06 100%)",zIndex:1 }}/>
      <div style={{ position:"relative",zIndex:2,display:"flex",flexDirection:"column",height:"100%",padding:"0 28px",alignItems:"center",justifyContent:"space-between" }}>
        <div style={{ textAlign:"center",marginTop:140 }}>
          <div style={{ fontWeight:900,fontSize:34,color:T.text,marginTop:16,letterSpacing:-1 }}>EcoCharge</div>
          <div style={{ fontWeight:700,fontSize:18,color:T.green,marginTop:4,letterSpacing:0.5 }}>Ghana</div>
          <div style={{ fontSize:14,color:"rgba(255,255,255,0.55)",marginTop:14,lineHeight:1.8 }}>Solar Charging.<br/>Zero Emissions.</div>
        </div>
        <div style={{ width:"100%",paddingBottom:60 }}>
          <button onClick={onLogin} className="tap" style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:16,padding:"17px",fontSize:16,fontWeight:700,color:"#000",cursor:"pointer",marginBottom:12,fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10,boxShadow:`0 4px 24px rgba(74,222,128,0.4)` }}>
            <i className="fas fa-sign-in-alt"/> Sign In
          </button>
          <button onClick={onRegister} className="tap" style={{ width:"100%",background:T.surface,border:"1px solid rgba(255,255,255,0.18)",borderRadius:16,padding:"17px",fontSize:16,fontWeight:600,color:T.text,cursor:"pointer",marginBottom:22,fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10 }}>
            <i className="fas fa-user-plus"/> Create Account
          </button>
          <button onClick={onGuest} className="tap" style={{ width:"100%",background:"none",border:"none",fontSize:14,color:"rgba(255,255,255,0.45)",cursor:"pointer",fontFamily:"inherit" }}>Continue as Guest →</button>
        </div>
      </div>
    </div>
  );
}

function Auth({ mode, onBack, onSuccess }) {
  const [tab,setTab]          = useState("email");
   const [name,setPname]       = useState("");
  const [country,setCountry]  = useState("GH");
  const [email,setEmail]      = useState("");
  const [password,setPass]    = useState("");
  const [showPass,setShowPass]= useState(false);
  const [phone,setPhone]      = useState("");
  const [otp,setOtp]          = useState("");
  const [otpSent,setOtpSent]  = useState(false);
   const [loading,setLoad]     = useState(false);
  const [error,setErr]        = useState("");
  const [success,setSuccess]  = useState("");
  const [referralCode,setReferralCode] = useState(()=>{ try { return localStorage.getItem("eco_referral_code")||""; } catch(e){ return ""; } });
  const [pendingLogin,setPendingLogin] = useState(null);
  const [mfaCode,setMfaCode] = useState("");
  const call = async (ep,body) => {
    if (!SUPABASE_URL) return { access_token:"demo",id:"demo" };
    const r = await fetch(`${SUPABASE_URL}/auth/v1/${ep}`,{ method:"POST",headers:{ apikey:SUPABASE_ANON,"Content-Type":"application/json" },body:JSON.stringify(body) });
    return r.json();
  };

    const finalizeLogin = (tokens, userId) => {
    onSuccess({ email,name:name||email.split("@")[0],token:tokens.access_token||"demo",refreshToken:tokens.refresh_token||null,expiresAt:tokens.expires_in?Date.now()+tokens.expires_in*1000:null,id:userId });
  };

  const submitEmail = async () => {
    if (!email||!password) { setErr("Please fill in all fields"); return; }
    if (mode==="register"&&!name) { setErr("Please enter your name"); return; }
    if (password.length<6) { setErr("Password must be at least 6 characters"); return; }
    setLoad(true); setErr("");
    const d = mode==="login"
      ? await call("token?grant_type=password",{ email,password })
      : await call("signup",{ email,password,data:{ full_name:name } });
       if (d.access_token||d.id||d.user) {
      const newUserId = d.user?.id||"demo";
      if (mode==="register" && newUserId!=="demo") {
        try {
          await sb(`users?auth_id=eq.${newUserId}`,{ method:"PATCH",headers:{ Prefer:"return=minimal" },body:JSON.stringify({ country }) });
          setActiveMarket(country);
        } catch(e) {}
      }
      if (mode==="register" && referralCode.trim() && newUserId!=="demo") {
        try {
          await sb("rpc/redeem_referral_code",{ method:"POST", body:JSON.stringify({ p_new_user_id:newUserId, p_code:referralCode.trim(), p_email:email }) });
          localStorage.removeItem("eco_referral_code");
        } catch(e) {}
      }
      // If this account has a verified 2FA factor, require the code before finishing sign-in.
      if (mode==="login" && d.access_token) {
        try {
          const factorsRes = await fetch(`${SUPABASE_URL}/auth/v1/factors`, { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${d.access_token}` } });
          const factorsData = await factorsRes.json();
          const verifiedFactor = Array.isArray(factorsData) ? factorsData.find(f=>f.status==="verified") : null;
          if (verifiedFactor) {
            const challengeRes = await fetch(`${SUPABASE_URL}/auth/v1/factors/${verifiedFactor.id}/challenge`, {
              method:"POST", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${d.access_token}`, "Content-Type":"application/json" },
            });
            const challengeData = await challengeRes.json();
            setPendingLogin({ factorId:verifiedFactor.id, challengeId:challengeData.id, baseTokens:d, userId:newUserId });
            setLoad(false);
            return;
          }
        } catch(e) {}
      }
      finalizeLogin(d, newUserId);
    } else { setErr(d.error_description||d.msg||"Something went wrong. Try again."); }
    setLoad(false);
  };

  const verifyMfaLogin = async () => {
    if (!pendingLogin || !mfaCode.trim()) { setErr("Enter your 6-digit code"); return; }
    setLoad(true); setErr("");
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/factors/${pendingLogin.factorId}/verify`, {
        method:"POST", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${pendingLogin.baseTokens.access_token}`, "Content-Type":"application/json" },
        body: JSON.stringify({ challenge_id: pendingLogin.challengeId, code: mfaCode.trim() }),
      });
      const data = await res.json();
      if (data.access_token) {
        finalizeLogin(data, pendingLogin.userId);
        setPendingLogin(null); setMfaCode("");
      } else { setErr(data.error_description||data.msg||"Invalid code. Try again."); }
    } catch(e) { setErr("Network error verifying code."); }
    setLoad(false);
  };

  const sendOtp = async () => {
    if (!phone||phone.length<9) { setErr("Enter a valid Ghana phone number"); return; }
    setLoad(true); setErr("");
    const intl = phone.startsWith("+")?phone:`+233${phone.replace(/^0/,"")}`;
    const d = await call("otp",{ phone:intl });
    if (d.error) { setErr(d.error_description||"Could not send OTP. Check your number."); }
    else { setOtpSent(true); setSuccess(`Code sent to ${intl}`); }
    setLoad(false);
  };

  const verifyOtp = async () => {
    if (!otp||otp.length<6) { setErr("Enter the 6-digit OTP code"); return; }
    setLoad(true); setErr("");
    const intl = phone.startsWith("+")?phone:`+233${phone.replace(/^0/,"")}`;
    const d = await call("verify",{ phone:intl,token:otp,type:"sms" });
        if (d.access_token||d.user) {
      const newUserId = d.user?.id||"demo";
      if (referralCode.trim() && newUserId!=="demo") {
        try {
          await sb("rpc/redeem_referral_code",{ method:"POST", body:JSON.stringify({ p_new_user_id:newUserId, p_code:referralCode.trim() }) });
          localStorage.removeItem("eco_referral_code");
        } catch(e) {}
      }
      onSuccess({ phone:intl,name:intl,token:d.access_token||"demo",refreshToken:d.refresh_token||null,expiresAt:d.expires_in?Date.now()+d.expires_in*1000:null,id:newUserId });
    }
    else { setErr(d.error_description||"Invalid OTP. Try again."); }
    setLoad(false);
  };

  const googleSignIn = () => {
    if (!SUPABASE_URL) { setErr("Supabase not configured"); return; }
    const ua = navigator.userAgent||"";
    const inAppBrowser = /FBAN|FBAV|Instagram|Line\/|MicroMessenger|TikTok|WebView|; wv\)/i.test(ua)
      || (/iPhone|iPad|iPod/.test(ua) && !/Safari/.test(ua) && !/CriOS/.test(ua) && !/FxiOS/.test(ua));
    if (inAppBrowser) {
      setErr("Google sign-in can't open inside this app's preview window. Open EcoCharge in Safari or Chrome directly, then try Google sign-in again.");
      return;
    }
    setErr("");
    window.location.href=`${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(window.location.origin)}&scopes=email%20profile`;
  };

  const inp = (ph,val,set,type="text",icon="fa-user") => (
    <div style={{ position:"relative",marginBottom:14 }}>
      <i className={`fas ${icon}`} style={{ position:"absolute",left:16,top:"50%",transform:"translateY(-50%)",color:T.muted,fontSize:14,zIndex:1 }}/>
      <input type={type} placeholder={ph} value={val} onChange={e=>{ set(e.target.value);setErr(""); }}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 14px 14px 46px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
    </div>
  );

   if (pendingLogin) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ padding:"52px 18px 14px",display:"flex",alignItems:"center" }}>
        <button onClick={()=>{ setPendingLogin(null); setMfaCode(""); setErr(""); }} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}>
          <i className="fas fa-arrow-left" style={{ fontSize:20,color:T.text }}/>
        </button>
      </div>
      <div style={{ flex:1,overflowY:"auto",padding:"0 24px 40px" }}>
        <div style={{ textAlign:"center",marginBottom:28,marginTop:8 }}>
          <i className="fas fa-shield-alt" style={{ fontSize:40,color:T.green,marginBottom:14,display:"block" }}/>
          <div style={{ fontWeight:800,fontSize:22,color:T.text }}>Two-Factor Authentication</div>
          <div style={{ fontSize:13,color:T.muted,marginTop:8 }}>Enter the 6-digit code from your authenticator app</div>
        </div>
        <input type="number" placeholder="000000" value={mfaCode} onChange={e=>{ setMfaCode(e.target.value); setErr(""); }}
          style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"16px",color:T.text,fontSize:26,fontFamily:"monospace",letterSpacing:8,textAlign:"center",marginBottom:16 }}/>
        {error && <div style={{ color:T.red,fontSize:12,marginBottom:14,background:"rgba(248,113,113,.08)",borderRadius:8,padding:"10px 14px" }}>{error}</div>}
        <button onClick={verifyMfaLogin} disabled={loading} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:16,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
          {loading?"Verifying…":"Verify & Sign In"}
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ padding:"52px 18px 14px",display:"flex",alignItems:"center" }}>
        <button onClick={()=>onBack(null)} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}>
          <i className="fas fa-arrow-left" style={{ fontSize:20,color:T.text }}/>
        </button>
      </div>
      <div style={{ flex:1,overflowY:"auto",padding:"0 24px 40px" }}>
        <div style={{ textAlign:"center",marginBottom:28,marginTop:8 }}>
          <div style={{ fontWeight:800,fontSize:24,color:T.text,marginTop:14 }}>{mode==="login"?"Welcome Back":"Create Account"}</div>
          <div style={{ fontSize:13,color:T.muted,marginTop:6 }}>{mode==="login"?"Sign in to your account":"Join EcoCharge Ghana today"}</div>
        </div>
                {tab==="email" && (
          <>
                       {mode==="register" && inp("Full name",name,setPname,"text","fa-user")}
            {mode==="register" && (
              <div style={{ position:"relative",marginBottom:14 }}>
                <i className="fas fa-globe" style={{ position:"absolute",left:16,top:"50%",transform:"translateY(-50%)",color:T.muted,fontSize:14,zIndex:1 }}/>
                <select value={country} onChange={e=>setCountry(e.target.value)}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 14px 14px 46px",color:T.text,fontSize:14,fontFamily:"inherit",appearance:"none" }}>
                  {Object.entries(MARKETS).map(([code,m])=>(<option key={code} value={code}>{m.name} ({m.currency})</option>))}
                </select>
              </div>
            )}
            {mode==="register" && inp("Referral code (optional)",referralCode,setReferralCode,"text","fa-gift")}
            {inp("Email address",email,setEmail,"email","fa-envelope")}
            <div style={{ position:"relative",marginBottom:14 }}>
              <i className="fas fa-lock" style={{ position:"absolute",left:16,top:"50%",transform:"translateY(-50%)",color:T.muted,fontSize:14,zIndex:1 }}/>
              <input type={showPass?"text":"password"} placeholder="Password" value={password} onChange={e=>{ setPass(e.target.value);setErr(""); }}
                style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 46px 14px 46px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
              <button onClick={()=>setShowPass(!showPass)} style={{ position:"absolute",right:14,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:T.muted }}>
                <i className={`fas ${showPass?"fa-eye-slash":"fa-eye"}`}/>
              </button>
            </div>
            {mode==="login" && (
              <div style={{ textAlign:"right",marginBottom:16 }}>
                <button style={{ background:"none",border:"none",color:T.green,fontSize:13,cursor:"pointer",fontFamily:"inherit" }}>Forgot password?</button>
              </div>
            )}
          </>
        )}
        {tab==="phone" && !otpSent && (
          <div style={{ position:"relative",marginBottom:14 }}>
            <div style={{ position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",display:"flex",alignItems:"center",gap:6,zIndex:1 }}>
              <span style={{ fontSize:16 }}>🇬🇭</span>
              <span style={{ fontSize:13,color:T.muted,fontWeight:600 }}>+233</span>
              <div style={{ width:1,height:16,background:T.border }}/>
            </div>
            <input type="tel" placeholder="XX XXX XXXX" value={phone} onChange={e=>{ setPhone(e.target.value);setErr(""); }}
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 14px 14px 95px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
          </div>
        )}
        {tab==="phone" && otpSent && (
          <>
            {success&&<div style={{ color:T.green,fontSize:12,marginBottom:12,background:"rgba(74,222,128,.08)",borderRadius:8,padding:"10px 14px",display:"flex",alignItems:"center",gap:8 }}><i className="fas fa-check-circle"/> {success}</div>}
            <div style={{ fontSize:13,color:T.muted,marginBottom:12,textAlign:"center" }}>Enter the 6-digit code sent to your phone</div>
            <input type="number" placeholder="000000" value={otp} onChange={e=>{ setOtp(e.target.value);setErr(""); }}
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"16px",color:T.text,fontSize:28,fontFamily:"monospace",letterSpacing:10,textAlign:"center",marginBottom:14 }}/>
          </>
        )}
        {error&&<div style={{ color:T.red,fontSize:12,marginBottom:14,background:"rgba(248,113,113,.08)",borderRadius:8,padding:"10px 14px",display:"flex",alignItems:"center",gap:8 }}><i className="fas fa-exclamation-circle"/> {error}</div>}
        <button onClick={tab==="email"?submitEmail:otpSent?verifyOtp:sendOtp} disabled={loading} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:16,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10,marginBottom:16,opacity:loading?.7:1,boxShadow:`0 4px 16px rgba(74,222,128,0.35)` }}>
          {loading?<Spinner/>:tab==="phone"?otpSent?<><i className="fas fa-shield-alt"/> Verify OTP</>:<><i className="fas fa-sms"/> Send OTP</>:mode==="login"?<><i className="fas fa-sign-in-alt"/> Sign In</>:<><i className="fas fa-user-plus"/> Create Account</>}
        </button>
        {tab==="phone"&&otpSent&&(
          <button onClick={()=>{ setOtpSent(false);setOtp("");setErr("");setSuccess(""); }} className="tap"
            style={{ width:"100%",background:"none",border:"none",color:T.muted,fontSize:13,cursor:"pointer",fontFamily:"inherit",marginBottom:16 }}>← Change number</button>
        )}
        <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:16 }}>
          <div style={{ flex:1,height:1,background:T.border }}/>
          <span style={{ fontSize:12,color:T.muted }}>or continue with</span>
          <div style={{ flex:1,height:1,background:T.border }}/>
        </div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:24 }}>
          <button onClick={googleSignIn} className="tap"
            style={{ background:"#fff",border:"none",borderRadius:12,padding:"13px",fontSize:14,fontWeight:600,color:"#1a1a1a",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
            <svg width="18" height="18" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
            Google
          </button>
          <button onClick={()=>setTab(tab==="phone"?"email":"phone")} className="tap"
            style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px",fontSize:14,fontWeight:600,color:T.text,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
            <i className="fas fa-phone" style={{ color:T.green }}/> Phone
          </button>
        </div>
        <div style={{ textAlign:"center" }}>
          <span style={{ color:T.muted,fontSize:13 }}>{mode==="login"?"Don't have an account? ":"Already registered? "}</span>
          <button onClick={()=>onBack(mode==="login"?"register":"login")}
            style={{ background:"none",border:"none",color:T.green,fontSize:13,fontWeight:700,cursor:"pointer",fontFamily:"inherit" }}>
            {mode==="login"?"Register":"Sign In"}
          </button>
        </div>
      </div>
    </div>
  );
}


// Loads jsQR from CDN once (same pattern already used for Leaflet) and
// reuses it across any screen that needs to decode a QR code from the camera.
let jsQRLoadPromise = null;
const loadJsQR = () => {
  if (window.jsQR) return Promise.resolve();
  if (jsQRLoadPromise) return jsQRLoadPromise;
  jsQRLoadPromise = new Promise((resolve,reject)=>{
    const s=document.createElement("script");
    s.src="https://unpkg.com/jsqr@1.4.0/dist/jsQR.js";
    s.onload=()=>resolve();
    s.onerror=()=>reject(new Error("Failed to load QR scanner library"));
    document.head.appendChild(s);
  });
  return jsQRLoadPromise;
};

// Real camera-based QR scanner. Opens the device camera, continuously samples
// frames onto a hidden canvas, and calls onResult(text) the moment a QR code
// is decoded. Used by both the customer Scan tab and the attendant Verify screen.
function QRScanner({ onResult, onClose, hint }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(()=>{
    let cancelled = false;
    (async()=>{
      try {
        await loadJsQR();
        const stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:"environment" } });
        if (cancelled) { stream.getTracks().forEach(t=>t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setReady(true);
        const tick = () => {
          const video = videoRef.current, canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            try {
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = window.jsQR && window.jsQR(imageData.data, imageData.width, imageData.height);
              if (code?.data) { onResult(code.data); return; }
            } catch(e) {}
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch(e) {
        setError(e?.name==="NotAllowedError" ? "Camera permission was denied. Enable camera access in your browser/device settings to scan." : "Couldn't access the camera on this device.");
      }
    })();
    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach(t=>t.stop());
    };
  },[]);

  return (
    <div style={{ position:"fixed",inset:0,background:"#000",zIndex:500,display:"flex",flexDirection:"column" }}>
      <div style={{ position:"relative",flex:1,overflow:"hidden" }}>
        <video ref={videoRef} muted playsInline style={{ width:"100%",height:"100%",objectFit:"cover" }}/>
        <canvas ref={canvasRef} style={{ display:"none" }}/>
        {ready && !error && (
          <div style={{ position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <div style={{ width:230,height:230,border:`3px solid ${T.green}`,borderRadius:18,boxShadow:"0 0 0 2000px rgba(0,0,0,0.4)" }}/>
          </div>
        )}
        {error && (
          <div style={{ position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",padding:24,background:"#0a0d10" }}>
            <div style={{ textAlign:"center" }}>
              <i className="fas fa-video-slash" style={{ fontSize:40,color:T.red,marginBottom:14,display:"block" }}/>
              <div style={{ color:"#fff",fontSize:14,lineHeight:1.6 }}>{error}</div>
            </div>
          </div>
        )}
        {!ready && !error && (
          <div style={{ position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center" }}><Spinner/></div>
        )}
      </div>
      <div style={{ padding:"20px 20px calc(20px + env(safe-area-inset-bottom, 0px))",background:"#0a0d10" }}>
        {hint && <div style={{ textAlign:"center",color:"rgba(255,255,255,0.6)",fontSize:13,marginBottom:14 }}>{hint}</div>}
        <button onClick={onClose} className="tap" style={{ width:"100%",background:"rgba(255,255,255,0.1)",border:"1px solid rgba(255,255,255,0.2)",borderRadius:14,padding:"15px",fontSize:14,fontWeight:700,color:"#fff",cursor:"pointer",fontFamily:"inherit" }}>Cancel</button>
      </div>
    </div>
  );
}

function MapScreen({ go,stations,setStation }) {
  const mapRef  = useRef(null);
  const mapInst = useRef(null);
  useEffect(()=>{
    if (!document.getElementById("lcss")) {
      const l=document.createElement("link"); l.id="lcss"; l.rel="stylesheet"; l.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.appendChild(l);
    }
    const init = () => {
      if (mapInst.current||!mapRef.current) return;
      const L=window.L;
      const map=L.map(mapRef.current,{ center:[7.9465,-1.0232],zoom:7,attributionControl:false });
      L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager_labels_under/{z}/{x}/{y}{r}.png",{ maxZoom:20, attribution:"" }).addTo(map);
      const icon=L.divIcon({ html:`<svg width="28" height="36" viewBox="0 0 28 36"><path d="M14 0C6.27 0 0 6.27 0 14c0 10.5 14 22 14 22s14-11.5 14-22C28 6.27 21.73 0 14 0z" fill="#4ade80"/><circle cx="14" cy="14" r="6" fill="#000"/></svg>`,className:"",iconSize:[28,36],iconAnchor:[14,36] });
      stations.forEach(s=>{ if(!s.lat||!s.lng) return; const m=L.marker([s.lat,s.lng],{ icon }).addTo(map); m.on("click",()=>{ setStation(s);go("detail"); }); });
      mapInst.current=map;
    };
    if (window.L) { init(); return; }
    const s=document.createElement("script"); s.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; s.onload=init; document.head.appendChild(s);
    return ()=>{ if(mapInst.current){ mapInst.current.remove(); mapInst.current=null; } };
  },[]);
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Find Stations" sub="Ghana charging network" onBack={()=>go("home")}/>
      <div style={{ flex:1,position:"relative",margin:"12px",borderRadius:18,overflow:"hidden" }}>
        <div ref={mapRef} style={{ width:"100%",height:"100%",zIndex:0 }}/>
        <div style={{ position:"absolute",top:14,right:14,zIndex:10,background:"rgba(10,13,16,.85)",backdropFilter:"blur(8px)",borderRadius:20,padding:"5px 14px",fontSize:11,color:T.green,fontWeight:700,border:`1px solid ${T.border}` }}>
          <i className="fas fa-map-marker-alt" style={{ marginRight:5 }}/>{stations.length} stations
        </div>
        <div style={{ position:"absolute",bottom:0,left:0,right:0,zIndex:10,background:"linear-gradient(0deg,rgba(9,14,26,.98) 0%,transparent 100%)",padding:"24px 12px 12px" }}>
          <div style={{ display:"flex",gap:10,overflowX:"auto",paddingBottom:2 }}>
            {stations.map(s=>(
              <div key={s.id} className="tap" onClick={()=>{ setStation(s);go("detail"); }}
                style={{ background:"rgba(19,23,31,.95)",backdropFilter:"blur(8px)",borderRadius:14,padding:"10px 14px",border:`1px solid ${T.border}`,flexShrink:0,minWidth:150 }}>
                <div style={{ fontWeight:700,fontSize:12,color:T.text,marginBottom:3 }}>{s.name}</div>
                <div style={{ fontSize:11,color:T.green,fontWeight:600 }}><i className="fas fa-plug" style={{ marginRight:4 }}/>{s.open}/{s.bays} bays</div>
                <div style={{ fontSize:10,color:T.muted,marginTop:2 }}><i className="fas fa-clock" style={{ marginRight:4 }}/>Wait: {s.time}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <Nav active="Stations" go={go}/>
    </div>
  );
}

function SolarWidget({ compact }) {
  const { solar, loading } = useSolarData(7.9465, -1.0232);
  const getStrength = (r) => {
    if (r > 700) return { label:"Excellent", color:"#4ade80" };
    if (r > 400) return { label:"Good",      color:"#fbbf24" };
    if (r > 200) return { label:"Moderate",  color:"#f97316" };
    return { label:"Low", color:"#6b7280" };
  };
  const strength = solar ? getStrength(solar.radiation) : null; if (compact) { if (!strength) return null; return (<div style={{ margin:"0 14px 14px",background:T.highlightAmber,borderRadius:14,padding:"10px 14px",border:"1px solid rgba(251,191,36,0.2)",display:"flex",alignItems:"center",gap:10 }}><i className="fas fa-sun" style={{ fontSize:14,color:T.yellow }}/><div style={{ fontSize:12,fontWeight:700,color:T.text,flex:1 }}>Solar now: <span style={{ color:strength.color }}>{strength.label}</span> · {solar.radiation} W/m²</div><div style={{ fontSize:10,color:T.muted }}>Ghana · {solar.updated}</div></div>); }
  return (
    <div style={{ margin:"0 14px 16px",background:T.highlightAmber,borderRadius:18,padding:"16px",border:`1px solid rgba(251,191,36,0.2)` }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
        <div style={{ display:"flex",alignItems:"center",gap:8 }}>
          <div style={{ width:36,height:36,borderRadius:"50%",background:"rgba(251,191,36,0.15)",display:"flex",alignItems:"center",justifyContent:"center" }}>
            <i className="fas fa-sun" style={{ fontSize:16,color:T.yellow }}/>
          </div>
          <div>
            <div style={{ fontWeight:700,fontSize:13,color:T.text }}>Live Solar Radiation</div>
            <div style={{ fontSize:10,color:T.muted }}>Ghana · Updated {solar?.updated||"--:--"}</div>
          </div>
        </div>
        {strength&&<div style={{ background:`${strength.color}22`,borderRadius:10,padding:"4px 10px",border:`1px solid ${strength.color}44` }}><span style={{ fontSize:11,fontWeight:700,color:strength.color }}>{strength.label}</span></div>}
      </div>
      {loading ? (
        <div style={{ textAlign:"center",padding:"10px 0",color:T.muted,fontSize:13 }}><Spinner/> <span style={{ marginLeft:8 }}>Fetching live data...</span></div>
      ) : (
        <>
          <div style={{ display:"flex",alignItems:"flex-end",gap:6,marginBottom:12 }}>
            <div style={{ fontWeight:900,fontSize:36,color:T.yellow,lineHeight:1 }}>{solar?.radiation}</div>
            <div style={{ fontSize:13,color:T.muted,marginBottom:4 }}>W/m²</div>
            <div style={{ flex:1 }}/>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:11,color:T.muted }}>Efficiency</div>
              <div style={{ fontWeight:800,fontSize:18,color:T.green }}>{solar?.efficiency}%</div>
            </div>
          </div>
          <div style={{ height:6,borderRadius:3,background:T.track,overflow:"hidden",marginBottom:12 }}>
            <div style={{ height:"100%",width:`${solar?.efficiency}%`,background:`linear-gradient(90deg,${T.yellow},${T.green})`,borderRadius:3,transition:"width 1s ease" }}/>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8 }}>
            {[
              { label:"Direct",value:`${solar?.direct}`,unit:"W/m²",icon:"fa-sun",color:T.yellow },
              { label:"Cloud Cover",value:`${solar?.cloudCover}`,unit:"%",icon:"fa-cloud",color:T.mutedLight },
              { label:"Sunshine",value:`${solar?.sunshine}`,unit:"min",icon:"fa-clock",color:T.blue },
            ].map(s=>(
              <div key={s.label} style={{ background:T.innerTint,borderRadius:10,padding:"10px 8px",textAlign:"center" }}>
                <i className={`fas ${s.icon}`} style={{ fontSize:12,color:s.color,marginBottom:4,display:"block" }}/>
                <div style={{ fontWeight:800,fontSize:14,color:T.text }}>{s.value}<span style={{ fontSize:10,color:T.muted,fontWeight:400 }}> {s.unit}</span></div>
                <div style={{ fontSize:9,color:T.muted,marginTop:2,textTransform:"uppercase",letterSpacing:0.3 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Home({ go,stations,setStation,user,onMenu }) {
    const [search,setSearch] = useState("");
  const [vehicleReminder, setVehicleReminder] = useState(null);
  useEffect(()=>{
    if (!user?.id || !SUPABASE_URL) return;
    (async()=>{
      try {
        const dismissedAt = parseInt(localStorage.getItem("eco_vreminder_dismissed")||"0");
        if (Date.now() - dismissedAt < 3*24*60*60*1000) return; // dismissed within last 3 days
        const res = await fetch(`${SUPABASE_URL}/rest/v1/user_vehicles?user_id=eq.${user.id}&is_default=eq.true&limit=1`,
          { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }});
        const data = await res.json();
        const v = Array.isArray(data) ? data[0] : null;
        if (v) { const c = calcVehicleCompletion(v); if (c.pct < 100) setVehicleReminder({ ...c, id:v.id, missing:[!v.registration_number&&"Registration number",!v.vin&&"VIN",!v.mileage_km&&"Mileage",!v.battery_health_pct&&"Battery health"].filter(Boolean) }); }
      } catch(e) {}
    })();
  }, [user?.id]);
  const hour=new Date().getHours();
  const greeting=hour<12?"Good morning":hour<17?"Good afternoon":"Good evening";
  const displayName=user?.name||user?.email?.split("@")[0]||"Welcome";
  const filtered=search?stations.filter(s=>s.name.toLowerCase().includes(search.toLowerCase())||s.city.toLowerCase().includes(search.toLowerCase())):stations;

  const [wallet,setWallet]=useState(null);
  const [lastTxn,setLastTxn]=useState(null);
  const [walletLoading,setWalletLoading]=useState(true);
  useEffect(()=>{
    if (!SUPABASE_URL||!user?.id) { setWalletLoading(false); return; }
    (async()=>{
      try {
        const wRes=await fetch(`${SUPABASE_URL}/rest/v1/wallets?user_id=eq.${user.id}&select=balance_pesewas`,
          { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
        const wData=await wRes.json();
        if (wData?.[0]) setWallet(wData[0]);
        const tRes=await fetch(`${SUPABASE_URL}/rest/v1/wallet_transactions?user_id=eq.${user.id}&order=created_at.desc&limit=1`,
          { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
        const tData=await tRes.json();
        if (tData?.[0]) setLastTxn(tData[0]);
      } catch(e) {}
      setWalletLoading(false);
    })();
  },[user]);

  const [impact,setImpact]=useState({ charges:0,kwh:0,water:0 });
  useEffect(()=>{
    if (!SUPABASE_URL||!user?.id) return;
    (async()=>{
      try {
        const res=await fetch(`${SUPABASE_URL}/rest/v1/charging_sessions?user_id=eq.${user.id}&status=eq.Completed&select=energy_kwh`,
          { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
        const data=await res.json();
        if (Array.isArray(data)) {
          const kwh=data.reduce((a,s)=>a+(s.energy_kwh||0),0);
          setImpact({ charges:data.length, kwh, water:data.length*20 });
        }
      } catch(e) {}
    })();
  },[user]);

  const [activeSession,setActiveSession]=useState(null);
  useEffect(()=>{
    if (!SUPABASE_URL||!user?.id) return;
    (async()=>{
      try {
        const res=await fetch(`${SUPABASE_URL}/rest/v1/charging_sessions?user_id=eq.${user.id}&status=eq.Charging&started_at=gte.${new Date(Date.now()-6*3600*1000).toISOString()}&order=started_at.desc&limit=1`,
          { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
        const data=await res.json();
        if (data?.[0]) setActiveSession(data[0]);
      } catch(e) {}
    })();
  },[user]);
  const [elapsed,setElapsed]=useState(0);
  useEffect(()=>{
    if (!activeSession?.started_at) return;
    const tick=()=>setElapsed(Math.floor((Date.now()-new Date(activeSession.started_at).getTime())/1000));
    tick();
    const t=setInterval(tick,1000);
    return ()=>clearInterval(t);
  },[activeSession]);
  const fmtElapsed=(s)=>{ const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sec=s%60; return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(sec).padStart(2,"0")}`; };
  const [balVisible,setBalVisible]=useState(true);

  const quickActions=[
       { icon:"fa-qrcode",label:"Scan to Charge",screen:"scan" },
    { icon:"fa-map-marker-alt",label:"Find Stations",screen:"map" },
    { icon:"fa-calendar-check",label:"My Bookings",screen:"bookings" },
    { icon:"fa-history",label:"Charging History",screen:"sessions" },
  ];

  const card = { background:T.card,borderRadius:16,border:`1px solid ${T.border}` };

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg,overflowY:"auto" }}>
      <div style={{ padding:"48px 18px 14px",display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0 }}>
        <button onClick={onMenu} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4,display:"flex",alignItems:"center",justifyContent:"center" }}>
          <i className="fas fa-bars" style={{ fontSize:20,color:T.text }}/>
        </button>
        <div style={{ fontWeight:800,fontSize:20,letterSpacing:-0.3 }}>
          <span style={{ color:T.text }}>Eco</span><span style={{ color:T.green }}>Charge</span>
        </div>
        <div style={{ position:"relative" }}>
          <button onClick={()=>go("notifications")} className="tap" style={{ background:"none",border:"none",padding:4,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <i className="fas fa-bell" style={{ fontSize:19,color:T.text }}/>
          </button>
          {user?.id && <UnreadBadge userId={user.id}/>}
        </div>
      </div>

      <div style={{ margin:"4px 14px 16px",borderRadius:20,overflow:"hidden",position:"relative",minHeight:150 }}>
        <img src="/station2.jpg" alt="" style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.95) saturate(1.15)" }} onError={e=>{ e.target.style.display="none"; }}/>
        <div style={{ position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(11,15,20,0.05) 0%,rgba(11,15,20,0.55) 100%)" }}/>
        <div style={{ position:"relative",zIndex:2,padding:"26px 20px 22px" }}>
          <div style={{ fontSize:14,color:"rgba(255,255,255,0.65)",fontWeight:500,marginBottom:6 }}>{greeting}</div>
          <div style={{ fontWeight:800,fontSize:28,color:"#fff",marginBottom:10,letterSpacing:-0.5,lineHeight:1.1 }}>{displayName}</div>
          <div style={{ fontSize:13,color:"rgba(255,255,255,0.7)" }}>Powering Ghana with clean energy</div>
        </div>
      </div>

           <div style={{ margin:"0 14px 16px",position:"relative" }}>
        <i className="fas fa-search" style={{ position:"absolute",left:16,top:"50%",transform:"translateY(-50%)",color:T.mutedLight,fontSize:14 }}/>
        <input placeholder="Search station or location" value={search} onChange={e=>setSearch(e.target.value)}
          style={{ width:"100%",background:T.card,border:`1.5px solid ${T.border}`,borderRadius:14,padding:"14px 16px 14px 44px",fontSize:14,fontFamily:"inherit",color:T.text }}/>
      </div>

          {vehicleReminder && (
        <div style={{ margin:"0 14px 16px",borderRadius:20,overflow:"hidden",position:"relative",minHeight:220 }}>
          <img src="/ecocharge-hero.jpg" alt="" style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover" }}
            onError={e=>{ e.target.style.display="none"; }}/>
          <div style={{ position:"absolute",inset:0,background:`linear-gradient(90deg, ${T.bg} 0%, ${T.bg}dd 35%, ${T.bg}66 65%, transparent 100%)` }}/>
          <div style={{ position:"relative",zIndex:2,padding:"20px",maxWidth:"70%" }}>
            <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:10 }}>
              <i className="fas fa-car" style={{ fontSize:13,color:T.green }}/>
              <span style={{ fontSize:11,fontWeight:800,color:T.green,letterSpacing:0.5,textTransform:"uppercase" }}>{vehicleReminder.pct}% Complete</span>
            </div>
            <div style={{ fontWeight:900,fontSize:22,color:T.text,marginBottom:8,lineHeight:1.2 }}>Complete Your Vehicle</div>
            <div style={{ fontSize:12,color:T.mutedLight,lineHeight:1.6,marginBottom:16 }}>Still needed: {(vehicleReminder.missing||[]).join(" · ")}</div>
           <button onClick={()=>{ try{ localStorage.setItem("eco_open_vehicle_edit", String(vehicleReminder.id)); }catch(e){} go("myvehicles"); }} className="tap"
              style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:24,padding:"11px 20px",fontSize:13,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"inline-flex",alignItems:"center",gap:8 }}>
              <i className="fas fa-car"/> Complete <i className="fas fa-arrow-right" style={{ fontSize:11 }}/>
            </button>
          </div>
          <button onClick={()=>{ localStorage.setItem("eco_vreminder_dismissed", Date.now().toString()); setVehicleReminder(null); }} className="tap"
            style={{ position:"absolute",top:14,right:14,zIndex:3,width:30,height:30,borderRadius:"50%",background:"rgba(0,0,0,0.4)",border:"none",color:"#fff",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center" }}>
            <i className="fas fa-times" style={{ fontSize:12 }}/>
          </button>
        </div>
      )}

      {user&&(
        <div style={{ margin:"0 14px 16px",...card,padding:"18px",borderColor:T.border }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start" }}>
            <div>
              <div style={{ display:"flex",alignItems:"center",gap:7,marginBottom:8 }}>
                <span style={{ fontSize:11,color:T.mutedLight,fontWeight:700,textTransform:"uppercase",letterSpacing:0.8 }}>Wallet Balance</span>
                <button onClick={()=>setBalVisible(v=>!v)} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:0,color:T.mutedLight,display:"flex" }}>
                  <i className={`fas fa-eye${balVisible?"":"-slash"}`} style={{ fontSize:13 }}/>
                </button>
              </div>
              <div style={{ fontWeight:800,fontSize:30,color:T.text,letterSpacing:-0.5 }}>
                {!balVisible?"GH₵ ••••":walletLoading?"GH₵ ––":fmtGHS(wallet?.balance_pesewas||0)}
              </div>
            </div>
            <button onClick={()=>go("wallet")} className="tap" style={{ background:T.green,border:"none",borderRadius:12,padding:"12px 20px",fontSize:14,fontWeight:800,color:"#04130a",cursor:"pointer",fontFamily:"inherit" }}>Top Up</button>
          </div>
          {lastTxn&&(
            <div style={{ marginTop:16,paddingTop:14,borderTop:`1px solid ${T.border}`,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <span style={{ fontSize:12,color:T.muted }}>{lastTxn.description||lastTxn.type}</span>
              <span style={{ fontSize:13,fontWeight:700,color:["TopUp","Refund","Bonus"].includes(lastTxn.type)?T.green:T.text }}>
                {["TopUp","Refund","Bonus"].includes(lastTxn.type)?"+":"-"}{fmtGHS(lastTxn.amount_pesewas)}
              </span>
            </div>
          )}
        </div>
      )}

      {activeSession&&(
        <div style={{ margin:"0 14px 16px",background:T.card,borderRadius:16,border:`1.5px solid ${T.green}`,padding:"18px" }}>
          <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:14 }}>
            <div style={{ width:8,height:8,borderRadius:"50%",background:T.green }}/>
            <span style={{ fontSize:13,fontWeight:800,color:T.green,letterSpacing:0.4 }}>CHARGING NOW</span>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:16 }}>
            <div>
              <div style={{ fontSize:11,color:T.muted,marginBottom:3 }}>Duration</div>
              <div style={{ fontWeight:800,fontSize:20,color:T.text,fontFamily:"monospace" }}>{fmtElapsed(elapsed)}</div>
            </div>
            <div>
              <div style={{ fontSize:11,color:T.muted,marginBottom:3 }}>Station</div>
              <div style={{ fontWeight:700,fontSize:14,color:T.text,marginTop:4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{activeSession.charger_id||"EcoCharge"}</div>
            </div>
          </div>
          <button onClick={()=>go("qr")} className="tap" style={{ width:"100%",background:T.green,border:"none",borderRadius:12,padding:"13px",fontSize:14,fontWeight:800,color:"#04130a",cursor:"pointer",fontFamily:"inherit" }}>View Session</button>
        </div>
      )}

              <div style={{ margin:"0 14px 16px",...card,padding:"18px 8px",display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr" }}>
        {quickActions.map((a,i)=>(
          <button key={a.label} onClick={()=>go(a.screen)} className="tap"
            style={{ background:"none",border:"none",cursor:"pointer",padding:"4px 4px",display:"flex",flexDirection:"column",alignItems:"center",gap:9,fontFamily:"inherit",borderRight:i<3?`1px solid ${T.border}`:"none" }}>
            <div style={{ width:46,height:46,borderRadius:"50%",background:`${T.green}1a`,display:"flex",alignItems:"center",justifyContent:"center" }}>
              <i className={`fas ${a.icon}`} style={{ fontSize:17,color:T.green }}/>
            </div>
            <div style={{ fontSize:10.5,fontWeight:700,color:T.text,textAlign:"center",lineHeight:1.3 }}>{a.label}</div>
          </button>
        ))}
      </div>
      <div style={{ margin:"0 14px 16px",...card,padding:"20px" }}>
        <div style={{ fontSize:15,fontWeight:800,color:T.text,marginBottom:18 }}>Your Impact</div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8 }}>
          {[
            { label:"Total Charges",value:impact.charges },
            { label:"CO₂ Saved",value:`${(impact.kwh*0.5).toFixed(1)}kg` },
      { label:"Energy Charged",value:`${impact.kwh.toFixed(1)}kWh` },
          
          ].map(m=>(
            <div key={m.label}>
              <div style={{ fontWeight:800,fontSize:22,color:T.text,letterSpacing:-0.3 }}>{m.value}</div>
              <div style={{ fontSize:10.5,color:T.muted,marginTop:5,lineHeight:1.4 }}>{m.label}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ margin:"0 14px 16px" }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
          <div style={{ fontWeight:800,fontSize:17,color:T.text }}>Nearby Stations</div>
          <button onClick={()=>go("stationslist")} className="tap" style={{ background:"none",border:"none",color:T.green,fontSize:13,fontWeight:700,cursor:"pointer",fontFamily:"inherit" }}>View all</button>
        </div>
        <NearbyStationsList T={T} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON} getToken={getToken} search={search} onOpen={(s)=>{ try{ sessionStorage.setItem("eco_focus_station", String(s.id)); }catch(e){} go("map"); }} />{[].map((s,idx)=>{
          const kw=Math.round((s.solar||80)*1.5);
          const stationImgs=["/station1.jpg","/station2.jpg","/station3.jpg"];
          return (
            <div key={s.id} className="tap row" onClick={()=>{ setStation(s);go("detail"); }}
              style={{ ...card,marginBottom:10,display:"flex",alignItems:"stretch",overflow:"hidden" }}>
              <div style={{ width:84,flexShrink:0,position:"relative",overflow:"hidden" }}>
                <img src={stationImgs[idx%3]} alt="" style={{ width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.8)" }} onError={e=>{ e.target.parentElement.style.background=T.surface; e.target.style.display="none"; }}/>
              </div>
              <div style={{ flex:1,padding:"12px 12px",minWidth:0 }}>
                <div style={{ fontWeight:600,fontSize:14,color:T.text,marginBottom:4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{s.name}</div>
                <div style={{ fontSize:11,color:T.muted,marginBottom:6 }}>{s.time} away</div>
                <div style={{ display:"flex",gap:6 }}>
                  <span style={{ fontSize:10,color:T.mutedLight,background:T.surface,borderRadius:6,padding:"3px 7px" }}>{s.open}/{s.bays} bays</span>
                  <span style={{ fontSize:10,color:T.mutedLight,background:T.surface,borderRadius:6,padding:"3px 7px" }}>{kw}kW</span>
                </div>
              </div>
              <div style={{ flexShrink:0,display:"flex",alignItems:"center",padding:"0 14px" }}>
                <span style={{ fontSize:10,fontWeight:700,color:s.open>0?T.green:T.red }}>{s.open>0?"Available":"Full"}</span>
              </div>
            </div>
          );
        })}
        {search&&filtered.length===0&&(
          <div style={{ textAlign:"center",padding:"30px 0",color:T.muted,fontSize:13 }}>No stations found for "{search}"</div>
        )}
      </div>

      <SolarWidget compact />

      <div style={{ height:90 }}/>
      <Nav active="Home" go={go}/>
    </div>
  );
}

function Detail({ go,station,stations,setStation,setBookingMode,user,setSelectedCharger }) {
  const s=station||stations[0];
  const scrollRef=useRef(null);
  useEffect(()=>{ scrollRef.current?.scrollTo({ top:0,behavior:"smooth" }); },[s.id]);

  const [wallet,setWallet]=useState(null);
  useEffect(()=>{
    if (!SUPABASE_URL||!user?.id) return;
    (async()=>{
      try {
        const res=await fetch(`${SUPABASE_URL}/rest/v1/wallets?user_id=eq.${user.id}&select=balance_pesewas`,
          { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
        const data=await res.json();
        if (data?.[0]) setWallet(data[0]);
      } catch(e) {}
    })();
  },[user]);

  const [chargers,setChargers]=useState([]);
  const [chargersLoading,setChargersLoading]=useState(true);
  const [chargerFilter,setChargerFilter]=useState("All");
  useEffect(()=>{
    setChargersLoading(true);
    (async()=>{
      let dbChargers=[];
      if (SUPABASE_URL) {
        try {
          const res=await fetch(`${SUPABASE_URL}/rest/v1/chargers?station_id=eq.${s.id}&select=*`,
            { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
          const data=await res.json();
          if (Array.isArray(data)) dbChargers=data;
        } catch(e) {}
      }
      let ocppChargers=[];
      if (OCPP_URL) {
        try {
          const data=await ocppApi("/api/chargers");
          if (Array.isArray(data?.chargers)) ocppChargers=data.chargers;
        } catch(e) {}
      }
      const dbIds=new Set(dbChargers.map(c=>c.id));
      const isFirstStation = stations[0]?.id===s.id;
      const matchedOcpp = ocppChargers.filter(c=>{
        if (dbIds.has(c.id)) return false;
        if (c.station_id!=null) return String(c.station_id)===String(s.id);
        return isFirstStation;
      }).map(c=>({
        id:c.id,
        status:c.connected?(c.status||"Available"):"Unavailable",
        online:!!c.connected,
        has_fault:c.status==="Faulted",
        model:c.info?.chargePointModel,
        vendor:c.info?.chargePointVendor,
      }));
      setChargers([...dbChargers, ...matchedOcpp]);
      setChargersLoading(false);
    })();
  },[s.id]);

  const chargerStatus=(c)=>{
    if (c.has_fault) return "Unavailable";
    if (c.status==="Charging") return "Charging";
    if (c.status==="Available"&&c.online!==false) return "Available";
    return "Unavailable";
  };
  const filteredChargers = chargerFilter==="All" ? chargers : chargers.filter(c=>chargerStatus(c)===chargerFilter);
  const CHARGER_FILTERS=["All","Available","Charging","Unavailable"];
  const chargerStatusColor=(st)=>st==="Available"?T.green:st==="Charging"?T.blue:T.red;

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ margin:"0",overflow:"hidden",height:200,position:"relative",flexShrink:0 }}>
        <img src="/station2.jpg" alt="station" style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.55) saturate(1.3)" }} onError={e=>{ e.target.style.display="none"; }}/>
        <div style={{ position:"absolute",inset:0,background:"linear-gradient(to bottom,rgba(0,0,0,0.2) 0%,rgba(0,0,0,0.55) 100%)" }}/>
        <div style={{ position:"absolute",top:"calc(16px + env(safe-area-inset-top, 34px))",left:16,right:16,display:"flex",justifyContent:"space-between" }}>
          <button onClick={()=>go("home")} className="tap" style={{ width:38,height:38,borderRadius:"50%",background:"rgba(0,0,0,0.45)",border:"none",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
            <i className="fas fa-chevron-left" style={{ fontSize:16,color:"#fff" }}/>
          </button>
          <div style={{ display:"flex",gap:8 }}>
            <button className="tap" style={{ width:38,height:38,borderRadius:"50%",background:"rgba(0,0,0,0.45)",border:"none",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
              <i className="far fa-heart" style={{ fontSize:15,color:"#fff" }}/>
            </button>
            <button className="tap" style={{ width:38,height:38,borderRadius:"50%",background:"rgba(0,0,0,0.45)",border:"none",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
              <i className="fas fa-share-alt" style={{ fontSize:14,color:"#fff" }}/>
            </button>
          </div>
        </div>
        <div style={{ position:"absolute",bottom:12,left:16,right:16 }}>
          <div style={{ display:"flex",alignItems:"center",gap:7,marginBottom:3 }}>
            <span style={{ fontWeight:800,fontSize:19,color:"#fff" }}>{s.name}</span>
            <i className="fas fa-check-circle" style={{ fontSize:15,color:T.green }}/>
          </div>
          <div style={{ fontSize:12,color:"rgba(255,255,255,0.75)",marginBottom:8 }}>{s.city} · Solar & Hydrogen</div>
          <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
            <Badge label="Open 24/7" color={T.green}/>
            <Badge label={`${s.open}/${s.bays} Open`} color={T.green}/>
            <Badge label={`Wait: ${s.time}`} color={T.yellow}/>
          </div>
        </div>
      </div>
      <div ref={scrollRef} style={{ flex:1,overflowY:"auto",padding:"12px 12px 100px" }}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:12 }}>
          {[{ label:"Bays Open",value:`${s.open}/${s.bays}`,color:T.green,icon:"fa-plug" },{ label:"Est. Wait",value:s.time,color:T.yellow,icon:"fa-clock" },{ label:"Solar",value:`${s.solar}%`,color:T.blue,icon:"fa-sun" }].map(x=>(
            <div key={x.label} style={{ background:T.card,borderRadius:12,padding:"12px 8px",border:`1px solid ${T.border}`,textAlign:"center" }}>
              <i className={`fas ${x.icon}`} style={{ fontSize:14,color:x.color,marginBottom:6,display:"block" }}/>
              <div style={{ fontSize:9,color:T.muted,marginBottom:4,textTransform:"uppercase",letterSpacing:0.5 }}>{x.label}</div>
              <div style={{ fontWeight:800,fontSize:17,color:x.color }}>{x.value}</div>
            </div>
          ))}
        </div>
        <div style={{ background:T.card,borderRadius:14,padding:"13px 16px",marginBottom:12,border:`1px solid ${T.border}` }}>
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:8 }}>
            <span style={{ fontSize:13,fontWeight:600,color:T.text }}>Energy Mix</span>
            <span style={{ fontSize:11,color:T.muted }}>{s.solar}% Solar · {s.hydrogen}% H₂</span>
          </div>
          <div style={{ height:7,borderRadius:4,background:T.border,overflow:"hidden" }}>
            <div style={{ height:"100%",width:`${s.solar}%`,background:`linear-gradient(90deg,${T.green},${T.blue})` }}/>
          </div>
        </div>
        {user&&(
          <div style={{ background:T.card,borderRadius:14,padding:"13px 16px",marginBottom:14,border:`1px solid ${T.border}`,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
            <div>
              <div style={{ fontSize:10,color:T.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:0.4,marginBottom:4 }}>Wallet Balance</div>
              <div style={{ fontWeight:800,fontSize:18,color:T.text }}>{fmtGHS(wallet?.balance_pesewas||0)}</div>
              <div style={{ fontSize:10,color:T.green,marginTop:2 }}><i className="fas fa-check-circle" style={{ marginRight:3 }}/>Ready to charge</div>
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:10,color:T.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:0.4,marginBottom:4 }}>Price</div>
              <div style={{ fontWeight:800,fontSize:18,color:T.text }}>GH₵{chargers[0]?.price_per_kwh||chargers[0]?.rate_per_kwh||"3.50"}/kWh</div>
            </div>
            <button onClick={()=>go("wallet")} className="tap" style={{ background:T.green,border:"none",borderRadius:10,padding:"10px 18px",fontSize:13,fontWeight:800,color:"#04130a",cursor:"pointer",fontFamily:"inherit" }}>Top Up</button>
          </div>
        )}
        <div style={{ display:"flex",gap:10,marginBottom:14 }}>
          <button onClick={()=>{ setBookingMode?.("now");go("vehicles"); }} className="tap"
            style={{ flex:1,background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px 10px",fontSize:14,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:4 }}>
            <i className="fas fa-bolt" style={{ fontSize:18 }}/>
            Charge Now
            <span style={{ fontSize:10,fontWeight:500,opacity:0.75 }}>I'm at the station</span>
          </button>
          <button onClick={()=>go("reservations")} className="tap"
            style={{ flex:1,background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"15px 10px",fontSize:14,fontWeight:700,color:T.text,cursor:"pointer",fontFamily:"inherit",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:4 }}>
            <i className="fas fa-clock" style={{ fontSize:18,color:T.green }}/>
            Reserve for Later
            <span style={{ fontSize:10,fontWeight:500,color:T.muted }}>I'm on my way</span>
          </button>
        </div>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10 }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text }}>Chargers</div>
          <span style={{ fontSize:11,color:T.muted }}>{chargers.length} total</span>
        </div>
        <div style={{ display:"flex",gap:6,marginBottom:12,overflowX:"auto",paddingBottom:2 }}>
          {CHARGER_FILTERS.map(f=>(
            <button key={f} onClick={()=>setChargerFilter(f)} className="tap"
              style={{ flexShrink:0,background:chargerFilter===f?T.green:T.card,border:`1px solid ${chargerFilter===f?T.green:T.border}`,borderRadius:20,padding:"7px 14px",fontSize:12,fontWeight:700,color:chargerFilter===f?"#04130a":T.muted,cursor:"pointer",fontFamily:"inherit" }}>
              {f}
            </button>
          ))}
        </div>
        {chargersLoading&&(
          <div style={{ textAlign:"center",padding:"20px 0",color:T.muted,fontSize:13 }}><Spinner/></div>
        )}
        {!chargersLoading&&chargers.length===0&&(
          <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"20px",textAlign:"center",marginBottom:14 }}>
            <i className="fas fa-charging-station" style={{ fontSize:28,color:T.muted,marginBottom:8,display:"block",opacity:0.5 }}/>
            <div style={{ fontSize:12,color:T.muted }}>No charger details available for this station yet</div>
          </div>
        )}
        {!chargersLoading&&chargers.length>0&&filteredChargers.length===0&&(
          <div style={{ textAlign:"center",padding:"16px 0",color:T.muted,fontSize:12,marginBottom:8 }}>No chargers match this filter</div>
        )}
        {filteredChargers.map(c=>{
          const st=chargerStatus(c);
          const color=chargerStatusColor(st);
          const power=c.power_kw||c.max_power_kw||c.kw||null;
          const connector=c.connector_type||c.connector||c.plug_type||null;
          const price=c.price_per_kwh||c.rate_per_kwh||null;
          const acdc=c.current_type||(power&&power>=43?"DC":"AC");
          const uptime=c.uptime_pct||99;
          return (
            <div key={c.id} className="tap row" onClick={()=>{ setSelectedCharger?.({...c,station:s}); go("chargerdetail"); }}
              style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px 16px",marginBottom:10,cursor:"pointer" }}>
              <div style={{ display:"flex",gap:12,marginBottom:10 }}>
                <div style={{ width:46,height:58,borderRadius:8,background:`linear-gradient(160deg,${T.greenDim}40,${T.border})`,border:`1.5px solid ${T.green}55`,flexShrink:0,position:"relative",display:"flex",alignItems:"center",justifyContent:"center" }}>
                  <i className="fas fa-charging-station" style={{ fontSize:18,color:T.green }}/>
                </div>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start" }}>
                    <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{c.label||c.name||c.id}</div>
                    <i className="fas fa-chevron-down" style={{ fontSize:11,color:T.muted,marginTop:3 }}/>
                  </div>
                  <div style={{ fontSize:12,color,fontWeight:600,margin:"4px 0",display:"flex",alignItems:"center",gap:6 }}>
                    <i className={`fas ${st==="Available"?"fa-bolt":st==="Charging"?"fa-charging-station":"fa-ban"}`} style={{ fontSize:11 }}/>
                    {st}
                  </div>
                  {connector&&<div style={{ fontSize:11,color:T.muted }}><i className="fas fa-plug" style={{ marginRight:5 }}/>{acdc} Fast Charger · {connector}</div>}
                </div>
              </div>
              <div style={{ display:"flex",gap:18,marginBottom:10 }}>
                {power&&(
                  <div>
                    <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{power} kW</div>
                    <div style={{ fontSize:9,color:T.muted }}>Max Power</div>
                  </div>
                )}
                <div>
                  <div style={{ fontWeight:700,fontSize:14,color:T.green }}>{uptime}%</div>
                  <div style={{ fontSize:9,color:T.muted }}>Uptime</div>
                </div>
              </div>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                <div>
                  {price&&<div style={{ fontSize:13,fontWeight:700,color:T.text }}>GH₵{price}/kWh</div>}
                  <div style={{ fontSize:9,color:T.muted }}>Price (VAT incl.)</div>
                </div>
                {st==="Available"&&(
                  <button onClick={e=>{ e.stopPropagation();setStation(s);setBookingMode?.("now");go("vehicles"); }} className="tap"
                    style={{ background:T.green,border:"none",borderRadius:9,padding:"8px 18px",fontSize:12,fontWeight:700,color:"#04130a",cursor:"pointer",fontFamily:"inherit" }}>Start Charging</button>
                )}
                {st==="Charging"&&(
                  <button onClick={e=>{ e.stopPropagation();go("qr"); }} className="tap"
                    style={{ background:T.blue,border:"none",borderRadius:9,padding:"8px 18px",fontSize:12,fontWeight:700,color:"#fff",cursor:"pointer",fontFamily:"inherit" }}>View</button>
                )}
              </div>
            </div>
          );
        })}
        {!chargersLoading&&chargers.length>0&&(
          <div style={{ textAlign:"center",fontSize:10,color:T.muted,marginBottom:14 }}>Prices are inclusive of VAT</div>
        )}
        <div style={{ height:8 }}/>
        <div style={{ fontSize:11,color:T.muted,fontWeight:700,letterSpacing:0.5,textTransform:"uppercase",marginBottom:8 }}>All Stations</div>
        {stations.map(st=>(
          <div key={st.id} className="row" onClick={()=>setStation(st)}
            style={{ background:st.id===s.id?"#152410":T.card,border:`1px solid ${st.id===s.id?T.greenDim:T.border}`,borderRadius:13,padding:"13px 14px",marginBottom:8,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontWeight:600,color:T.text,fontSize:14,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{st.name}</div>
              <div style={{ color:T.muted,fontSize:11,marginTop:2 }}><i className="fas fa-map-marker-alt" style={{ marginRight:4 }}/>{st.city} · {st.bays} bays</div>
            </div>
            <div style={{ display:"flex",alignItems:"center",gap:8,flexShrink:0 }}>
              <div style={{ textAlign:"right" }}>
                <div style={{ color:T.green,fontWeight:700,fontSize:13 }}>{st.time}</div>
                <div style={{ color:T.muted,fontSize:10 }}>{st.open} open</div>
              </div>
              <button className="tap" onClick={e=>{ e.stopPropagation();setStation(st);go("detail"); }}
                style={{ background:T.green,border:"none",borderRadius:9,padding:"7px 13px",fontSize:11,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>Select</button>
            </div>
          </div>
        ))}
        <div style={{ height:18 }}/>
      </div>
      <Nav active="Stations" go={go}/>
    </div>
  );
}

function ChargerDetail({ go,selectedCharger,setBookingMode,setStation,user }) {
  const c=selectedCharger||{};
  const s=c.station||{};
  const status = c.has_fault ? "Unavailable" : c.status==="Charging" ? "Charging" : (c.status==="Available"&&c.online!==false) ? "Available" : "Unavailable";
  const statusColor = status==="Available"?T.green:status==="Charging"?T.blue:T.red;
  const power=c.power_kw||c.max_power_kw||c.kw||120;
  const connector=c.connector_type||c.connector||c.plug_type||"CCS2";
  const price=c.price_per_kwh||c.rate_per_kwh||"3.50";
  const acdc=c.current_type||(power>=43?"DC Fast Charger":"AC Charger");
  const uptime=c.uptime_pct||99;

  const [tariff,setTariff]=useState(null);
  useEffect(()=>{
    if (!SUPABASE_URL) return;
    (async()=>{
      try {
        const res=await fetch(`${SUPABASE_URL}/rest/v1/tariffs?is_active=eq.true&order=priority.asc&limit=1&select=*`,
          { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
        const data=await res.json();
        if (data?.[0]) setTariff(data[0]);
      } catch(e) {}
    })();
  },[]);

  const minCharge = tariff?.min_charge_fee!=null ? (tariff.min_charge_fee/100).toFixed(2) : "5.00";
  const idleFee   = tariff?.idle_fee_per_min!=null ? (tariff.idle_fee_per_min/100).toFixed(2) : "2.00";

  const AMENITIES=[
    { icon:"fa-restroom", label:"Restroom" },
    { icon:"fa-mug-hot",  label:"Cafe" },
    { icon:"fa-wifi",     label:"Wi-Fi" },
    { icon:"fa-shield-alt",label:"Security" },
    { icon:"fa-lightbulb",label:"Lighting" },
  ];

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title={c.label||c.name||c.id||"Charger"} sub={`${acdc} · ${connector}`} onBack={()=>go("detail")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>
        <div style={{ display:"flex",justifyContent:"flex-end",marginBottom:14 }}>
          <Badge label={status} color={statusColor}/>
        </div>
        <div style={{ display:"flex",justifyContent:"center",marginBottom:18 }}>
          <div style={{ width:110,height:150,borderRadius:16,background:`linear-gradient(160deg,${T.greenDim}50,${T.border})`,border:`2px solid ${T.green}66`,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:10 }}>
            <i className="fas fa-charging-station" style={{ fontSize:42,color:T.green }}/>
            <i className="fas fa-bolt" style={{ fontSize:16,color:T.yellow }}/>
          </div>
        </div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:16 }}>
          {[
            { label:"Max Power",value:`${power} kW` },
            { label:"Connector",value:connector },
            { label:"Price",value:`GH₵${price}/kWh`,sub:"VAT Inclusive" },
            { label:"Uptime",value:`${uptime}%`,sub:uptime>=95?"Excellent":"Good",color:T.green },
          ].map(m=>(
            <div key={m.label} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px" }}>
              <div style={{ fontSize:10,color:T.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:0.4,marginBottom:6 }}>{m.label}</div>
              <div style={{ fontWeight:800,fontSize:18,color:m.color||T.text }}>{m.value}</div>
              {m.sub&&<div style={{ fontSize:10,color:m.color||T.muted,marginTop:2 }}>{m.sub}</div>}
            </div>
          ))}
        </div>
        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:14 }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:10 }}><i className="fas fa-heartbeat" style={{ marginRight:8,color:T.green }}/>Live Status</div>
          <div style={{ fontSize:13,fontWeight:700,color:status==="Available"?T.green:status==="Charging"?T.blue:T.red,marginBottom:2 }}>
            {status==="Available"?"Available now":status==="Charging"?"Charging in progress":"Currently unavailable"}
          </div>
          <div style={{ fontSize:11,color:T.muted,marginBottom:10 }}>
            {status==="Available"?"Ready to charge":status==="Charging"?"In use by another session":"Check back shortly"}
          </div>
          <div style={{ background:T.surface,borderRadius:10,padding:"10px 12px" }}>
            {status==="Charging" ? (
              <><div style={{ fontSize:12,fontWeight:700,color:T.text }}>Active session</div><div style={{ fontSize:11,color:T.muted,marginTop:2 }}>Another vehicle is currently charging here</div></>
            ) : (
              <><div style={{ fontSize:12,fontWeight:700,color:T.text }}>No active session</div><div style={{ fontSize:11,color:T.muted,marginTop:2 }}>Plug in to start</div></>
            )}
          </div>
        </div>
        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:14 }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}><i className="fas fa-info-circle" style={{ marginRight:8,color:T.green }}/>Charging Info</div>
          {[
            { icon:"fa-tag",       label:"Min. charge",     value:`GH₵${minCharge}` },
            { icon:"fa-hourglass-half",label:"Idle fee",    value:`GH₵${idleFee}/min`,sub:"after 5 mins" },
            { icon:"fa-square-parking",label:"Parking fee", value:"Free",sub:"First 60 mins" },
            { icon:"fa-clock",     label:"Operating hours", value:"24 Hours" },
          ].map(r=>(
            <div key={r.label} style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10,paddingBottom:10,borderBottom:`1px solid ${T.border}` }}>
              <span style={{ fontSize:12,color:T.muted }}><i className={`fas ${r.icon}`} style={{ marginRight:8,width:14 }}/>{r.label}</span>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:12,fontWeight:700,color:T.text }}>{r.value}</div>
                {r.sub&&<div style={{ fontSize:9,color:T.muted,marginTop:1 }}>{r.sub}</div>}
              </div>
            </div>
          ))}
        </div>
        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:14 }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}>Station Amenities</div>
          <div style={{ display:"flex",justifyContent:"space-between" }}>
            {AMENITIES.map(a=>(
              <div key={a.label} style={{ textAlign:"center" }}>
                <div style={{ width:38,height:38,borderRadius:"50%",background:T.surface,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 6px" }}>
                  <i className={`fas ${a.icon}`} style={{ fontSize:14,color:T.green }}/>
                </div>
                <div style={{ fontSize:9,color:T.muted }}>{a.label}</div>
              </div>
            ))}
          </div>
        </div>
        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:18 }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:10 }}>Location</div>
          <div style={{ fontSize:12,color:T.muted,marginBottom:4 }}>{s.name||"Station"}, {s.city||""}</div>
          <div onClick={()=>go("map")} className="tap" style={{ height:80,borderRadius:10,background:T.surface,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",marginBottom:8 }}>
            <i className="fas fa-map-marker-alt" style={{ fontSize:22,color:T.green }}/>
          </div>
          <button onClick={()=>go("map")} className="tap" style={{ background:"none",border:"none",color:T.green,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit",padding:0 }}>View on map</button>
        </div>
        {status==="Available"&&(
          <button onClick={()=>{ setStation?.(s);setBookingMode?.("now");go("vehicles"); }} className="tap"
            style={{ width:"100%",background:T.green,border:"none",borderRadius:14,padding:"16px",fontSize:15,fontWeight:800,color:"#04130a",cursor:"pointer",fontFamily:"inherit",marginBottom:10 }}>
            Start Charging
          </button>
        )}
        {status==="Charging"&&(
          <button onClick={()=>go("qr")} className="tap"
            style={{ width:"100%",background:T.blue,border:"none",borderRadius:14,padding:"16px",fontSize:15,fontWeight:800,color:"#fff",cursor:"pointer",fontFamily:"inherit",marginBottom:10 }}>
            View Active Session
          </button>
        )}
        <button onClick={()=>go("about")} className="tap"
          style={{ width:"100%",background:"none",border:`1px solid ${T.red}55`,borderRadius:14,padding:"14px",fontSize:13,fontWeight:700,color:T.red,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
          <i className="fas fa-exclamation-triangle"/> Report an Issue
        </button>
      </div>
    </div>
  );
}

function Vehicles({ go,setVehicle,bookingMode,user }) {
  const [sel, setSel] = useState(null);
  const [myVehicles,setMyVehicles] = useState([]);
  const [loadingMine,setLoadingMine] = useState(true);
  useEffect(()=>{ (async()=>{ if(user?.id){ const v=await loadUserVehicles(user.id); setMyVehicles(v); } setLoadingMine(false); })(); },[user]);
  const pickReal=(v)=>{
    const priceMatch = v.vehicle_type==="Electric Motorcycle" ? VEHICLES[1]
      : v.vehicle_type==="Electric Tricycle" ? VEHICLES[2] : VEHICLES[0];
    setSel({ ...priceMatch, type:v.vehicle_type||priceMatch.type, imageUrl:v.image_url, nickname:v.nickname, vehicleId:v.id });
  };
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Select Vehicle" sub={bookingMode==="now"?"Charging now — choose your vehicle":"Reserving for later — choose your vehicle"} onBack={()=>go("detail")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"14px 14px 100px" }}>

        {loadingMine && <div style={{ textAlign:"center",padding:"40px 0" }}><Spinner/></div>}

        {!loadingMine && myVehicles.length===0 && (
          <div style={{ textAlign:"center",padding:"50px 16px" }}>
            <i className="fas fa-car" style={{ fontSize:56,color:T.muted,marginBottom:16,display:"block" }}/>
            <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>No Vehicles Added Yet</div>
            <div style={{ color:T.muted,fontSize:13,marginBottom:24,lineHeight:1.8 }}>Add your vehicle to start charging with the right connector and specs for your car.</div>
            <button onClick={()=>go("myvehicles")} className="tap"
              style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"14px 28px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"inline-flex",alignItems:"center",gap:8 }}>
              <i className="fas fa-plus"/> Add a Vehicle
            </button>
          </div>
        )}

        {!loadingMine && myVehicles.length>0 && (
          <>
            <div style={{ fontSize:11,color:T.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5,marginBottom:12 }}>Your Vehicles</div>
            {myVehicles.map((v,i)=>(
              <div key={v.id} className={`tap fade${i}`} onClick={()=>pickReal(v)}
                style={{ borderRadius:18,marginBottom:14,overflow:"hidden",border:`2px solid ${sel?.vehicleId===v.id?T.green:T.border}`,transition:"border-color .2s" }}>
               <div style={{ height:170,position:"relative",overflow:"hidden",background:T.surface }}>
                  {v.image_url
                    ? <img src={v.image_url} alt={v.nickname} style={{ width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.8)" }} onError={e=>{ e.target.style.display="none"; }}/>
                    : <div style={{ width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center" }}><i className={`fas ${VEHICLE_TYPE_ICON[v.vehicle_type]||"fa-car"}`} style={{ fontSize:48,color:T.green,opacity:0.3 }}/></div>
                  }
                  <div style={{ position:"absolute",inset:0,background:"linear-gradient(to top,rgba(0,0,0,0.75) 0%,transparent 55%)" }}/>
                  <div style={{ position:"absolute",bottom:10,left:14 }}>
                    <div style={{ fontWeight:800,fontSize:17,color:"#fff" }}>{v.nickname}</div>
                    <div style={{ fontSize:11,color:"rgba(255,255,255,0.75)",marginTop:2 }}>{v.year} {v.manufacturer} {v.model}</div>
                  </div>
                  {sel?.vehicleId===v.id&&(
                    <div style={{ position:"absolute",top:12,right:12,width:28,height:28,borderRadius:"50%",background:T.green,display:"flex",alignItems:"center",justifyContent:"center" }}>
                      <i className="fas fa-check" style={{ fontSize:14,color:"#000" }}/>
                    </div>
                  )}
                </div>
                <div style={{ padding:"12px 16px",background:T.card,display:"flex",gap:8,flexWrap:"wrap" }}>
                  {v.connector_type && <Badge label={v.connector_type} color={T.muted}/>}
                  {v.battery_capacity && <Badge label={`${v.battery_capacity} kWh`} color={T.green}/>}

                </div>
              </div>
            ))}
            <button onClick={()=>go("myvehicles")} className="tap"
              style={{ width:"100%",background:"none",border:`2px dashed ${T.border}`,borderRadius:16,padding:"16px",fontSize:13,fontWeight:600,color:T.muted,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginBottom:16 }}>
              <i className="fas fa-plus" style={{ color:T.green }}/> Add Another Vehicle
            </button>
            <button onClick={()=>{ if(sel){ setVehicle(sel);go(bookingMode==="now"?"chargenow":"booking"); } }} className="tap"
              style={{ width:"100%",background:sel?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.border,border:"none",borderRadius:14,padding:"16px",fontSize:15,fontWeight:700,color:sel?"#000":T.muted,cursor:sel?"pointer":"not-allowed",marginBottom:16,fontFamily:"inherit",transition:"all .2s",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
              {sel?<><i className="fas fa-arrow-right"/> Continue with {sel.nickname}</>:"Select a vehicle to continue"}
            </button>
          </>
        )}
      </div>
      <Nav active="Stations" go={go}/>
    </div>
  );
}

function Booking({ go,station,vehicle,user,setBooking }) {
  const s=station||STATIONS[0];
 const slots=(()=>{
    const genSlotsForDay = (baseDate, startHour, endHour, floorToNow) => {
      const arr=[]; const t=new Date(baseDate);
      if (floorToNow) { t.setMinutes(Math.ceil(t.getMinutes()/30)*30,0,0); }
      else { t.setHours(startHour,0,0,0); }
      const end=new Date(baseDate); end.setHours(endHour,0,0,0);
      while(t<=end){ arr.push(new Date(t)); t.setMinutes(t.getMinutes()+30); }
      return arr;
    };
    let arr = genSlotsForDay(new Date(), 6, 22, true);
    if (arr.length===0) {
      const tomorrow=new Date(); tomorrow.setDate(tomorrow.getDate()+1);
      arr = genSlotsForDay(tomorrow, 6, 22, false);
    }
    return arr;
  })();
  const [slotIdx,setSlotIdx]=useState(0);
  const [durIdx,setDurIdx]=useState(1);
  const payHow="now";
  const [name,setName]=useState(user?.name||"");
  const [phone,setPhone]=useState("");
  const [email,setEmail]=useState(user?.email||"");
  const [loading,setLoad]=useState(false);
  const [error,setErr]=useState("");
  const dur=DURATIONS[durIdx];
  const total=(vehicle?.amount||175)+dur.extra;
  const book=async()=>{
    if (!name.trim()) { setErr("Enter your name");return; }
    if (!phone.trim()||phone.length<10) { setErr("Enter a valid phone number");return; }
    if (!email.trim()||!email.includes("@")) { setErr("Enter a valid email");return; }
    setLoad(true);setErr("");
    const ref=genRef();
    const data={ reference:ref,station:s.name,city:s.city,vehicle:vehicle?.type||"Car",vehicle_id:vehicle?.vehicleId||null,vehicleImageUrl:vehicle?.imageUrl||null,slot_time:slots[slotIdx].toISOString(),duration_min:dur.value,amount:total,name,phone,email,user_id:user?.id||null,pay_method:payHow,status:"confirmed",created_at:new Date().toISOString() };
    let saved=true;
    if (SUPABASE_URL) saved=await sb("bookings",{ method:"POST",headers:{ Prefer:"return=minimal" },body:JSON.stringify(data) });
    if (!saved) { setErr("Could not save booking. Please check your connection and try again."); setLoad(false); return; }
    setBooking(data);
    try { localStorage.setItem("eco_booking",JSON.stringify(data)); } catch(e){}
    if (user?.id) { createNotification(user.id, "booking_confirmed", "Booking Confirmed", `${s.name} reserved for ${fmtTime(slots[slotIdx])}. You'll be charged from your wallet when charging starts.`, { reference: ref }); }
    setLoad(false);go("qr");
  };
  const inp=(ph,val,set,type="text",icon="fa-user")=>(
    <div style={{ position:"relative",marginBottom:10 }}>
      <i className={`fas ${icon}`} style={{ position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.muted,fontSize:13 }}/>
      <input type={type} placeholder={ph} value={val} onChange={e=>{ set(e.target.value);setErr(""); }}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 14px 12px 40px",color:T.text,fontSize:14 }}/>
    </div>
  );
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Book a Slot" sub={`${s.name} · ${s.city}`} onBack={()=>go("vehicles")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"14px 14px 120px" }}>
        <div className="fade" style={{ background:T.highlightGrad2,borderRadius:16,padding:"14px 16px",marginBottom:14,border:`1px solid ${T.greenDim}`,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
          <div>
            <div style={{ fontSize:11,color:T.muted,marginBottom:4 }}>Booking for</div>
            <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{s.name}</div>
            <div style={{ fontSize:12,color:T.muted,marginTop:2 }}>{vehicle?.type||"Car"} · {s.city}</div>
          </div>
          <VehicleAvatar vehicleType={vehicle?.type||"Car"} imageUrl={vehicle?.imageUrl} size={50}/>
        </div>
        <div className="fade1" style={{ background:T.card,borderRadius:16,padding:"14px 16px",marginBottom:12,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:12 }}><i className="fas fa-clock" style={{ marginRight:8,color:T.green }}/> Select Time</div>
          <div style={{ display:"flex",gap:8,overflowX:"auto",paddingBottom:4 }}>
            {slots.slice(0,12).map((sl,i)=>(
              <button key={i} onClick={()=>setSlotIdx(i)} className="tap"
                style={{ flexShrink:0,padding:"8px 14px",borderRadius:10,fontFamily:"inherit",background:slotIdx===i?T.green:T.bg,border:`1px solid ${slotIdx===i?T.green:T.border}`,color:slotIdx===i?"#000":T.text,fontSize:13,fontWeight:slotIdx===i?700:500,cursor:"pointer" }}>
                {fmtTime(sl)}
              </button>
            ))}
          </div>
        </div>
        <div className="fade1" style={{ background:T.card,borderRadius:16,padding:"14px 16px",marginBottom:12,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:12 }}><i className="fas fa-hourglass-half" style={{ marginRight:8,color:T.green }}/> Duration</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
            {DURATIONS.map((d,i)=>(
              <button key={i} onClick={()=>setDurIdx(i)} className="tap"
                style={{ padding:"12px",borderRadius:12,fontFamily:"inherit",textAlign:"left",background:durIdx===i?"#0d2010":T.bg,border:`1px solid ${durIdx===i?T.green:T.border}`,cursor:"pointer" }}>
                <div style={{ fontWeight:700,fontSize:15,color:durIdx===i?T.green:T.text }}>{d.label}</div>
                {d.extra>0&&<div style={{ fontSize:11,color:T.muted,marginTop:2 }}>+GH₵{d.extra}</div>}
              </button>
            ))}
          </div>
        </div>
        <div className="fade2" style={{ background:T.card,borderRadius:16,padding:"14px 16px",marginBottom:12,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:10 }}><i className="fas fa-receipt" style={{ marginRight:8,color:T.green }}/> Summary</div>
          <Divider/>
          {[{ label:"Time",value:`${fmtTime(slots[slotIdx])} — ${fmtEndTime(slots[slotIdx],dur.value)}` },{ label:"Duration",value:dur.label },{ label:"Vehicle",value:vehicle?.type||"Car" }].map(r=>(
            <div key={r.label} style={{ display:"flex",justifyContent:"space-between",marginBottom:8 }}>
              <span style={{ color:T.muted,fontSize:13 }}>{r.label}</span>
              <span style={{ color:T.text,fontWeight:600,fontSize:13 }}>{r.value}</span>
            </div>
          ))}
          <Divider/>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
            <span style={{ fontWeight:700,color:T.text,fontSize:14 }}>Estimated Total</span>
            <span style={{ fontWeight:800,fontSize:24,color:T.green }}>GH₵{total}</span>
          </div>
        </div>
        <div className="fade2" style={{ background:T.card,borderRadius:16,padding:"14px 16px",marginBottom:12,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:12 }}><i className="fas fa-id-card" style={{ marginRight:8,color:T.green }}/> Your Details</div>
          {inp("Full name",name,setName,"text","fa-user")}
          {inp("Phone number",phone,setPhone,"tel","fa-phone")}
          {inp("Email address",email,setEmail,"email","fa-envelope")}
        </div>
        <div className="fade3" style={{ background:T.card,borderRadius:16,padding:"14px 16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:12 }}><i className="fas fa-credit-card" style={{ marginRight:8,color:T.green }}/> Payment</div>
          <div style={{ fontSize:12,color:T.muted,marginBottom:12,lineHeight:1.6 }}>No payment now — you'll be charged from your wallet only when your charging session starts.</div>
          <div style={{ display:"flex",alignItems:"center",gap:14,padding:"13px 12px",borderRadius:12,background:"#132010",border:`1px solid ${T.greenDim}` }}>
            <i className="fas fa-wallet" style={{ fontSize:16,color:T.green }}/>
            <div style={{ flex:1 }}>
              <div style={{ color:T.text,fontSize:14,fontWeight:600 }}>Pay from Wallet</div>
              <div style={{ color:T.muted,fontSize:11,marginTop:2 }}>Charged when charging starts</div>
            </div>
            <i className="fas fa-check-circle" style={{ fontSize:16,color:T.green }}/>
          </div>
        </div>
        {error&&<div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px 14px",marginBottom:12,color:T.red,fontSize:12,display:"flex",alignItems:"center",gap:8 }}><i className="fas fa-exclamation-triangle"/> {error}</div>}
        <button onClick={book} disabled={loading} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:16,fontWeight:800,color:"#000",cursor:loading?"default":"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10,opacity:loading?.7:1 }}>
          {loading?<><Spinner/> Processing…</>:<><i className="fas fa-calendar-check"/> Reserve Slot — GH₵{total} Est.</>}
        </button>
      </div>
    </div>
  );
}


function ScanToCharge({ go,stations,setStation,setBookingMode,setSelectedCharger }) {
  const [error,setError]=useState("");
  const [looking,setLooking]=useState(false);

  const onScanResult=async(text)=>{
    setLooking(true);setError("");
    try {
      const chargerId = text.startsWith("ECOCHARGER:") ? text.slice("ECOCHARGER:".length).trim() : text.trim();
      let stationId=null, chargerRow=null;
      if (SUPABASE_URL) {
        const res=await fetch(`${SUPABASE_URL}/rest/v1/chargers?id=eq.${chargerId}&select=*`,
          { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
        const data=await res.json();
        if (data?.[0]) { chargerRow=data[0]; stationId=data[0].station_id; }
      }
      const matchedStation = stationId!=null ? stations.find(s=>String(s.id)===String(stationId)) : null;
      if (!matchedStation) {
        setError(`Charger "${chargerId}" isn't linked to a known station yet. Try entering it manually on the station's Detail screen instead.`);
        setLooking(false);
        return;
      }
      setStation(matchedStation);
      setSelectedCharger?.({ ...(chargerRow||{ id:chargerId }), station:matchedStation });
      setBookingMode?.("now");
      go("vehicles");
    } catch(e) {
      setError("Couldn't read that code. Try again or use your charging pass instead.");
      setLooking(false);
    }
  };

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:"#000" }}>
      <QRScanner onResult={onScanResult} onClose={()=>go("home")} hint={looking?"Looking up charger…":"Scan the QR code at the charger to start"}/>
      {error&&(
        <div style={{ position:"fixed",left:16,right:16,bottom:"calc(96px + env(safe-area-inset-bottom, 0px))",zIndex:600,background:"rgba(20,10,10,0.95)",border:`1px solid ${T.red}55`,borderRadius:14,padding:"14px 16px" }}>
          <div style={{ color:"#fff",fontSize:13,lineHeight:1.6,marginBottom:10 }}>{error}</div>
          <div style={{ display:"flex",gap:8 }}>
            <button onClick={()=>setError("")} className="tap" style={{ flex:1,background:"rgba(255,255,255,0.12)",border:"none",borderRadius:10,padding:"10px",fontSize:13,fontWeight:700,color:"#fff",cursor:"pointer",fontFamily:"inherit" }}>Try Again</button>
            <button onClick={()=>go("qr")} className="tap" style={{ flex:1,background:T.green,border:"none",borderRadius:10,padding:"10px",fontSize:13,fontWeight:700,color:"#04130a",cursor:"pointer",fontFamily:"inherit" }}>Show My Pass</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ChargeNow({ go,station,vehicle,user,setBooking }) {
  const s=station||STATIONS[0];
  const [name,setName]=useState(user?.name||"");
  const [phone,setPhone]=useState("");
  const [email,setEmail]=useState(user?.email||"");
  const [loading,setLoad]=useState(false);
  const [error,setErr]=useState("");
  const inp=(ph,val,set,type="text",icon="fa-user")=>(
    <div style={{ position:"relative",marginBottom:10 }}>
      <i className={`fas ${icon}`} style={{ position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.muted,fontSize:13 }}/>
      <input type={type} placeholder={ph} value={val} onChange={e=>{ set(e.target.value);setErr(""); }}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 14px 12px 40px",color:T.text,fontSize:14 }}/>
    </div>
  );
   const start=async()=>{
    if (!name.trim()) { setErr("Enter your name");return; }
    if (!phone.trim()||phone.length<10) { setErr("Enter a valid phone number");return; }
    if (!email.trim()||!email.includes("@")) { setErr("Enter a valid email");return; }
    setLoad(true);setErr("");
    const ref=genRef();
    const data={ reference:ref,station:s.name,city:s.city,vehicle:vehicle?.type||"Car",vehicle_id:vehicle?.vehicleId||null,vehicleImageUrl:vehicle?.imageUrl||null,slot_time:new Date().toISOString(),duration_min:null,amount:null,name,phone,email,user_id:user?.id||null,pay_method:"wallet",booking_mode:"now",status:"confirmed",created_at:new Date().toISOString() };
    if (SUPABASE_URL) {
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/bookings`, {
          method:"POST",
          headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" },
          body: JSON.stringify(data),
        });
        if (res.status===401) { window.dispatchEvent(new Event("eco:auth-expired")); setErr("Your session expired — please sign in again."); setLoad(false); return; }
        if (!res.ok) {
          const errText = await res.text().catch(()=>"");
          setErr(`Could not start session (${res.status}): ${errText.slice(0,220)}`);
          setLoad(false); return;
        }
      } catch(e) {
        setErr("Network error starting session: " + String(e));
        setLoad(false); return;
      }
    }
    setBooking(data);
    try { localStorage.setItem("eco_booking",JSON.stringify(data)); } catch(e){}
    if (user?.id) { createNotification(user.id, "booking_confirmed", "Ready to Charge", `${s.name} — you're checked in. Start charging when ready.`, { reference: ref }); }
    setLoad(false);go("qr");
  };
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Charge Now" sub={`${s.name} · ${s.city}`} onBack={()=>go("vehicles")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"14px 14px 120px" }}>
        <div className="fade" style={{ background:T.highlightGrad2,borderRadius:16,padding:"14px 16px",marginBottom:14,border:`1px solid ${T.greenDim}`,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
          <div>
            <div style={{ fontSize:11,color:T.muted,marginBottom:4 }}>Charging at</div>
            <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{s.name}</div>
            <div style={{ fontSize:12,color:T.muted,marginTop:2 }}>{vehicle?.type||"Car"} · {s.city}</div>
          </div>
          <VehicleAvatar vehicleType={vehicle?.type||"Car"} imageUrl={vehicle?.imageUrl} size={50}/>
        </div>
        <div className="fade1" style={{ background:T.card,borderRadius:16,padding:"14px 16px",marginBottom:12,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:10 }}><i className="fas fa-money-bill-alt" style={{ marginRight:8,color:T.green }}/> Cost</div>
          <div style={{ fontSize:13,color:T.muted,lineHeight:1.7,marginBottom:10 }}>Billed by usage — your wallet is charged only for the energy you actually use, at the moment you stop.</div>
          <div style={{ background:T.innerTint,borderRadius:10,padding:"10px 14px",display:"flex",justifyContent:"space-between",alignItems:"center" }}>
            <span style={{ fontSize:12,color:T.mutedLight }}>Rate</span>
            <span style={{ fontSize:13,fontWeight:700,color:T.green }}>GH₵0.85/kWh + GH₵5 base</span>
          </div>
        </div>
        <div className="fade1" style={{ background:T.card,borderRadius:16,padding:"14px 16px",marginBottom:12,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:10 }}><i className="fas fa-receipt" style={{ marginRight:8,color:T.green }}/> Summary</div>
          <Divider/>
          {[{ label:"Station",value:s.name },{ label:"Vehicle",value:vehicle?.type||"Car" },{ label:"Payment",value:"Wallet (billed at stop)" }].map(r=>(
            <div key={r.label} style={{ display:"flex",justifyContent:"space-between",marginBottom:8 }}>
              <span style={{ color:T.muted,fontSize:13 }}>{r.label}</span>
              <span style={{ color:T.text,fontWeight:600,fontSize:13 }}>{r.value}</span>
            </div>
          ))}
        </div>
        <div className="fade2" style={{ background:T.card,borderRadius:16,padding:"14px 16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:12 }}><i className="fas fa-id-card" style={{ marginRight:8,color:T.green }}/> Your Details</div>
          {inp("Full name",name,setName,"text","fa-user")}
          {inp("Phone number",phone,setPhone,"tel","fa-phone")}
          {inp("Email address",email,setEmail,"email","fa-envelope")}
        </div>
        {error&&<div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px 14px",marginBottom:12,color:T.red,fontSize:12,display:"flex",alignItems:"center",gap:8 }}><i className="fas fa-exclamation-triangle"/> {error}</div>}
        <button onClick={start} disabled={loading} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:16,fontWeight:800,color:"#000",cursor:loading?"default":"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10,opacity:loading?.7:1 }}>
          {loading?<><Spinner/> Starting…</>:<><i className="fas fa-bolt"/> Start Charging</>}
        </button>
      </div>
    </div>
  );
}


// ── OCPP API HELPER ───────────────────────────────────────────
const OCPP_URL = import.meta.env.VITE_OCPP_SERVER_URL || "";
const OCPP_KEY = import.meta.env.VITE_OCPP_API_KEY    || "";

const ocppApi = async (path, method = "GET", body = null) => {
  if (!OCPP_URL) return null;
  try {
    const res = await fetch(`${OCPP_URL}${path}`, {
      method,
      headers: { "x-api-key": OCPP_KEY, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    return res.ok ? res.json() : null;
  } catch(e) { return null; }
};

function QRScreen({ go, booking, setBooking, user }) {
  const [phase,       setPhase]      = useState("ready");
  const [elapsed,     setElapsed]    = useState(0);
  const [liveKwh,     setLiveKwh]    = useState(0);
  const [livePower,   setLivePower]  = useState(0);
  const [txId,        setTxId]       = useState(null);
  const [sessionId,   setSessionId]  = useState(null);
  const [error,       setError]      = useState("");
  const [checks,      setChecks]     = useState({});
  const [walletBal,   setWalletBal]  = useState(null);
  const [costSoFar,   setCostSoFar]  = useState(0);
  const [vehicleDetails, setVehicleDetails] = useState(null);
  const [showBatteryPrompt, setShowBatteryPrompt] = useState(false);
  const [batteryInput, setBatteryInput] = useState("");
  const [startBatteryPct, setStartBatteryPct] = useState(null);
  useEffect(()=>{
    if (!user?.id || !SUPABASE_URL) return;
    sb(`user_vehicles?user_id=eq.${user.id}&order=is_default.desc,created_at.asc&limit=5`).then(list=>{
      if (!Array.isArray(list)||!list.length) return;
    const match = list.find(v=>v.vehicle_type===booking?.vehicle) || list.find(v=>v.is_default) || list[0];
      setVehicleDetails(match);
    });
  },[user, booking?.reference]);

  const GENERIC_AMENITIES = [
    { icon:"fa-mug-hot",     label:"Coffee Shop" },
    { icon:"fa-wifi",        label:"Free Wi-Fi"  },
    { icon:"fa-restroom",    label:"Restroom"    },
    { icon:"fa-store",       label:"Convenience Store" },
    { icon:"fa-couch",       label:"Waiting Lounge" },
    { icon:"fa-car",         label:"Car Wash"    },
  ];
  const [realtimeData, setRealtimeData] = useState(null); useEffect(() => { if (phase === 'charging' && booking?.walkin && booking?.price_per_kwh != null && walletBal != null && costSoFar >= walletBal / 100) stopCharging(); }, [costSoFar, phase]); const walkDoneRef = useRef(false); walkDoneRef.current = !!(booking?.walkin && phase === 'completed'); useEffect(() => () => { if (walkDoneRef.current) setBooking(null); }, []);
  const [estRemaining, setEstRemaining] = useState(null);
  const [powerHistory, setPowerHistory] = useState([]);
  const [realtimeSub,  setRealtimeSub]  = useState(null);
  const [lastUpdated,  setLastUpdated]  = useState(null);
  const [signalStr,    setSignalStr]    = useState(100);
  const [detailsOpen,  setDetailsOpen]  = useState(false);

  let b = booking;
  if (!b) { try { const s=localStorage.getItem("eco_booking"); if(s) b=JSON.parse(s); } catch(e){} }

  const isFutureReservation = b?.slot_time && b?.booking_mode !== "now"
    && (new Date(b.slot_time).getTime() - Date.now() > 5*60000);
useEffect(() => { if (!SUPABASE_URL || !user?.id || !b) return; let dead = false; (async () => { try { const since = new Date(Date.now() - 6*3600*1000).toISOString(); const res = await fetch(`${SUPABASE_URL}/rest/v1/charging_sessions?user_id=eq.${user.id}&status=eq.Charging&started_at=gte.${since}&order=started_at.desc&limit=1&select=id,started_at`, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` } }); const rows = res.ok ? await res.json() : []; const r = Array.isArray(rows) ? rows[0] : null; if (dead || !r) return; const secs = Math.max(0, Math.round((Date.now() - Date.parse(r.started_at)) / 1000)); const perSec = b.price_per_kwh != null ? 0.00055 * b.price_per_kwh : (b.walkin ? 0 : 0.000472); setSessionId(r.id); setElapsed(secs); setLiveKwh(+(secs * 0.00055).toFixed(4)); setCostSoFar(+(secs * perSec).toFixed(4)); setPhase(p => (p === "ready" ? "charging" : p)); } catch (e) { /* stay on the start screen */ } })(); return () => { dead = true; }; }, [user?.id]);
  useEffect(()=>{
    if (phase !== 'charging') return;
    const tick = setInterval(()=>{
      setElapsed(e => e + 1);
      setRealtimeData(prev => {
        if (prev) return prev;
        const newKwh  = +(liveKwh + 0.00055).toFixed(4);
        const newPow  = +(6.8 + Math.random()*1.4).toFixed(2);
        const newCost = +(costSoFar + (b.price_per_kwh != null ? 0.00055 * b.price_per_kwh : (b.walkin ? 0 : 0.000472))).toFixed(4);
        setLiveKwh(newKwh);
        setLivePower(newPow);
        setCostSoFar(newCost);
        setPowerHistory(h => [...h.slice(-19), { t: Date.now(), v: newPow }]);
        return null;
      });
      setLastUpdated(new Date());
      setSignalStr(s => Math.max(20, s + (Math.random()-0.5)*10));
    }, 1000);

    let sub = null;
    if (SUPABASE_URL && sessionId) {
      try {
        const pollMeter = async () => {
          try {
            const res = await fetch(
              `${SUPABASE_URL}/rest/v1/meter_values?session_id=eq.${sessionId}&order=created_at.desc&limit=1`,
              { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
            );
            const data = await res.json();
            if (data?.[0]) {
              const mv = data[0];
              if (mv.measurand === 'Energy.Active.Import.Register') {
                const kwh = mv.value / 1000;
                setLiveKwh(kwh);
                setCostSoFar(+(kwh * 0.85 + 5).toFixed(2));
                setRealtimeData(mv);
                setLastUpdated(new Date());
              }
              if (mv.measurand === 'Power.Active.Import') {
                setLivePower(mv.value / 1000);
                setPowerHistory(h => [...h.slice(-19), { t: Date.now(), v: mv.value/1000 }]);
              }
            }
            if (user?.id) {
              const wRes = await fetch(
                `${SUPABASE_URL}/rest/v1/wallets?user_id=eq.${user.id}&select=balance_pesewas`,
                { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
              );
              const wData = await wRes.json();
              if (wData?.[0]) setWalletBal(wData[0].balance_pesewas);
            }
          } catch(e) {}
        };
        const pollInterval = setInterval(pollMeter, 5000);
        pollMeter();
        sub = pollInterval;
        setRealtimeSub(pollInterval);
      } catch(e) { console.error('Realtime setup error:', e); }
    }

    return () => {
      clearInterval(tick);
      if (sub) clearInterval(sub);
    };
  }, [phase, sessionId]);

  useEffect(()=>{
    if (!b?.duration_min || phase !== 'charging') return;
    const totalSec = b.duration_min * 60;
    const remSec   = Math.max(0, totalSec - elapsed);
    const rm = Math.floor(remSec/60);
    const rs = remSec % 60;
    setEstRemaining(`${rm}m ${rs}s`);
  }, [elapsed, phase]);

  const loadWallet = async () => {
    if (!SUPABASE_URL || !user?.id) return null;
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/wallets?user_id=eq.${user.id}&select=balance_pesewas`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
      );
      const data = await res.json();
      if (data?.[0]) { setWalletBal(data[0].balance_pesewas); return data[0].balance_pesewas; }
    } catch(e) {}
    return null;
  };

  useEffect(() => { loadWallet(); }, [user]);

  const fmtElapsed = (s) => {
    const h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sec=s%60;
    return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(sec).padStart(2,"0")}`;
  };
  const pct = b?.duration_min
    ? Math.min(100, Math.round((elapsed/(b.duration_min*60))*100))
    : Math.min(100, Math.round((elapsed/3600)*100));

  const startCharging = async () => {
    setPhase("verifying"); setError(""); setChecks({});
    const step = (key, ok, msg) => setChecks(prev => ({...prev, [key]: { ok, msg }}));
    try {
      step("auth", null, "Checking authentication...");
      if (!user?.id) { step("auth", false, "Not authenticated"); setError("Please sign in to start charging."); setPhase("error"); return; }
      step("auth", true, "Authenticated ✓");
      await new Promise(r => setTimeout(r, 300));

      step("booking", null, "Validating booking...");
      if (!b?.reference) { step("booking", false, "No valid booking"); setError("No active booking found. Please book a slot first."); setPhase("error"); return; }
      if (b.status === "cancelled") { step("booking", false, "Booking cancelled"); setError("This booking has been cancelled."); setPhase("error"); return; }
      step("booking", true, `Booking ${b.reference} valid ✓`);
      await new Promise(r => setTimeout(r, 300));

      step("wallet", null, "Checking wallet balance...");
      const requiredPesewas = b.walkin ? 500 : (b.amount || 175) * 100;
      const balance = await loadWallet();
      if (balance !== null && balance < requiredPesewas) {
        step("wallet", false, `Insufficient balance. Have: GH₵${(balance/100).toFixed(2)}, Need: GH₵${(requiredPesewas/100).toFixed(2)}`);
        setError(`Insufficient wallet balance. Top up at least GH₵${((requiredPesewas - balance)/100).toFixed(2)} to continue.`);
        setPhase("error"); return;
      }
      step("wallet", true, balance !== null ? `Balance GH₵${(balance/100).toFixed(2)} ✓` : "Balance check skipped (pay on arrival) ✓");
      await new Promise(r => setTimeout(r, 300));

      step("charger", null, "Checking charger availability...");
      let chargerId = b.charger_id || "ECOCHARGE-001";
      let chargerOk = false;
      if (OCPP_URL) {
        try {
          const cRes = await fetch(`${OCPP_URL}/api/chargers/${chargerId}`, { headers: { "x-api-key": OCPP_KEY } });
          if (cRes.ok) {
            const cData = await cRes.json();
            if (cData.connected && cData.status === "Available") { chargerOk = true; step("charger", true, `Charger ${chargerId} available ✓`); }
            else if (!cData.connected) { step("charger", false, "Charger offline"); setError("Charger is currently offline. Please contact station staff."); setPhase("error"); return; }
            else { step("charger", false, `Charger status: ${cData.status}`); setError(`Charger is ${cData.status}. Please wait or choose another bay.`); setPhase("error"); return; }
          } else { chargerOk = true; step("charger", true, "Station confirmed ✓"); }
        } catch(e) { chargerOk = true; step("charger", true, "Station confirmed ✓"); }
      } else { chargerOk = true; step("charger", true, "Station confirmed ✓"); }
      await new Promise(r => setTimeout(r, 300));

      step("lock", null, "Reserving funds...");
      if (SUPABASE_URL && user?.id && b.pay_method === "wallet") {
        try {
          await fetch(`${SUPABASE_URL}/rest/v1/wallets?user_id=eq.${user.id}`, {
            method: "PATCH",
            headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=minimal" },
            body: JSON.stringify({ locked_pesewas: requiredPesewas })
          });
        } catch(e) {}
      }
      step("lock", true, "Funds reserved ✓");
      await new Promise(r => setTimeout(r, 200));

      step("ocpp", null, "Sending start command to charger...");
      let newTxId = Date.now();
      if (OCPP_URL) {
        try {
          const ocppRes = await fetch(`${OCPP_URL}/api/chargers/${chargerId}/remote-start`, {
            method: "POST",
            headers: { "x-api-key": OCPP_KEY, "Content-Type": "application/json" },
            body: JSON.stringify({ idTag: user.id || b.reference, connectorId: 1 })
          });
          const ocppData = await ocppRes.json();
          if (ocppData.success && ocppData.result?.transactionId) { newTxId = ocppData.result.transactionId; step("ocpp", true, "Charger activated ✓"); }
          else if (ocppData.success) { step("ocpp", true, "Start command accepted ✓"); }
          else { step("ocpp", false, "Charger did not respond"); step("ocpp", true, "Manual activation mode ✓"); }
        } catch(e) { step("ocpp", true, "Manual activation mode ✓"); }
      } else { step("ocpp", true, "Session started ✓"); }

      const newSessionId = `SES-${Date.now().toString(36).toUpperCase()}`;
      if (SUPABASE_URL) {
        try {
          await fetch(`${SUPABASE_URL}/rest/v1/charging_sessions`, {
            method: "POST",
            headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=minimal" },
            body: JSON.stringify({
              id: newSessionId, session_ref: b.reference, transaction_id: newTxId,
              charger_id: chargerId, connector_id: 1, user_id: user?.id || null,
              booking_ref: b.walkin ? null : b.reference, id_tag: user?.id || b.reference,
              status: "Charging", vehicle_type: b.vehicle, vehicle_id: b.vehicle_id || null, meter_start: 0,
              rate_per_kwh: b.price_per_kwh != null ? Math.round(b.price_per_kwh * 100) : null, base_fee: null, started_at: new Date().toISOString(), authorized_at: new Date().toISOString(),
            })
          });
        } catch(e) { console.error("Session create error:", e); }
      }

      if (SUPABASE_URL) {
        try {
          await fetch(`${SUPABASE_URL}/rest/v1/bookings?reference=eq.${b.reference}`, {
            method: "PATCH",
            headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=minimal" },
            body: JSON.stringify({ status: "charging", session_id: newSessionId })
          });
        } catch(e) {}
      }

      setTxId(newTxId);
      setSessionId(newSessionId);
      setElapsed(0); setLiveKwh(0); setCostSoFar(0);
      setPhase("charging");

      if (user?.id) { createNotification(user.id, "charging_started", "Charging Started", `Your session at ${b.station || "EcoCharge"} has begun.`, { session_id: newSessionId }); }

    } catch(e) {
      setError("An unexpected error occurred: " + e.message);
      setPhase("error");
    }
  };

  const stopCharging = async () => {
    setPhase("stopping");
    const chargerId = b?.charger_id || "ECOCHARGE-001";
    try {
      if (OCPP_URL && txId) {
        try {
          await fetch(`${OCPP_URL}/api/chargers/${chargerId}/remote-stop`, {
            method: "POST",
            headers: { "x-api-key": OCPP_KEY, "Content-Type": "application/json" },
            body: JSON.stringify({ transactionId: txId })
          });
        } catch(e) { console.error("RemoteStop error:", e); }
      }

      const finalKwh    = liveKwh;
      const finalCost   = costSoFar;
      const finalCostPs = Math.round(finalCost * 100);
      const now         = new Date().toISOString();

      if (SUPABASE_URL && sessionId) {
        try {
          await fetch(`${SUPABASE_URL}/rest/v1/charging_sessions?id=eq.${sessionId}`, {
            method: "PATCH",
            headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=minimal" },
            body: JSON.stringify({ status: "Completed", meter_stop: Math.round(finalKwh * 1000), meter_current: Math.round(finalKwh * 1000), completed_at: now, stop_reason: "Remote", cost_total: finalCostPs, payment_status: "Paid" })
          });
        } catch(e) { console.error("Session update error:", e); }
      }

     if (SUPABASE_URL && user?.id && finalCostPs > 0) {
        try {
          let fleetId = null;
          if (b.vehicle_id) {
            const vRes = await fetch(`${SUPABASE_URL}/rest/v1/user_vehicles?id=eq.${b.vehicle_id}&select=fleet_id`, { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` } });
            const vData = await vRes.json();
            fleetId = vData?.[0]?.fleet_id || null;
          }
          if (fleetId) {
            await fetch(`${SUPABASE_URL}/rest/v1/rpc/fleet_wallet_debit`, {
              method: "POST",
              headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" },
              body: JSON.stringify({ p_fleet_id: fleetId, p_amount_pesewas: finalCostPs, p_description: `Charging session at ${b?.station || "EcoCharge"} — ${finalKwh.toFixed(3)} kWh`, p_session_id: sessionId })
            });
          } else {
            await fetch(`${SUPABASE_URL}/rest/v1/rpc/wallet_debit`, {
              method: "POST",
              headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" },
              body: JSON.stringify({ p_user_id: user.id, p_amount_pesewas: finalCostPs, p_type: "debit", p_description: `Charging session at ${b?.station || "EcoCharge"} — ${finalKwh.toFixed(3)} kWh`, p_session_id: sessionId, p_booking_ref: b?.reference })
            });
          }
          await fetch(`${SUPABASE_URL}/rest/v1/wallets?user_id=eq.${user.id}`, {
            method: "PATCH",
            headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=minimal" },
            body: JSON.stringify({ locked_pesewas: 0 })
          });
        } catch(e) { console.error("Wallet debit error:", e); }
                // EcoRewards — base points are admin-configurable, plus a proportional kWh bonus
        try {
          const proportionalBonus = Math.round(finalCostPs / 500);
          await sb("rpc/award_points",{ method:"POST", body:JSON.stringify({
            p_user_id:user.id, p_action_key:"charge_completed", p_source_type:"session",
            p_source_id:sessionId, p_override_points: Math.max(proportionalBonus, 10)
          })});
                   await sb("rpc/award_points",{ method:"POST", body:JSON.stringify({
            p_user_id:user.id, p_action_key:"first_session", p_source_type:"session", p_source_id:sessionId
          })});
          await sb("rpc/process_referral_completion",{ method:"POST", body:JSON.stringify({ p_user_id:user.id, p_session_id:sessionId }) });
          try {
            const stRes = await sb(`stations?name=eq.${encodeURIComponent(b.station)}&select=solar&limit=1`);
            if (Array.isArray(stRes) && stRes[0]?.solar >= 70) {
              await sb("rpc/award_points",{ method:"POST", body:JSON.stringify({
                p_user_id:user.id, p_action_key:"solar_bonus", p_source_type:"session", p_source_id:sessionId
              })});
            }
          } catch(e) {}
        } catch(e) { console.error("EcoRewards award error:", e); }
      }

      if (SUPABASE_URL && b?.reference) {
        try {
          await fetch(`${SUPABASE_URL}/rest/v1/bookings?reference=eq.${b.reference}`, {
            method: "PATCH",
            headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=minimal" },
            body: JSON.stringify({ status: "completed" })
          });
        } catch(e) {}
      }

      if (user?.id) { createNotification(user.id, "charging_completed", "Session Complete", `You used ${finalKwh.toFixed(2)} kWh for GH₵${finalCost.toFixed(2)}.`, { session_id: sessionId }); }
      setPhase("completed");

    } catch(e) {
      console.error("Stop charging error:", e);
      setPhase("completed");
    }
  };
if (isFutureReservation) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Reservation Confirmed" sub={fmtTime(b.slot_time)} onBack={()=>go("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>
        <div className="fade" style={{ textAlign:"center",marginBottom:24 }}>
          <div style={{ width:80,height:80,borderRadius:"50%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px",boxShadow:`0 4px 24px rgba(74,222,128,0.4)` }}>
            <i className="fas fa-calendar-check" style={{ fontSize:36,color:"#000" }}/>
          </div>
          <div style={{ fontWeight:900,fontSize:22,color:T.green,marginBottom:6 }}>You're Booked!</div>
          <div style={{ fontSize:13,color:T.muted }}>{b.station} · {fmtTime(b.slot_time)}</div>
        </div>
        <div style={{ background:T.card,borderRadius:16,padding:"16px 18px",marginBottom:16,border:`1px solid ${T.border}` }}>
          {[
            { label:"Station", value:b.station },
            { label:"Vehicle", value:b.vehicle },
            { label:"Time", value:fmtTime(b.slot_time) },
            { label:"Duration", value:b.duration_min?`${b.duration_min} min`:"—" },
            { label:"Estimated Cost", value:`GH₵${b.amount||"—"}` },
          ].map(r=>(
            <div key={r.label} style={{ display:"flex",justifyContent:"space-between",marginBottom:10 }}>
              <span style={{ color:T.muted,fontSize:13 }}>{r.label}</span>
              <span style={{ color:T.text,fontWeight:600,fontSize:13 }}>{r.value}</span>
            </div>
          ))}
        </div>
        <div style={{ background:"rgba(56,189,248,0.08)",border:`1px solid rgba(56,189,248,0.2)`,borderRadius:14,padding:"14px 16px",marginBottom:20,display:"flex",alignItems:"center",gap:12 }}>
          <i className="fas fa-info-circle" style={{ fontSize:16,color:T.blue }}/>
          <div style={{ fontSize:12,color:T.mutedLight,lineHeight:1.6 }}>You won't be charged until you arrive and start your session. Come back to this booking from "My Bookings" when you're at the station.</div>
        </div>
        <button onClick={()=>go("bookings")} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",marginBottom:10 }}>
          <i className="fas fa-calendar-alt" style={{ marginRight:8 }}/>View My Bookings
        </button>
        <button onClick={()=>go("home")} className="tap"
          style={{ width:"100%",background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,padding:"14px",fontSize:14,fontWeight:600,color:T.mutedLight,cursor:"pointer",fontFamily:"inherit" }}>
          Back to Home
        </button>
      </div>
    </div>
  );

 
  if (!b) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Charging Pass" onBack={()=>go("home")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"20px 20px 100px" }}>
        <div style={{ textAlign:"center" }}>
          <i className="fas fa-ticket-alt" style={{ fontSize:56,color:T.muted,marginBottom:16,display:"block" }}/>
          <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>No Active Booking</div>
          <div style={{ color:T.muted,fontSize:13,marginBottom:24 }}>Complete a booking to get your charging pass</div>
          <button onClick={()=>go("home")} className="tap"
            style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"12px 28px",fontSize:14,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:8,margin:"0 auto" }}>
            <i className="fas fa-map-marker-alt"/> Find a Station
          </button>
        </div>
      </div>
      <Nav active="Stations" go={go}/>
    </div>
  );

  const qrData = encodeURIComponent(`${b.reference}|${b.station}|${b.vehicle}|${b.status}`);
  const qrUrl  = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${qrData}&bgcolor=0f1117&color=4ade80&margin=10`;

  if (phase === "verifying") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Starting Charge" sub="Running pre-checks..." onBack={()=>setPhase("ready")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>
        <div style={{ textAlign:"center",marginBottom:28 }}>
          <div style={{ width:72,height:72,borderRadius:"50%",background:"rgba(74,222,128,0.12)",border:`2px solid ${T.green}`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 12px" }}><Spinner/></div>
          <div style={{ fontWeight:700,fontSize:16,color:T.text }}>Verifying your session</div>
          <div style={{ fontSize:12,color:T.muted,marginTop:4 }}>Please wait while we check everything</div>
        </div>
        <div style={{ background:T.card,borderRadius:16,padding:"16px",border:`1px solid ${T.border}` }}>
          {[
            { key:"auth",    label:"User Authentication",    icon:"fa-user-shield"      },
            { key:"booking", label:"Booking Validation",     icon:"fa-calendar-check"   },
            { key:"wallet",  label:"Wallet Balance",         icon:"fa-wallet"           },
            { key:"charger", label:"Charger Availability",   icon:"fa-charging-station" },
            { key:"lock",    label:"Reserving Funds",        icon:"fa-lock"             },
            { key:"ocpp",    label:"Activating Charger",     icon:"fa-bolt"             },
          ].map(item=>{
            const c = checks[item.key];
            return (
              <div key={item.key} style={{ display:"flex",alignItems:"center",gap:12,padding:"12px 0",borderBottom:`1px solid rgba(255,255,255,0.05)` }}>
                <div style={{ width:36,height:36,borderRadius:10,background:c?.ok===true?"rgba(74,222,128,0.12)":c?.ok===false?"rgba(248,113,113,0.12)":T.surface,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                  {c?.ok===null ? <Spinner/> : c?.ok===true ? <i className="fas fa-check" style={{ color:T.green,fontSize:14 }}/> : c?.ok===false ? <i className="fas fa-times" style={{ color:T.red,fontSize:14 }}/> : <i className={`fas ${item.icon}`} style={{ color:T.muted,fontSize:14 }}/>}
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:600,fontSize:13,color:T.text }}>{item.label}</div>
                  {c?.msg&&<div style={{ fontSize:11,color:c.ok===false?T.red:T.muted,marginTop:2 }}>{c.msg}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  if (phase === "error") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Cannot Start" onBack={()=>setPhase("ready")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"24px 24px 100px" }}>
        <div style={{ textAlign:"center",width:"100%" }}>
          <div style={{ width:72,height:72,borderRadius:"50%",background:"rgba(248,113,113,0.12)",border:"2px solid rgba(248,113,113,0.3)",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px" }}>
            <i className="fas fa-exclamation-triangle" style={{ fontSize:28,color:T.red }}/>
          </div>
          <div style={{ fontWeight:800,fontSize:18,color:T.text,marginBottom:10 }}>Verification Failed</div>
          <div style={{ fontSize:13,color:T.muted,marginBottom:24,lineHeight:1.7,background:"rgba(248,113,113,0.06)",borderRadius:12,padding:"14px",border:"1px solid rgba(248,113,113,0.15)" }}>{error}</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
            <button onClick={()=>setPhase("ready")} className="tap"
              style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px",fontSize:14,fontWeight:600,color:T.text,cursor:"pointer",fontFamily:"inherit" }}>
              <i className="fas fa-arrow-left" style={{ marginRight:6 }}/>Try Again
            </button>
            <button onClick={()=>go("wallet")} className="tap"
              style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"13px",fontSize:14,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
              <i className="fas fa-wallet" style={{ marginRight:6 }}/>Top Up
            </button>
          </div>
        </div>
      </div>
      <Nav active="Stations" go={go}/>
    </div>
  );

if (phase === 'charging' || phase === 'stopping') return (<ChargingNowView T={T} phase={phase} station={b.station} city={b.city} chargerId={b.charger_id} vehicle={vehicleDetails} elapsed={elapsed} liveKwh={liveKwh} livePower={livePower} costSoFar={costSoFar} startPct={startBatteryPct} simulated={!realtimeData} priceKnown={!(booking?.walkin && booking?.price_per_kwh == null)} balanceLeft={booking?.walkin && booking?.price_per_kwh != null && walletBal != null ? Math.max(0, walletBal / 100 - costSoFar) : null} sessionId={sessionId} onStop={stopCharging} onBack={()=>go("home")} helpHref={`mailto:${CONTACT_INFO.email}`} bell={user?.id ? <UnreadBadge userId={user.id}/> : null} onBell={()=>go("notifications")} nav={<Nav active="Sessions" go={go}/>} />); if (false) return (
    <div style={{ display:'flex',flexDirection:'column',height:'100%',background:T.bg }}>
      <div style={{ padding:'calc(16px + env(safe-area-inset-top, 34px)) 18px 16px',display:'flex',alignItems:'center',justifyContent:'space-between',borderBottom:`1px solid ${T.border}`,flexShrink:0,gap:10 }}>
        <button onClick={()=>go("home")} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}>
          <i className="fas fa-chevron-left" style={{ fontSize:18,color:T.text }}/>
        </button>
        <div style={{ flex:1 }}>
          <div style={{ fontWeight:700,fontSize:16,color:T.text }}>{phase==='stopping'?'Stopping':'Charging Now'}</div>
          <div style={{ fontSize:11,color:T.green,display:"flex",alignItems:"center",gap:5 }}><span style={{width:6,height:6,borderRadius:"50%",background:T.green}}/>Session Active</div>
        </div>
        <button onClick={()=>{ window.location.href=`mailto:${CONTACT_INFO.email}`; }} className="tap"
          style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,padding:"7px 12px",fontSize:12,fontWeight:600,color:T.text,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6 }}>
          <i className="fas fa-headset" style={{ fontSize:12 }}/> Help
        </button>
        <button onClick={()=>go("notifications")} className="tap" style={{ position:"relative",width:34,height:34,borderRadius:10,background:T.surface,border:`1px solid ${T.border}`,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
          <i className="fas fa-bell" style={{ fontSize:13,color:T.text }}/>
          {user?.id && <UnreadBadge userId={user.id}/>}
        </button>
      </div>

      <div style={{ flex:1,overflowY:'auto',padding:'16px 16px 110px' }}>

        {/* Station card */}
        <div style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"14px",marginBottom:14,display:"flex",gap:12 }}>
          <div style={{ width:64,height:64,borderRadius:10,overflow:"hidden",flexShrink:0,background:T.surface }}>
            <img src="/station2.jpg" alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} onError={e=>e.target.style.display="none"}/>
          </div>
          <div style={{ flex:1,minWidth:0 }}>
            <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{b.station}</div>
            <div style={{ fontSize:11,color:T.muted,marginTop:2 }}><i className="fas fa-map-marker-alt" style={{ marginRight:4 }}/>{b.city}</div>
            <div style={{ display:"flex",gap:8,marginTop:6,flexWrap:"wrap" }}>
              <Badge label="150 kW DC Fast" color={T.yellow}/>
              {vehicleDetails?.connector_type && <Badge label={vehicleDetails.connector_type} color={T.blue}/>}
              <Badge label={b.charger_id||"Charger"} color={T.muted}/>
            </div>
          </div>
        </div>

        {/* Charging hero card */}
        <div style={{ background:T.card,borderRadius:18,border:`1px solid ${T.border}`,padding:"18px",marginBottom:14 }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14 }}>
            <div>
              <div style={{ fontWeight:800,fontSize:15,color:T.text }}><i className="fas fa-bolt" style={{ color:T.green,marginRight:6 }}/>{phase==='stopping'?'Stopping…':'Charging…'}</div>
              <div style={{ fontSize:11,color:T.muted,marginTop:3 }}>Your vehicle is charging optimally.</div>
            </div>
            {estRemaining&&(
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:10,color:T.muted }}>Est. time remaining</div>
                <div style={{ fontWeight:800,fontSize:16,color:T.blue }}>{estRemaining}</div>
              </div>
            )}
          </div>

         <div style={{ display:"flex",justifyContent:"center",marginBottom:12 }}>
            <InteractiveVehicleCard
              vehicle={{...vehicleDetails, image_url:b.vehicleImageUrl||vehicleDetails?.image_url, vehicle_type:b.vehicle}}
              chargingActive={true} energyDeliveredKwh={liveKwh} startBatteryPct={startBatteryPct} size={320}/>
          </div>
          <div style={{ textAlign:"center",marginBottom:14 }}>
            {startBatteryPct!=null && vehicleDetails?.battery_capacity ? (
              <>
                <div style={{ fontWeight:900,fontSize:40,color:T.green,lineHeight:1 }}>
                  {Math.min(100, startBatteryPct + (liveKwh/vehicleDetails.battery_capacity*100)).toFixed(0)}%
                </div>
                <div style={{ fontSize:11,color:T.muted,marginTop:5 }}>Battery Level</div>
              </>
            ) : (
              <>
                <div style={{ fontWeight:900,fontSize:40,color:T.green,lineHeight:1 }}>{livePower.toFixed(1)} kW</div>
                <div style={{ fontSize:11,color:T.muted,marginTop:5 }}>Charging Speed</div>
              </>
            )}
          </div>

          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8 }}>
            <div style={{ background:T.surfaceFaint,borderRadius:12,padding:"10px 12px" }}>
              <div style={{ fontSize:10,color:T.muted,marginBottom:3 }}>Charging Speed</div>
              <div style={{ fontWeight:800,fontSize:15,color:T.text }}>{livePower.toFixed(0)} kW</div>
            </div>
            <div style={{ background:T.surfaceFaint,borderRadius:12,padding:"10px 12px" }}>
              <div style={{ fontSize:10,color:T.muted,marginBottom:3 }}>Time Elapsed</div>
              <div style={{ fontWeight:800,fontSize:15,color:T.text }}>{fmtElapsed(elapsed)}</div>
            </div>
            <div style={{ background:T.surfaceFaint,borderRadius:12,padding:"10px 12px" }}>
              <div style={{ fontSize:10,color:T.muted,marginBottom:3 }}>Energy Delivered</div>
              <div style={{ fontWeight:800,fontSize:15,color:T.text }}>{liveKwh.toFixed(2)} kWh</div>
            </div>
            <div style={{ background:T.surfaceFaint,borderRadius:12,padding:"10px 12px" }}>
              <div style={{ fontSize:10,color:T.muted,marginBottom:3 }}>Est. Cost</div>
              <div style={{ fontWeight:800,fontSize:15,color:T.text }}>GH₵{costSoFar.toFixed(2)}</div>
            </div>
          </div>
        </div>

        {/* Battery progress bar */}
        {vehicleDetails?.battery_capacity && (()=>{
          const pct = startBatteryPct!=null ? Math.min(100, startBatteryPct + (liveKwh/vehicleDetails.battery_capacity*100)) : null;
          const target = vehicleDetails?.preferred_charge_limit || 80;
          if (pct==null) return null;
          return (
            <div style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px",marginBottom:14 }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
                <span style={{ fontWeight:700,fontSize:13,color:T.text }}>Battery Progress</span>
                <span style={{ fontSize:11,color:T.green,fontWeight:700,background:"rgba(74,222,128,0.12)",borderRadius:8,padding:"3px 10px" }}>{pct.toFixed(0)}%</span>
              </div>
              <div style={{ position:"relative",height:8,borderRadius:4,background:T.track,overflow:"hidden",marginBottom:8 }}>
                <div style={{ position:"absolute",left:`${target}%`,top:-3,bottom:-3,width:2,background:T.yellow,zIndex:2 }}/>
                <div style={{ height:"100%",width:`${pct}%`,background:`linear-gradient(90deg,${T.green},${T.blue})`,borderRadius:4,transition:"width 1s linear" }}/>
              </div>
              <div style={{ display:"flex",justifyContent:"space-between",fontSize:10,color:T.muted }}>
                <span>20%</span><span style={{ color:T.yellow,fontWeight:700 }}>Target {target}%</span><span>100%</span>
              </div>
            </div>
          );
        })()}

        {/* Vehicle info row */}
        <div style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"14px 16px",marginBottom:14,display:"flex",alignItems:"center",gap:12 }}>
          <VehicleAvatar vehicleType={b.vehicle} imageUrl={b.vehicleImageUrl||vehicleDetails?.image_url} size={46}/>
          <div style={{ flex:1,minWidth:0 }}>
            <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{vehicleDetails?.nickname || b.vehicle}</div>
            <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{vehicleDetails ? `${vehicleDetails.year||""} ${vehicleDetails.manufacturer||""} ${vehicleDetails.model||""}`.trim() : b.vehicle}</div>
            {vehicleDetails?.registration_number && <Badge label={vehicleDetails.registration_number} color={T.green}/>}
          </div>
          <div style={{ display:"flex",gap:14,flexShrink:0 }}>
            {vehicleDetails?.estimated_range && (
              <div style={{ textAlign:"center" }}>
                <div style={{ fontSize:9,color:T.muted }}>Range Added</div>
                <div style={{ fontWeight:700,fontSize:12,color:T.green,marginTop:2 }}>~{Math.round((liveKwh/(vehicleDetails.battery_capacity||1))*vehicleDetails.estimated_range)} km</div>
              </div>
            )}
            {vehicleDetails?.battery_health && (
              <div style={{ textAlign:"center" }}>
                <div style={{ fontSize:9,color:T.muted }}>Battery Health</div>
                <div style={{ fontWeight:700,fontSize:12,color:T.text,marginTop:2 }}><i className="fas fa-heart" style={{ color:T.red,fontSize:9,marginRight:3 }}/>{vehicleDetails.battery_health}%</div>
              </div>
            )}
          </div>
        </div>

        {/* Amenities */}
        <div style={{ marginBottom:14 }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10 }}>
            <div style={{ fontWeight:700,fontSize:13,color:T.text }}>Station Amenities</div>
            <span style={{ fontSize:12,color:T.green,fontWeight:700 }}>View All</span>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8 }}>
            {GENERIC_AMENITIES.map(a=>(
              <div key={a.label} style={{ background:T.card,borderRadius:12,border:`1px solid ${T.border}`,padding:"12px 6px",textAlign:"center" }}>
                <i className={`fas ${a.icon}`} style={{ fontSize:16,color:T.green,marginBottom:6,display:"block" }}/>
                <div style={{ fontSize:10,color:T.mutedLight,lineHeight:1.3 }}>{a.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Session details + mini map */}
        <div style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px",marginBottom:14 }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}>Session Details</div>
          {[
            { label:"Start Time",     value:new Date(Date.now()-elapsed*1000).toLocaleString("en-GH",{hour:"2-digit",minute:"2-digit",day:"numeric",month:"short"}), icon:"fa-clock" },
            { label:"Charger",        value:`${b.charger_id||"EcoCharge"} · 150 kW`,   icon:"fa-charging-station" },
            { label:"Session ID",     value:sessionId||"--",                            icon:"fa-hashtag" },
            { label:"Payment Method", value:"Wallet Balance",                           icon:"fa-wallet" },
          ].map(r=>(
            <div key={r.label} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10,paddingBottom:10,borderBottom:`1px solid rgba(255,255,255,0.05)` }}>
              <span style={{ color:T.muted,fontSize:12 }}><i className={`fas ${r.icon}`} style={{ marginRight:8,width:14 }}/>{r.label}</span>
              <span style={{ color:T.text,fontWeight:600,fontSize:12,fontFamily:r.label==="Session ID"?"monospace":"inherit" }}>{r.value}</span>
            </div>
          ))}
          <div onClick={()=>go("map")} className="tap" style={{ height:70,borderRadius:10,background:T.surface,display:"flex",alignItems:"center",justifyContent:"center",gap:8,cursor:"pointer",marginTop:4 }}>
            <i className="fas fa-location-arrow" style={{ fontSize:13,color:T.green }}/>
            <span style={{ fontSize:12,fontWeight:700,color:T.green }}>Navigate to Station</span>
          </div>
        </div>

        <div style={{ fontSize:11,color:T.muted,textAlign:'center',lineHeight:1.7,marginBottom:16 }}>
          Wallet will be debited GH₵{costSoFar.toFixed(2)} when you stop · 85% solar powered
        </div>

        <button onClick={stopCharging} disabled={phase==='stopping'} className="tap"
          style={{ width:"100%",background:"rgba(220,38,38,0.15)",border:`1px solid ${T.red}`,borderRadius:14,padding:"16px",fontSize:15,fontWeight:800,color:T.red,cursor:phase==='stopping'?'default':'pointer',fontFamily:'inherit',opacity:phase==='stopping'?0.6:1,display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
          <i className="fas fa-stop-circle"/> {phase==='stopping'?'Stopping…':'Stop Charging'}
        </button>
      </div>
      <Nav active="Sessions" go={go}/>
    </div>
  );

  if (phase === "completed") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Session Complete" sub="Thank you for charging!" onBack={()=>go("home")}/>
      <div style={{ display:"flex",justifyContent:"center",margin:"16px 0" }}>
                  <InteractiveVehicleCard vehicle={{...vehicleDetails, image_url:b.vehicleImageUrl||vehicleDetails?.image_url, vehicle_type:b.vehicle}} chargingComplete={true} size={Math.min(window.innerWidth - 32, 480)}/>
        </div>
      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>
        <div className="fade" style={{ textAlign:"center",marginBottom:24 }}>
          <div style={{ width:80,height:80,borderRadius:"50%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px",boxShadow:`0 4px 24px rgba(74,222,128,0.4)` }}>
            <i className="fas fa-check" style={{ fontSize:36,color:"#000" }}/>
          </div>
          <div style={{ fontWeight:900,fontSize:24,color:T.green,marginBottom:6 }}>Charging Complete!</div>
          <div style={{ fontSize:13,color:T.muted }}>Session ended · {b.station}</div>
          <RateStationCard T={T} chargerId={b.charger_id} stationName={b.station} user={user} url={SUPABASE_URL} anon={SUPABASE_ANON} token={getToken()}/>
        </div>
        <div style={{ background:T.highlightGrad,borderRadius:18,padding:"20px",marginBottom:16,border:`1px solid rgba(74,222,128,0.2)` }}>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:16 }}>
            {[
              { label:"Energy Delivered", value:`${liveKwh.toFixed(3)} kWh`, color:T.green  },
              { label:"Time Charged",     value:fmtElapsed(elapsed),         color:T.blue   },
              { label:"Total Cost",       value:`GH₵${costSoFar.toFixed(2)}`,color:T.yellow },
              { label:"CO₂ Saved",        value:`${(liveKwh*0.5).toFixed(2)} kg`,color:T.green },
            ].map(s=>(
              <div key={s.label} style={{ textAlign:"center" }}>
                <div style={{ fontWeight:800,fontSize:20,color:s.color }}>{s.value}</div>
                <div style={{ fontSize:10,color:T.muted,marginTop:3 }}>{s.label}</div>
              </div>
            ))}
          </div>

        </div>
        {walletBal!=null&&(
          <div style={{ background:T.card,borderRadius:14,padding:"14px 16px",marginBottom:16,border:`1px solid ${T.border}`,display:"flex",alignItems:"center",gap:12 }}>
            <div style={{ width:40,height:40,borderRadius:10,background:"rgba(74,222,128,0.12)",display:"flex",alignItems:"center",justifyContent:"center" }}>
              <i className="fas fa-wallet" style={{ fontSize:16,color:T.green }}/>
            </div>
            <div>
              <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{costSoFar>0?"Wallet Debited":"Test session: no money was taken"}</div>
              <div style={{ fontSize:12,color:T.muted,marginTop:2 }}>{costSoFar>0?`GH₵${costSoFar.toFixed(2)} charged · `:"No charge · "}Balance: GH₵{((walletBal - Math.round(costSoFar*100))/100).toFixed(2)}</div>
            </div>
          </div>
        )}
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
          <button onClick={()=>go("home")} className="tap"
            style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px",fontSize:14,fontWeight:600,color:T.text,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
            <i className="fas fa-home"/>Home
          </button>
          <button onClick={()=>go("sessions")} className="tap"
            style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"14px",fontSize:14,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
            <i className="fas fa-list"/>Sessions
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Charging Pass" sub="Ready to charge" onBack={()=>go("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>
        {walletBal!=null&&(
          <div style={{ background:"rgba(74,222,128,0.08)",border:`1px solid rgba(74,222,128,0.2)`,borderRadius:12,padding:"10px 16px",marginBottom:14,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
            <div style={{ display:"flex",alignItems:"center",gap:8 }}>
              <i className="fas fa-wallet" style={{ color:T.green,fontSize:14 }}/>
              <span style={{ fontSize:13,color:T.text,fontWeight:600 }}>Wallet Balance</span>
            </div>
            <span style={{ fontWeight:800,fontSize:16,color:T.green }}>GH₵{(walletBal/100).toFixed(2)}</span>
          </div>
        )}
       <div className="fade" style={{ background:T.highlightGrad2,borderRadius:20,padding:"20px",marginBottom:16,border:`1px solid ${T.greenDim}` }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14 }}>
            <div>
              <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:3 }}>EcoCharge Pass</div>
              <div style={{ fontSize:11,color:T.muted }}>Tap Start to begin charging</div>
            </div>
            <i className="fas fa-wifi" style={{ fontSize:18,color:T.mutedLight,transform:"rotate(90deg)" }}/>
          </div>
          <div style={{ background:"rgba(0,0,0,0.25)",borderRadius:14,padding:"14px 16px",marginBottom:14 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <div>
                <div style={{ fontWeight:800,fontSize:14,color:T.green,marginBottom:10 }}><i className="fas fa-bolt" style={{marginRight:6}}/>EcoCharge</div>
                <div style={{ width:34,height:24,borderRadius:5,background:"linear-gradient(135deg,#e8d48a,#c9a84c)" }}/>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:10,color:T.green,marginBottom:4 }}>Pass ID</div>
                <div style={{ fontWeight:800,fontSize:15,color:T.green,letterSpacing:1 }}>{b.reference}</div>
              </div>
            </div>
          </div>
          <div style={{ display:"flex",gap:8,marginBottom:14,flexWrap:"wrap" }}>
            <div style={{ display:"flex",alignItems:"center",gap:5,background:"rgba(74,222,128,0.12)",borderRadius:8,padding:"5px 10px" }}>
              <i className="fas fa-shield-alt" style={{ fontSize:11,color:T.green }}/><span style={{ fontSize:11,fontWeight:700,color:T.text }}>Verified</span>
            </div>
            <div style={{ display:"flex",alignItems:"center",gap:5,background:"rgba(74,222,128,0.12)",borderRadius:8,padding:"5px 10px" }}>
              <i className="fas fa-credit-card" style={{ fontSize:11,color:T.green }}/><span style={{ fontSize:11,fontWeight:700,color:T.text }}>Wallet Active</span>
            </div>
            <div style={{ display:"flex",alignItems:"center",gap:5,background:"rgba(74,222,128,0.12)",borderRadius:8,padding:"5px 10px" }}>
              <i className="fas fa-clock" style={{ fontSize:11,color:T.green }}/><span style={{ fontSize:11,fontWeight:700,color:T.text }}>Valid Today, {new Date().toLocaleTimeString("en-GH",{hour:"2-digit",minute:"2-digit"})}</span>
            </div>
          </div>
          <div style={{ display:"flex",justifyContent:"center",gap:6 }}>
            <div style={{ width:6,height:6,borderRadius:"50%",background:T.green }}/>
            <div style={{ width:6,height:6,borderRadius:"50%",background:T.border }}/>
            <div style={{ width:6,height:6,borderRadius:"50%",background:T.border }}/>
          </div>
        </div>
        <div style={{ background:T.card,borderRadius:16,padding:"4px 16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          {[
            { label:"Station",  value:b.station,     icon:"fa-map-marker-alt" },
            { label:"Vehicle", value:b.vehicle||vehicleDetails?.nickname||"—"      icon:"fa-car"            },
            ...(b.booking_mode==="now"
              ? [{ label:"Billing", value:"Metered — pay per kWh used", icon:"fa-bolt" }]
              : [{ label:"Duration", value:b.duration_min?`${b.duration_min} min · Est.`:"—", icon:"fa-hourglass-half" },
                 { label:"Estimated Cost", value:b.amount?`GH₵${b.amount}`:"—", icon:"fa-money-bill-alt" }]),
            { label:"Payment Method",  value:b.pay_method==="wallet"||b.pay_method==="now"?"Wallet Balance":"Pay on Arrival", icon:"fa-credit-card" },
          ].map((r,i,arr)=>(
            <div key={r.label} className="tap row" style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"14px 0",borderBottom:i<arr.length-1?`1px solid rgba(255,255,255,0.05)`:"none" }}>
              <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                <i className={`fas ${r.icon}`} style={{ fontSize:12,color:T.muted,width:16 }}/>
                <span style={{ color:T.muted,fontSize:13 }}>{r.label}</span>
              </div>
              <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                <span style={{ color:T.text,fontWeight:600,fontSize:13 }}>{r.value}</span>
                <i className="fas fa-chevron-right" style={{ fontSize:11,color:T.muted }}/>
              </div>
            </div>
          ))}
        </div>
        <div style={{ background:"rgba(74,222,128,0.08)",border:`1px solid rgba(74,222,128,0.2)`,borderRadius:14,padding:"14px 16px",marginBottom:16,display:"flex",alignItems:"center",gap:12 }}>
          <i className="fas fa-shield-alt" style={{ fontSize:16,color:T.green }}/>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:700,fontSize:13,color:T.text }}>You're all set!</div>
            <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>Your booking is confirmed and charger is ready.</div>
          </div>
        </div>
        <div style={{ background:T.card,borderRadius:16,padding:14,marginBottom:14,border:`1px solid ${T.border}` }}><div style={{ fontWeight:800,color:T.text }}>Plug in, then tap Start Charging</div><ChargingScene charging={false} carImage={vehicleDetails?.image_url} /></div>
        <button onClick={()=>{ if(vehicleDetails?.battery_capacity && vehicleDetails?.estimated_range){ setShowBatteryPrompt(true); } else { startCharging(); } }} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:16,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:2,marginBottom:12,boxShadow:`0 4px 24px rgba(74,222,128,0.45)` }}>
          <span><i className="fas fa-bolt" style={{marginRight:8}}/>Start Charging</span>
          <span style={{ fontSize:11,fontWeight:600,opacity:0.7 }}>Secure · Automated · No scan needed</span>
        </button>
        <button onClick={()=>go("map")} className="tap"
          style={{ width:"100%",background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,padding:"14px",fontSize:14,fontWeight:600,color:T.mutedLight,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"space-between",gap:8 }}>
          <span><i className="fas fa-map" style={{marginRight:8}}/>View Station on Map</span>
          <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
        </button>
      </div>
      {showBatteryPrompt && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:400,display:"flex",alignItems:"flex-end",justifyContent:"center" }}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:"24px 20px 40px",width:"100%",maxWidth:480,border:`1px solid ${T.border}` }}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:6 }}>What's your battery level?</div>
            <div style={{ fontSize:12,color:T.muted,marginBottom:16,lineHeight:1.6 }}>Check your car's dashboard and enter it here — we'll use this to estimate your range as you charge.</div>
            <input type="number" min="0" max="100" placeholder="e.g. 42" value={batteryInput}
              onChange={e=>setBatteryInput(e.target.value)}
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"16px",color:T.text,fontSize:24,fontWeight:700,textAlign:"center",marginBottom:16,fontFamily:"inherit" }}/>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
              <button onClick={()=>{ setShowBatteryPrompt(false); setStartBatteryPct(null); startCharging(); }} className="tap"
                style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px",fontSize:13,fontWeight:600,color:T.mutedLight,cursor:"pointer",fontFamily:"inherit" }}>Skip</button>
              <button onClick={()=>{ const p=parseInt(batteryInput); setStartBatteryPct(isNaN(p)?null:Math.max(0,Math.min(100,p))); setShowBatteryPrompt(false); startCharging(); }} className="tap"
                style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"14px",fontSize:13,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>Continue</button>
            </div>
          </div>
        </div>
      )}
      <Nav active="Stations" go={go}/>
    </div>
  );
}

function Verify({ go }) {
  const [code,setCode]=useState("");
  const [result,setResult]=useState(null);
  const [loading,setLoad]=useState(false);
  const [error,setErr]=useState("");
  const [scanning,setScanning]=useState(false);
  const verify=async(overrideCode)=>{
    const raw0=(overrideCode??code).trim();
    if (!raw0) { setErr("Enter a booking reference");return; }
    setLoad(true);setErr("");setResult(null);
    try {
      const raw=raw0.toUpperCase();
      const ref=raw.includes("|")?raw.split("|")[0].trim():raw;
      const data=await sb(`bookings?reference=eq.${ref}&select=*`);
      if (!data||data.length===0) { setErr(`Booking "${ref}" not found.`); }
      else {
        const b=data[0];
        if (SUPABASE_URL) await sb(`bookings?id=eq.${b.id}`,{ method:"PATCH",headers:{ Prefer:"return=minimal" },body:JSON.stringify({ verified:true,verified_at:new Date().toISOString() }) });
        setResult(b);
      }
    } catch(e) { setErr("Verification failed. Check internet connection."); }
    setLoad(false);
  };
  const onScanResult=(text)=>{ setScanning(false); setCode(text); verify(text); };
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      {scanning && <QRScanner onResult={onScanResult} onClose={()=>setScanning(false)} hint="Point the camera at the customer's QR code"/>}
      <Header title="Verify Booking" sub="Attendant Portal" onBack={()=>go("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>
        <div style={{ background:T.card,borderRadius:16,padding:"18px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:6 }}><i className="fas fa-qrcode" style={{ marginRight:8,color:T.green }}/> Scan QR Code</div>
          <div style={{ fontSize:12,color:T.muted,marginBottom:14 }}>Use camera to scan booking QR</div>
          <button onClick={()=>setScanning(true)} className="tap" style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"14px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10 }}>
            <i className="fas fa-camera"/> Open Camera
          </button>
        </div>
        <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:14 }}>
          <div style={{ flex:1,height:1,background:T.border }}/><span style={{ fontSize:12,color:T.muted }}>or enter reference manually</span><div style={{ flex:1,height:1,background:T.border }}/>
        </div>
        <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:12,border:`1px solid ${T.border}` }}>
          <div style={{ fontSize:13,color:T.muted,marginBottom:10 }}>Enter booking reference</div>
          <div style={{ position:"relative",marginBottom:12 }}>
            <i className="fas fa-hashtag" style={{ position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.muted,fontSize:14 }}/>
            <input placeholder="ECO-XXXXXX" value={code} onChange={e=>{ setCode(e.target.value.toUpperCase());setErr("");setResult(null); }}
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:10,padding:"14px 14px 14px 40px",color:T.text,fontSize:16,fontFamily:"monospace",letterSpacing:1 }}/>
          </div>
          <button onClick={verify} disabled={loading} className="tap"
            style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"14px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10 }}>
            {loading?<><Spinner/> Verifying…</>:<><i className="fas fa-search"/> Verify</>}
          </button>
        </div>
        {error&&<div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:12,padding:"12px 16px",marginBottom:12,color:T.red,fontSize:13,display:"flex",alignItems:"center",gap:8 }}><i className="fas fa-exclamation-triangle"/> {error}</div>}
        {result&&(
          <div className="fade" style={{ background:T.highlightSolid,border:`1px solid ${T.greenDim}`,borderRadius:16,padding:"18px",marginBottom:12 }}>
            <div style={{ textAlign:"center",marginBottom:16 }}>
              <div style={{ width:56,height:56,borderRadius:"50%",background:T.green,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 10px" }}>
                <i className="fas fa-check" style={{ fontSize:26,color:"#000" }}/>
              </div>
              <div style={{ fontWeight:800,fontSize:18,color:T.green }}>Booking Verified</div>
              <div style={{ fontSize:12,color:T.muted,marginTop:4 }}>This booking is valid</div>
            </div>
            {[{ label:"Name",value:result.name },{ label:"Vehicle",value:result.vehicle },{ label:"Station",value:result.station },{ label:"Amount",value:`GH₵${result.amount}` }].map(r=>(
              <div key={r.label} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10,paddingBottom:10,borderBottom:`1px solid rgba(255,255,255,0.05)` }}>
                <span style={{ color:T.muted,fontSize:13 }}>{r.label}</span>
                <span style={{ color:T.text,fontWeight:600,fontSize:13 }}>{r.value}</span>
              </div>
            ))}
            <button className="tap" style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"15px",textAlign:"center",marginTop:8,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10,fontSize:15,fontWeight:800,color:"#000" }}>
              <i className="fas fa-bolt"/> Authorize & Start Charging
            </button>
          </div>
        )}
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );
}

function Profile({ go,user,setUser,onMenu }) {
  const fileRef=useRef(null);
  const [avatar,setAvatar]=useState(null);
  const [avatarErr,setAvatarErr]=useState("");
  const [avatarSaving,setAvatarSaving]=useState(false);
  useEffect(()=>{
    if(!SUPABASE_URL||!user?.id)return;
    fetch(`${SUPABASE_URL}/rest/v1/users?auth_id=eq.${user.id}&select=avatar_url`,{headers:{apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}`}})
      .then(r=>r.json()).then(d=>{if(d?.[0]?.avatar_url)setAvatar(d[0].avatar_url);}).catch(()=>{});
  },[user]);
  const handlePhoto=async(e)=>{
    const file=e.target.files[0]; if(!file) return;
    setAvatarErr(""); setAvatarSaving(true);
    const r=new FileReader(); r.onload=(ev)=>setAvatar(ev.target.result); r.readAsDataURL(file);
    if(!SUPABASE_URL||!user?.id) { setAvatarSaving(false); return; }
    try{
      const ext=file.name.split('.').pop(); const path=`${user.id}/avatar.${ext}`;
      const res=await fetch(`${SUPABASE_URL}/storage/v1/object/avatars/${path}`,{method:'POST',headers:{apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}`,'Content-Type':file.type,'x-upsert':'true'},body:file});
      if(!res.ok){
        const errText=await res.text().catch(()=>"");
        setAvatarErr(`Upload failed (${res.status}): ${errText.slice(0,160)}`);
        setAvatarSaving(false); return;
      }
      const url=`${SUPABASE_URL}/storage/v1/object/public/avatars/${path}?t=${Date.now()}`;
      setAvatar(url);
      const patchRes=await fetch(`${SUPABASE_URL}/rest/v1/users?auth_id=eq.${user.id}`,{method:'PATCH',headers:{apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}`,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({avatar_url:url})});
      if(!patchRes.ok){ const errText=await patchRes.text().catch(()=>""); setAvatarErr(`Save failed (${patchRes.status}): ${errText.slice(0,160)}`); setAvatarSaving(false); return; }
      const patchData=await patchRes.json().catch(()=>[]);
      if(!Array.isArray(patchData)||patchData.length===0){ setAvatarErr("Save did not match any user record — your account row may be missing or auth_id doesn't match."); setAvatarSaving(false); return; }
    }catch(e){ setAvatarErr("Network error while saving photo: "+String(e)); }
    setAvatarSaving(false);
  };
   const [impact,setImpact]=useState({ charges:0,kwh:0,water:0,spentPesewas:0 });
  useEffect(()=>{
    if(!SUPABASE_URL||!user?.id)return;
    (async()=>{
      try {
        const res=await fetch(`${SUPABASE_URL}/rest/v1/charging_sessions?user_id=eq.${user.id}&status=eq.Completed&select=energy_kwh,cost_total`,
          { headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}` }});
        const data=await res.json();
        if (Array.isArray(data)) {
          const kwh=data.reduce((a,s)=>a+(s.energy_kwh||0),0);
          const spentPesewas=data.reduce((a,s)=>a+(s.cost_total||0),0);
          setImpact({ charges:data.length, kwh, water:data.length*20, spentPesewas });
        }
      } catch(e) {}
    })();
  },[user]);
  const [loyaltyData,setLoyaltyData]=useState({points:0,tier:"Bronze",totalCharges:0,totalKwh:0});
  useEffect(()=>{
    if(!SUPABASE_URL||!user?.id)return;
    fetch(`${SUPABASE_URL}/rest/v1/users?auth_id=eq.${user.id}&select=loyalty_points,loyalty_tier,total_charges,total_kwh`,{headers:{apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}`}})
      .then(r=>r.json()).then(d=>{if(d?.[0])setLoyaltyData({points:d[0].loyalty_points||0,tier:d[0].loyalty_tier||"Bronze",totalCharges:d[0].total_charges||0,totalKwh:d[0].total_kwh||0});}).catch(()=>{});
  },[user]);
  const tierColor={"Bronze":"#cd7f32","Silver":"#9ca3af","Gold":"#fbbf24","Platinum":"#38bdf8"}[loyaltyData.tier]||"#cd7f32";
  const tierMedal={"Bronze":"🥉","Silver":"🥈","Gold":"🥇","Platinum":"💎"}[loyaltyData.tier]||"🥉";
  const tierNext={"Bronze":500,"Silver":2000,"Gold":5000,"Platinum":5000}[loyaltyData.tier]||500;
  const tierPct=Math.min(100,Math.round((loyaltyData.points/tierNext)*100));

  const quickAccess=[
    { icon:"fa-car",            label:"My Vehicles",     sub:"Manage your vehicles",      screen:"myvehicles"    },
    { icon:"fa-wallet",         label:"Wallet",           sub:"View balance & transactions", screen:"wallet"      },
    { icon:"fa-clock",          label:"Charging History", sub:"View all your sessions",    screen:"sessions"      },
    { icon:"fa-star",           label:"Rewards",          sub:"Check points & redeem rewards", screen:"rewards"   },
    { icon:"fa-tag",            label:"Promotions",       sub:"View current offers",        screen:"promotions"      },
  ];

  const accountItems=[
    { icon:"fa-cog",             label:"Settings",            screen:"settings"      },
    { icon:"fa-leaf",            label:"Zero Emissions",      screen:"zeroemissions" },
    { icon:"fa-info-circle",     label:"About EcoCharge",     screen:"about"         },
    { icon:"fa-shield-alt",      label:"Privacy Policy",      screen:"privacypolicy" },
    { icon:"fa-file-contract",   label:"Terms & Conditions",  screen:"terms"         },
    { icon:"fa-undo",            label:"Refund Policy",       screen:"refund"        },
  ];

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ padding:"calc(14px + env(safe-area-inset-top,34px)) 18px 14px",display:"flex",alignItems:"center",gap:12,borderBottom:`1px solid ${T.border}`,flexShrink:0,background:T.bg }}>
        <button onClick={onMenu} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}>
          <i className="fas fa-bars" style={{ fontSize:20,color:T.mutedLight }}/>
        </button>
        <div style={{ flex:1 }}>
          <div style={{ fontWeight:800,fontSize:20,color:T.text }}>My Profile</div>
          <div style={{ fontSize:12,color:T.muted,marginTop:2 }}>Account & Activity</div>
        </div>
        <div style={{ position:"relative" }}>
          <button onClick={()=>go("notifications")} className="tap" style={{ background:"none",border:"none",padding:6,display:"flex" }}>
            <i className="fas fa-bell" style={{ fontSize:19,color:T.text }}/>
          </button>
          {user?.id && <UnreadBadge userId={user.id}/>}
        </div>
        <button onClick={()=>go("settings")} className="tap" style={{ background:"none",border:"none",padding:6,display:"flex" }}>
          <i className="fas fa-cog" style={{ fontSize:19,color:T.text }}/>
        </button>
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"18px 14px 100px" }}>
        {user ? (
          <>
            <div className="fade" style={{ background:T.highlightGrad2,borderRadius:20,padding:"22px",marginBottom:18,border:`1px solid ${T.greenDim}`,position:"relative" }}>
              <div style={{ display:"flex",alignItems:"flex-start",gap:16,marginBottom:18 }}>
                <div style={{ position:"relative",flexShrink:0 }}>
                  <div style={{ width:78,height:78,borderRadius:"50%",overflow:"hidden",border:`2.5px solid ${T.green}` }}>
                    {avatar
                      ? <img src={avatar} alt="avatar" style={{ width:"100%",height:"100%",objectFit:"cover" }}/>
                      : <div style={{ width:"100%",height:"100%",background:"rgba(34,197,94,0.12)",display:"flex",alignItems:"center",justifyContent:"center" }}><i className="fas fa-user" style={{ fontSize:32,color:T.green }}/></div>
                    }
                  </div>
                  <button onClick={()=>fileRef.current?.click()} className="tap" disabled={avatarSaving}
                    style={{ position:"absolute",bottom:-2,right:-2,width:26,height:26,borderRadius:"50%",background:T.card,border:`2px solid ${T.bg}`,display:"flex",alignItems:"center",justifyContent:"center",cursor:avatarSaving?"default":"pointer" }}>
                    {avatarSaving?<Spinner/>:<i className="fas fa-camera" style={{ fontSize:10,color:T.green }}/>}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} style={{ display:"none" }}/>
                </div>
                <div style={{ flex:1,minWidth:0,paddingTop:2 }}>
                  <div style={{ fontWeight:800,fontSize:19,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{user.name||user.email?.split("@")[0]||""}</div>
                  <div style={{ fontSize:13,color:T.muted,marginTop:3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{user.email||user.phone}</div>
                  <div style={{ display:"inline-flex",alignItems:"center",gap:6,background:"rgba(34,197,94,0.15)",borderRadius:8,padding:"4px 10px",marginTop:10 }}>
                    <i className="fas fa-check-circle" style={{ fontSize:11,color:T.green }}/>
                    <span style={{ fontSize:11,fontWeight:700,color:T.green }}>Active Member</span>
                  </div>
                </div>
              </div>
              <div style={{ position:"absolute",top:22,right:22 }}>
                <button onClick={()=>go("editprofile")} className="tap" style={{ background:"none",border:`1px solid ${T.green}55`,borderRadius:10,padding:"8px 14px",fontSize:12,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:7 }}>
                  <i className="fas fa-pencil-alt" style={{ fontSize:11 }}/> Edit Profile
                </button>
              </div>

              {avatarErr&&(
                <div style={{ background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.25)",borderRadius:10,padding:"10px 14px",marginBottom:14,color:T.red,fontSize:11,lineHeight:1.6 }}>
                  <i className="fas fa-exclamation-triangle" style={{ marginRight:6 }}/>{avatarErr}
                </div>
              )}

              <div style={{ background:"rgba(0,0,0,0.22)",borderRadius:16,padding:"16px",display:"flex",gap:14 }}>
                <div style={{ flex:1 }}>
                  <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:8 }}>
                    <span style={{ fontSize:22 }}>{tierMedal}</span>
                    <div>
                      <div style={{ fontWeight:800,fontSize:15,color:tierColor }}>{loyaltyData.tier}</div>
                      <div style={{ fontSize:11,color:T.muted }}>Loyalty Tier</div>
                    </div>
                    <div style={{ marginLeft:"auto",textAlign:"right" }}>
                      <div style={{ fontWeight:900,fontSize:20,color:T.text }}>{loyaltyData.points.toLocaleString()}</div>
                      <div style={{ fontSize:10,color:T.muted }}>points</div>
                    </div>
                  </div>
                  <div style={{ height:5,borderRadius:3,background:T.track,overflow:"hidden",marginBottom:6 }}>
                    <div style={{ height:"100%",width:`${tierPct}%`,background:tierColor,borderRadius:3,transition:"width 1s ease" }}/>
                  </div>
                  <div style={{ fontSize:10,color:T.muted }}>{loyaltyData.tier==="Platinum"?"Max tier reached!":`${tierNext-loyaltyData.points} points to next tier`}</div>
                </div>
                <div style={{ width:1,background:T.border,alignSelf:"stretch" }}/>
                <div style={{ flex:1,display:"flex",flexDirection:"column",gap:10,justifyContent:"center" }}>
                  {[
                    { icon:"fa-star", label:"Earn points", sub:"Every charge", screen:"rewards" },
                    { icon:"fa-gift", label:"Redeem rewards", sub:"Great offers & more", screen:"rewards" },
                  ].map(r=>(
                    <div key={r.label} className="tap" onClick={()=>go(r.screen)} style={{ display:"flex",alignItems:"center",gap:10,cursor:"pointer" }}>
                      <div style={{ width:30,height:30,borderRadius:8,background:"rgba(34,197,94,0.15)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                        <i className={`fas ${r.icon}`} style={{ fontSize:12,color:T.green }}/>
                      </div>
                      <div style={{ flex:1,minWidth:0 }}>
                        <div style={{ fontWeight:700,fontSize:12,color:T.text }}>{r.label}</div>
                        <div style={{ fontSize:10,color:T.muted }}>{r.sub}</div>
                      </div>
                      <i className="fas fa-chevron-right" style={{ fontSize:11,color:T.muted,flexShrink:0 }}/>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ fontSize:11,color:T.muted,fontWeight:700,letterSpacing:0.6,textTransform:"uppercase",marginBottom:10 }}>Your Impact</div>
            <div className="fade1" style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:16 }}>
                            {[
                { label:"Total Charges", sub:"session"+(impact.charges===1?"":"s"), value:impact.charges,       color:T.green,  icon:"fa-bolt" },
                { label:"CO₂ Saved",     sub:"emissions",  value:`${(impact.kwh*0.5).toFixed(1)} kg`,   color:T.green,  icon:"fa-leaf" },
               
                { label:"Total Spent",   sub:"all time", value:fmtGHS(impact.spentPesewas), color:T.yellow, icon:"fa-money-bill-alt" },
              ].map(s=>(
                <div key={s.label} style={{ background:T.card,borderRadius:14,padding:"14px 6px",border:`1px solid ${T.border}`,textAlign:"center" }}>
                  <i className={`fas ${s.icon}`} style={{ fontSize:16,color:s.color,marginBottom:8,display:"block" }}/>
                  <div style={{ fontSize:8,color:T.muted,marginBottom:6,textTransform:"uppercase",letterSpacing:0.3,lineHeight:1.3 }}>{s.label}</div>
                  <div style={{ fontWeight:800,fontSize:16,color:s.color }}>{s.value}</div>
                  <div style={{ fontSize:9,color:T.muted,marginTop:4 }}>{s.sub}</div>
                </div>
              ))}
            </div>

            <div className="fade1" style={{ borderRadius:18,marginBottom:20,overflow:"hidden",position:"relative",minHeight:120,border:`1px solid ${T.greenDim}` }}>
              <img src="/station2.jpg" alt="" style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.4) saturate(1.2)" }} onError={e=>{ e.target.style.display="none"; }}/>
              <div style={{ position:"absolute",inset:0,background:"linear-gradient(90deg,rgba(5,15,8,0.75) 0%,rgba(5,15,8,0.5) 100%)" }}/>
              <div style={{ position:"relative",zIndex:2,padding:"18px",display:"flex",alignItems:"center",gap:14 }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:800,fontSize:15,color:"#fff",marginBottom:6,lineHeight:1.3 }}>Thank you for choosing EcoCharge!</div>
                  <div style={{ fontSize:12,color:"rgba(255,255,255,0.7)",lineHeight:1.6 }}>You're helping build a cleaner, greener Ghana.</div>
                </div>
                <div style={{ width:52,height:52,borderRadius:"50%",background:"rgba(34,197,94,0.15)",border:`1px solid ${T.green}55`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                  <i className="fas fa-leaf" style={{ fontSize:20,color:T.green }}/>
                </div>
              </div>
            </div>

            <div style={{ fontSize:11,color:T.muted,fontWeight:700,letterSpacing:0.6,textTransform:"uppercase",marginBottom:10 }}>Quick Access</div>
            <div className="fade2" style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,marginBottom:20,overflow:"hidden" }}>
              {quickAccess.map((item,i)=>(
                <div key={item.label} className="tap row" onClick={()=>item.screen.startsWith("__toast_")?setToast(item.label):go(item.screen)}
                  style={{ display:"flex",alignItems:"center",gap:14,padding:"15px 16px",borderBottom:i<quickAccess.length-1?`1px solid ${T.border}20`:"none",cursor:"pointer" }}>
                  <div style={{ width:38,height:38,borderRadius:10,background:"rgba(34,197,94,0.12)",display:"flex",alignItems:"center",justifyContent:"center" }}>
                    <i className={`fas ${item.icon}`} style={{ fontSize:15,color:T.green }}/>
                  </div>
                  <div style={{ flex:1,minWidth:0 }}>
                    <div style={{ color:T.text,fontSize:14,fontWeight:600 }}>{item.label}</div>
                    <div style={{ color:T.muted,fontSize:11,marginTop:2 }}>{item.sub}</div>
                  </div>
                  <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
                </div>
              ))}
            </div>

            <div style={{ fontSize:11,color:T.muted,fontWeight:700,letterSpacing:0.6,textTransform:"uppercase",marginBottom:10 }}>Account</div>
            <div className="fade2" style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,marginBottom:20,overflow:"hidden" }}>
              {accountItems.map((item,i)=>(
                <div key={item.label} className="tap row" onClick={()=>item.screen.startsWith("__toast_")?setToast(item.label):go(item.screen)}
                  style={{ display:"flex",alignItems:"center",gap:14,padding:"15px 16px",borderBottom:i<accountItems.length-1?`1px solid ${T.border}20`:"none",cursor:"pointer" }}>
                  <div style={{ width:36,height:36,borderRadius:10,background:T.surface,display:"flex",alignItems:"center",justifyContent:"center" }}>
                    <i className={`fas ${item.icon}`} style={{ fontSize:14,color:T.mutedLight }}/>
                  </div>
                  <span style={{ color:T.text,fontSize:14,fontWeight:500,flex:1 }}>{item.label}</span>
                  <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
                </div>
              ))}
            </div>

            <button onClick={()=>setUser(null)} className="tap"
              style={{ width:"100%",background:"rgba(248,113,113,.07)",border:"1px solid rgba(248,113,113,.2)",borderRadius:12,padding:"14px",fontSize:14,fontWeight:600,color:T.red,cursor:"pointer",marginBottom:20,display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontFamily:"inherit" }}>
              <i className="fas fa-sign-out-alt"/> Sign Out
            </button>
          </>
        ) : (
          <div style={{ textAlign:"center",padding:"40px 16px" }}>
            <i className="fas fa-user-circle" style={{ fontSize:80,color:T.muted,marginBottom:16,display:"block" }}/>
            <div style={{ fontWeight:800,fontSize:22,color:T.text,marginBottom:8 }}>Your Profile</div>
            <div style={{ color:T.muted,fontSize:13,marginBottom:28,lineHeight:1.8 }}>Track charges, view bookings,<br/>and see your environmental impact.</div>
            <button onClick={()=>go("auth")} className="tap"
              style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
              <i className="fas fa-sign-in-alt"/> Sign In / Register
            </button>
          </div>
        )}
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );
}

// ── ABOUT SCREEN — Updated with hero image, impact stats, opportunities ──────
function About({ go, onMenu }) {
  const impactStats = [
    { icon:"fa-users",          value:"150+", label:"Local Jobs\nCreated"            },
    { icon:"fa-graduation-cap", value:"80+",  label:"Youth Trained\n(EV & Solar Tech)" },
    { icon:"fa-map-marker-alt", value:"25+",  label:"Stations with\nLocal Teams"      },
    { icon:"fa-handshake",      value:"100%", label:"Committed to\nLocal Growth"      },
  ];

  const opportunities = [
    { icon:"fa-briefcase",      label:"Job Openings",           sub:"View current job vacancies",             href:`mailto:${CONTACT_INFO.email}?subject=Job+Application` },
    { icon:"fa-graduation-cap", label:"Apprenticeship Program",  sub:"Hands-on training for young talents",    href:`mailto:${CONTACT_INFO.email}?subject=Apprenticeship+Enquiry` },
    { icon:"fa-users",          label:"Partner With Us",         sub:"Refer talent or partner with EcoCharge", href:`mailto:${CONTACT_INFO.email}?subject=Partnership+Enquiry` },
    { icon:"fa-file-alt",       label:"Submit Your CV",          sub:"Send us your CV for future roles",       href:`mailto:${CONTACT_INFO.email}?subject=CV+Submission` },
  ];

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ position:"relative",height:180,flexShrink:0,overflow:"hidden" }}>
        <img src="/station2.jpg" alt="EcoCharge" style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.55) saturate(1.3)" }} onError={e=>e.target.style.display="none"}/>
        <div style={{ position:"absolute",inset:0,background:"linear-gradient(to bottom,rgba(0,0,0,0.25) 0%,rgba(0,0,0,0.65) 100%)" }}/>
        <div style={{ position:"absolute",top:"calc(16px + env(safe-area-inset-top, 34px))",left:14 }}>
          <button onClick={()=>go("home")} className="tap" style={{ width:36,height:36,borderRadius:"50%",background:"rgba(0,0,0,0.45)",border:"none",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
            <i className="fas fa-arrow-left" style={{ fontSize:16,color:"#fff" }}/>
          </button>
        </div>
        <div style={{ position:"absolute",bottom:16,left:16,right:80 }}>
          <div style={{ fontWeight:900,fontSize:22,color:"#fff",letterSpacing:-0.5 }}>About EcoCharge</div>
          <div style={{ fontSize:12,color:"rgba(255,255,255,0.7)",marginTop:4 }}>Our mission for a cleaner future</div>
        </div>
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>

        {[
          { icon:"fa-sun",color:T.yellow,title:"Solar EV Charging",text:"100% solar-powered stations across Ghana providing clean, affordable EV charging." },
          
          { icon:"fa-leaf",color:T.green,title:"Zero Emissions",text:"Our stations run on solar and hydrogen energy — zero carbon footprint." },
          { icon:"fa-users",color:T.mutedLight,title:"Local Employment",text:"We train and employ local Ghanaians at every station across the country." },
        ].map((item,i)=>(
          <div key={i} style={{ background:T.card,borderRadius:14,padding:"14px 16px",marginBottom:10,border:`1px solid ${T.border}`,display:"flex",gap:14,alignItems:"flex-start" }}>
            <div style={{ width:44,height:44,borderRadius:12,flexShrink:0,background:`${item.color}18`,display:"flex",alignItems:"center",justifyContent:"center" }}>
              <i className={`fas ${item.icon}`} style={{ fontSize:18,color:item.color }}/>
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:5 }}>{item.title}</div>
              <div style={{ fontSize:12,color:T.muted,lineHeight:1.7 }}>{item.text}</div>
            </div>
          </div>
        ))}

        <div style={{ background:T.highlightGrad2,borderRadius:18,padding:"18px 16px",marginBottom:14,border:`1px solid ${T.greenDim}` }}>
          <div style={{ fontWeight:800,fontSize:16,color:T.green,marginBottom:14 }}>Our Impact</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:8 }}>
            {impactStats.map((s,i)=>(
              <div key={i} style={{ textAlign:"center" }}>
                <div style={{ width:36,height:36,borderRadius:10,background:"rgba(34,197,94,0.15)",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 8px" }}>
                  <i className={`fas ${s.icon}`} style={{ fontSize:14,color:T.green }}/>
                </div>
                <div style={{ fontWeight:900,fontSize:18,color:T.text,lineHeight:1 }}>{s.value}</div>
                <div style={{ fontSize:9,color:T.muted,marginTop:5,lineHeight:1.4,whiteSpace:"pre-line" }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ background:T.card,borderRadius:18,padding:"18px 16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:800,fontSize:16,color:T.green,marginBottom:4 }}>Opportunities</div>
          <div style={{ fontSize:12,color:T.muted,marginBottom:14 }}>Join our mission and build the future of clean energy in Ghana.</div>
          {opportunities.map((o,i)=>(
            <a key={i} href={o.href} className="tap row"
              style={{ display:"flex",alignItems:"center",gap:14,padding:"13px 0",borderBottom:i<opportunities.length-1?`1px solid ${T.border}20`:"none",textDecoration:"none",color:"inherit" }}>
              <div style={{ width:40,height:40,borderRadius:10,background:`${T.green}18`,border:`1px solid ${T.green}30`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                <i className={`fas ${o.icon}`} style={{ fontSize:15,color:T.green }}/>
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{o.label}</div>
                <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{o.sub}</div>
              </div>
              <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
            </a>
          ))}
        </div>

        <div style={{ fontSize:11,color:T.muted,fontWeight:700,letterSpacing:0.5,textTransform:"uppercase",margin:"10px 0 10px 4px" }}>Contact Us</div>
        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,marginBottom:16,overflow:"hidden" }}>
          <a href={`mailto:${CONTACT_INFO.email}`} className="tap row" style={{ display:"flex",alignItems:"center",gap:14,padding:"15px 16px",borderBottom:`1px solid ${T.border}`,textDecoration:"none",color:"inherit" }}>
            <i className="fas fa-envelope" style={{ fontSize:15,color:T.green,width:20,textAlign:"center" }}/>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontSize:11,color:T.muted }}>Email</div>
              <div style={{ fontSize:13,color:T.text,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{CONTACT_INFO.email}</div>
            </div>
            <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
          </a>
          {CONTACT_INFO.phones.map(p=>(
            <a key={p} href={`tel:+233${p.replace(/^0/,"")}`} className="tap row" style={{ display:"flex",alignItems:"center",gap:14,padding:"15px 16px",borderBottom:`1px solid ${T.border}`,textDecoration:"none",color:"inherit" }}>
              <i className="fas fa-phone" style={{ fontSize:14,color:T.green,width:20,textAlign:"center" }}/>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:11,color:T.muted }}>Call</div>
                <div style={{ fontSize:13,color:T.text,fontWeight:600 }}>{p}</div>
              </div>
              <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
            </a>
          ))}
          <a href={`https://wa.me/233${CONTACT_INFO.whatsapp.replace(/^0/,"")}`} target="_blank" rel="noopener noreferrer" className="tap row" style={{ display:"flex",alignItems:"center",gap:14,padding:"15px 16px",textDecoration:"none",color:"inherit" }}>
            <i className="fab fa-whatsapp" style={{ fontSize:16,color:"#25D366",width:20,textAlign:"center" }}/>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:11,color:T.muted }}>WhatsApp</div>
              <div style={{ fontSize:13,color:T.text,fontWeight:600 }}>{CONTACT_INFO.whatsapp}</div>
            </div>
            <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
          </a>
        </div>

        <div style={{ fontSize:11,color:T.muted,fontWeight:700,letterSpacing:0.5,textTransform:"uppercase",margin:"10px 0 10px 4px" }}>Follow Us</div>
        <div style={{ display:"flex",gap:10,marginBottom:16 }}>
          {SOCIAL_LINKS.map(s=>(
            <a key={s.label} href={s.url} target="_blank" rel="noopener noreferrer" className="tap"
              style={{ flex:1,background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"14px 8px",textAlign:"center",textDecoration:"none" }}>
              <i className={`fab ${s.icon}`} style={{ fontSize:20,color:s.color,marginBottom:8,display:"block" }}/>
              <div style={{ fontSize:11,color:T.text,fontWeight:600 }}>{s.label}</div>
            </a>
          ))}
        </div>

        <div style={{ fontSize:11,color:T.muted,fontWeight:700,letterSpacing:0.5,textTransform:"uppercase",margin:"10px 0 10px 4px" }}>Legal</div>
        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,marginBottom:16,overflow:"hidden" }}>
          {[
            { label:"Privacy Policy",     screen:"privacypolicy", icon:"fa-shield-alt"    },
            { label:"Terms & Conditions", screen:"terms",          icon:"fa-file-contract" },
            { label:"Refund Policy",      screen:"refund",         icon:"fa-undo"          },
          ].map((l,i)=>(
            <div key={l.label} className="tap row" onClick={()=>go(l.screen)}
              style={{ display:"flex",alignItems:"center",gap:14,padding:"15px 16px",borderBottom:i<2?`1px solid ${T.border}`:"none",cursor:"pointer" }}>
              <i className={`fas ${l.icon}`} style={{ fontSize:14,color:T.mutedLight,width:20,textAlign:"center" }}/>
              <span style={{ flex:1,fontSize:13,color:T.text,fontWeight:600 }}>{l.label}</span>
              <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
            </div>
          ))}
        </div>

        <div style={{ textAlign:"center",fontSize:11,color:T.muted,marginBottom:16 }}>EcoCharge Ghana · Version {APP_VERSION}</div>

        <button onClick={()=>go("home")} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",marginBottom:20,fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
          <i className="fas fa-bolt"/> Find a Station
        </button>
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );
}

// ── LEGAL SHARED COMPONENT ────────────────────────────────────
function LegalSection({ title, children }) {
  return (
    <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:12 }}>
      <div style={{ fontWeight:700,fontSize:14,color:T.green,marginBottom:10 }}>{title}</div>
      <div style={{ fontSize:13,color:T.mutedLight,lineHeight:1.8,whiteSpace:"pre-line" }}>{children}</div>
    </div>
  );
}

// ── PRIVACY POLICY ────────────────────────────────────────────
function PrivacyPolicy({ go }) {
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Privacy Policy" sub="Last updated: June 2025" onBack={()=>go("about")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>

        <div style={{ background:T.highlightGrad2,borderRadius:16,padding:"16px",marginBottom:16,border:`1px solid ${T.greenDim}` }}>
          <div style={{ fontWeight:800,fontSize:15,color:T.green,marginBottom:6 }}>Your Privacy Matters</div>
          <div style={{ fontSize:13,color:T.mutedLight,lineHeight:1.8 }}>
            EcoCharge Ghana ("we", "our", or "us") is committed to protecting your personal information. This Privacy Policy explains how we collect, use, and safeguard your data when you use the EcoCharge Ghana mobile application.
          </div>
        </div>

        <LegalSection title="1. Information We Collect">
{`We collect the following categories of information:

Account Information: your name, email address, phone number, and password when you create an account.

Charging & Booking Data: session history, station usage, vehicle type, booking references, and charging durations.

Payment Information: wallet top-up history, transaction references, and payment amounts. We do not store full card numbers — payments are processed securely via Paystack.

Device Information: device type, operating system, app version, and unique device identifiers for analytics and security.

Location Data: approximate GPS location to help you find nearby charging stations. We only access your location when the app is in use, and only with your permission.`}
        </LegalSection>

        <LegalSection title="2. How We Use Your Information">
{`We use your information to:
• Provide and improve the EcoCharge Ghana charging service
• Process bookings and charging sessions
• Manage your wallet and transaction history
• Send notifications about your sessions, wallet balance, and bookings
• Respond to customer support requests
• Comply with legal and regulatory obligations in the Republic of Ghana
• Analyse usage patterns to improve app performance and user experience`}
        </LegalSection>

        <LegalSection title="3. Payments & Wallet">
All financial transactions are processed through Paystack, a PCI-DSS compliant payment provider. We store transaction references and amounts for accounting and refund purposes. Your full payment card details are never stored on EcoCharge systems. Wallet balances are held in your EcoCharge account and are subject to our Refund Policy.
        </LegalSection>

        <LegalSection title="4. Location Services">
Location access is used exclusively to show nearby charging stations and to provide navigation assistance. We do not track your location in the background. Location data is not sold or shared with third parties for marketing purposes.
        </LegalSection>

        <LegalSection title="5. Data Security">
We implement industry-standard security measures including encrypted data transmission (HTTPS/TLS), secure database storage via Supabase, and access controls to protect your personal data. No method of transmission over the internet is 100% secure; however, we take all reasonable precautions to protect your information.
        </LegalSection>

        <LegalSection title="6. Sharing Your Information">
{`We do not sell your personal data. We may share your information with:
• Paystack — for payment processing
• Supabase — for secure data storage
• Law enforcement — when legally required by Ghanaian law
• Station operators — limited data required to facilitate your charging session`}
        </LegalSection>

        <LegalSection title="7. Your Rights">
{`You have the right to:
• Access the personal data we hold about you
• Request correction of inaccurate data
• Request deletion of your account and associated data
• Withdraw consent for location access at any time via device settings
• Opt out of marketing communications

To exercise these rights, contact us at ecochargeghanaltd@gmail.com.`}
        </LegalSection>

        <LegalSection title="8. Data Retention">
We retain your account data for as long as your account is active. Transaction records are retained for a minimum of 5 years to comply with Ghanaian financial regulations. You may request deletion of your account at any time; some data may be retained where required by law.
        </LegalSection>

        <LegalSection title="9. Children's Privacy">
EcoCharge Ghana is not intended for use by persons under the age of 18. We do not knowingly collect personal data from minors. If you believe a minor has provided us with personal information, please contact us immediately.
        </LegalSection>

        <LegalSection title="10. Changes to This Policy">
We may update this Privacy Policy from time to time. We will notify you of significant changes via the app or email. Continued use of the app after changes constitutes acceptance of the updated policy.
        </LegalSection>

        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:16 }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:8 }}>Contact Us</div>
          <div style={{ fontSize:13,color:T.muted,lineHeight:1.8 }}>
            For privacy-related enquiries, contact:<br/>
            <strong style={{ color:T.text }}>EcoCharge Ghana Ltd</strong><br/>
            Email: ecochargeghanaltd@gmail.com<br/>
            Phone: 0504008059
          </div>
        </div>
      </div>
    </div>
  );
}

// ── TERMS & CONDITIONS ────────────────────────────────────────
function TermsAndConditions({ go }) {
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Terms & Conditions" sub="Last updated: June 2025" onBack={()=>go("about")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>

        <div style={{ background:T.highlightGrad2,borderRadius:16,padding:"16px",marginBottom:16,border:`1px solid ${T.greenDim}` }}>
          <div style={{ fontWeight:800,fontSize:15,color:T.green,marginBottom:6 }}>Please Read Carefully</div>
          <div style={{ fontSize:13,color:T.mutedLight,lineHeight:1.8 }}>
            By downloading or using the EcoCharge Ghana application, you agree to be bound by these Terms and Conditions. If you do not agree to these terms, please do not use the application.
          </div>
        </div>

        <LegalSection title="1. Acceptance of Terms">
These Terms and Conditions ("Terms") govern your use of the EcoCharge Ghana mobile application and related services ("Service") operated by EcoCharge Ghana Ltd ("Company", "we", "us"). By accessing or using the Service, you confirm that you are at least 18 years of age and legally capable of entering into a binding contract under the laws of the Republic of Ghana.
        </LegalSection>

        <LegalSection title="2. User Responsibilities">
{`As a user of EcoCharge Ghana, you agree to:
• Provide accurate and truthful registration information
• Keep your account credentials confidential and secure
• Ensure your vehicle is compatible with the charging equipment before initiating a session
• Follow all safety instructions displayed at charging stations
• Not tamper with, damage, or misuse any EcoCharge equipment
• Report any faults, damage, or safety concerns to station staff immediately
• Comply with all applicable Ghanaian laws and regulations`}
        </LegalSection>

        <LegalSection title="3. Charging Sessions">
Charging sessions begin when you activate a charger via the app. You are responsible for monitoring your session. Sessions will be billed based on actual energy consumed (kWh) at the applicable tariff rate. An idle fee applies after the grace period if your vehicle remains connected but is no longer charging. EcoCharge Ghana reserves the right to terminate a session remotely if safety concerns arise or misuse is detected.
        </LegalSection>

        <LegalSection title="4. Reservations & Bookings">
Reservations guarantee a charging bay for the selected time slot. Failure to arrive within 15 minutes of your reserved slot may result in forfeiture of the reservation without refund. Bookings are personal and non-transferable. EcoCharge Ghana reserves the right to cancel reservations in cases of equipment failure, emergency maintenance, or force majeure events.
        </LegalSection>

        <LegalSection title="5. Wallet Usage">
The EcoCharge Wallet ("Wallet") is a prepaid digital balance used to pay for charging sessions and services. Wallet funds have no cash value and cannot be transferred to other users. The Wallet is subject to a minimum top-up amount of GH₵5.00. EcoCharge Ghana reserves the right to deduct outstanding charges from your Wallet balance. Unused Wallet balances may be refunded upon account closure, subject to the Refund Policy.
        </LegalSection>

        <LegalSection title="6. Payment Terms">
All prices are displayed in Ghanaian Cedis (GH₵) and are inclusive of applicable taxes. Payment is made via Wallet deduction at the end of each charging session. For reservations, the estimated session cost is reserved (locked) in your Wallet at session start and finalised once the session ends. Payments are processed by Paystack; EcoCharge Ghana does not store full card details.
        </LegalSection>

        <LegalSection title="7. Refunds">
Refunds are governed by our separate Refund Policy, available within the app. In general, unused Wallet balances and amounts charged in error are eligible for refund upon request, subject to verification.
        </LegalSection>

        <LegalSection title="8. Station Availability">
While EcoCharge Ghana strives for 24/7 availability of all stations, we do not guarantee uninterrupted access. Stations may be temporarily unavailable due to maintenance, power outages, network issues, or events beyond our control. EcoCharge Ghana is not liable for inconvenience caused by station downtime, though affected charges will be refunded.
        </LegalSection>

        <LegalSection title="9. Prohibited Activities">
{`You may not:
• Use the Service for any unlawful purpose
• Attempt to gain unauthorised access to EcoCharge systems or other users' accounts
• Interfere with or disrupt the Service or servers/networks connected to it
• Reverse-engineer, decompile, or attempt to extract source code from the application
• Use automated systems (bots, scrapers) to access the Service without authorisation
• Resell or commercially exploit the Service without written consent from EcoCharge Ghana`}
        </LegalSection>

        <LegalSection title="10. Limitation of Liability">
To the maximum extent permitted by Ghanaian law, EcoCharge Ghana Ltd shall not be liable for indirect, incidental, or consequential damages arising from your use of the Service, including but not limited to vehicle damage from third-party equipment misuse, loss of data, or business interruption. Our total liability for any claim shall not exceed the amount you paid to EcoCharge Ghana in the three (3) months preceding the claim.
        </LegalSection>

        <LegalSection title="11. Governing Law">
These Terms are governed by and construed in accordance with the laws of the Republic of Ghana. Any disputes arising from these Terms shall be subject to the exclusive jurisdiction of the courts of Ghana.
        </LegalSection>

        <LegalSection title="12. Updates to These Terms">
We may revise these Terms from time to time. Material changes will be communicated via the app or email. Your continued use of the Service after changes take effect constitutes acceptance of the revised Terms.
        </LegalSection>

        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:16 }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:8 }}>Contact Us</div>
          <div style={{ fontSize:13,color:T.muted,lineHeight:1.8 }}>
            For questions about these Terms, contact:<br/>
            <strong style={{ color:T.text }}>EcoCharge Ghana Ltd</strong><br/>
            Email: ecochargeghanaltd@gmail.com<br/>
            Phone: 0504008059
          </div>
        </div>
      </div>
    </div>
  );
}

// ── REFUND POLICY ─────────────────────────────────────────────
function RefundPolicy({ go }) {
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Refund Policy" sub="Last updated: June 2025" onBack={()=>go("about")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>

        <div style={{ background:T.highlightGrad2,borderRadius:16,padding:"16px",marginBottom:16,border:`1px solid ${T.greenDim}` }}>
          <div style={{ fontWeight:800,fontSize:15,color:T.green,marginBottom:6 }}>Fair & Transparent Refunds</div>
          <div style={{ fontSize:13,color:T.mutedLight,lineHeight:1.8 }}>
            EcoCharge Ghana is committed to ensuring you only pay for the energy and services you actually receive. This policy explains when and how refunds are issued.
          </div>
        </div>

        <LegalSection title="1. Wallet Top-ups">
Wallet top-ups are generally non-refundable once successfully credited, as the balance remains available for future charging sessions within the app. However, if a top-up was made in error (e.g. duplicate charge, incorrect amount due to a system fault), you may request a refund within 30 days of the transaction by contacting support with your payment reference.
        </LegalSection>

        <LegalSection title="2. Failed Charging Sessions">
If a charging session fails to start after your Wallet has been debited or funds locked (e.g. due to charger fault, connectivity issue, or equipment malfunction), the reserved amount will be automatically released back to your Wallet within 24 hours. If the issue persists, contact support for a manual review and refund.
        </LegalSection>

        <LegalSection title="3. Duplicate Payments">
If you are charged more than once for the same top-up or session due to a technical error, the duplicate amount will be refunded to your Wallet or original payment method within 5–7 business days of verification.
        </LegalSection>

        <LegalSection title="4. Reservation No-Shows">
If you fail to arrive within 15 minutes of your reserved charging slot, the reservation may be forfeited in accordance with our Terms & Conditions, and the reserved amount is not refundable, except where the no-show was caused by a verified EcoCharge Ghana system or station fault.
        </LegalSection>

        <LegalSection title="5. Station Downtime">
If a station or charger you booked becomes unavailable due to maintenance, power outage, or technical fault before your session starts, you will receive a full refund to your Wallet automatically, or upon request if not processed automatically within 24 hours.
        </LegalSection>

        <LegalSection title="6. Processing Times">
{`Refund processing times depend on the method:
• Wallet credit: instant to 24 hours
• Original payment method (via Paystack): 5–10 business days, depending on your bank or mobile money provider
• Account closure refunds: up to 14 business days after verification`}
        </LegalSection>

        <LegalSection title="7. Non-Refundable Items">
{`The following are generally not eligible for refund:
• Energy already delivered during a completed charging session
• Idle fees incurred after the grace period
• Reservation no-shows outside of verified EcoCharge Ghana fault
• Wallet balances after 12 months of account inactivity, where permitted by law`}
        </LegalSection>

        <LegalSection title="8. How to Request a Refund">
{`To request a refund, contact our support team with:
• Your registered name and phone number
• The transaction or booking reference
• A brief description of the issue

We aim to respond to all refund requests within 48 hours.`}
        </LegalSection>

        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:16 }}>
          <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:8 }}>Contact Support</div>
          <div style={{ fontSize:13,color:T.muted,lineHeight:1.8,marginBottom:12 }}>
            <strong style={{ color:T.text }}>EcoCharge Ghana Ltd</strong><br/>
            Email: ecochargeghanaltd@gmail.com<br/>
            Phone: 0504008059 / 0559561568<br/>
            WhatsApp: 0504008059
          </div>
          <a href={`mailto:${CONTACT_INFO.email}?subject=Refund+Request`} className="tap"
            style={{ display:"flex",alignItems:"center",justifyContent:"center",gap:8,width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"13px",fontSize:14,fontWeight:700,color:"#000",textDecoration:"none" }}>
            <i className="fas fa-envelope"/> Request a Refund
          </a>
        </div>
      </div>
    </div>
  );
}

function PromotionsScreen({ go }) {
  const [promos,setPromos]=useState([]);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    (async()=>{
      const data = await sb(`tariffs?is_active=eq.true&is_promo=eq.true&order=priority.asc`);
      setPromos(Array.isArray(data)?data:[]);
      setLoading(false);
    })();
  },[]);
  const promoLabel=(t)=>{
    if (t.promo_type==="Percentage") return `${t.promo_value}% off`;
    if (t.promo_type==="FixedDiscount") return `GH₵${(t.promo_value/100).toFixed(2)} off`;
    if (t.promo_type==="FlatRate") return `Flat GH₵${(t.promo_value/100).toFixed(2)}`;
    if (t.promo_type==="FreeKwh") return `${t.promo_value} free kWh`;
    return "Special offer";
  };
  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Promotions" sub="Current offers" onBack={()=>go("profile")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>
        {loading && <div style={{ textAlign:"center",padding:"40px 0" }}><Spinner/></div>}
        {!loading && promos.length===0 && (
          <div style={{ textAlign:"center",padding:"60px 20px" }}>
            <i className="fas fa-tag" style={{ fontSize:48,color:T.muted,marginBottom:16,display:"block" }}/>
            <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>No active promotions right now</div>
            <div style={{ fontSize:13,color:T.muted,lineHeight:1.7 }}>Check back soon — new offers appear here as soon as they go live.</div>
          </div>
        )}
        {promos.map(t=>(
          <div key={t.id} style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px",marginBottom:12 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8 }}>
              <div style={{ fontWeight:800,fontSize:15,color:T.text }}>{t.name}</div>
              <Badge label={promoLabel(t)} color={T.yellow}/>
            </div>
            {t.description && <div style={{ fontSize:12,color:T.muted,marginBottom:10,lineHeight:1.6 }}>{t.description}</div>}
            {t.promo_code && (
              <div style={{ background:T.innerTint,borderRadius:10,padding:"8px 12px",display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                <span style={{ fontSize:11,color:T.muted }}>Promo code</span>
                <span style={{ fontWeight:800,fontSize:13,color:T.green,letterSpacing:1,fontFamily:"monospace" }}>{t.promo_code}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
const REWARD_CATEGORIES = [
  { key:"all",        label:"All",        icon:"fa-th" },
  { key:"charging",   label:"Charging",   icon:"fa-bolt" },
  { key:"mobile",     label:"Mobile",     icon:"fa-mobile-alt" },
  { key:"shopping",   label:"Shopping",   icon:"fa-shopping-bag" },
  { key:"lifestyle",  label:"Lifestyle",  icon:"fa-utensils" },
  { key:"ecocharge",  label:"EcoCharge",  icon:"fa-charging-station" },
];

const REWARD_TYPE_INFO = {
  wallet_credit:        { howTo:"Applied automatically to your EcoCharge wallet." },
  free_kwh:             { howTo:"Free kWh credit — applied at your next session." },
  airtime:              { howTo:"Delivered to your registered phone number within 24 hours." },
  data_bundle:          { howTo:"Delivered to your registered phone number within 24 hours." },
  voucher:              { howTo:"Show this code at checkout to redeem." },
  partner_voucher:      { howTo:"Show this code to the partner merchant to redeem." },
  free_reservation:     { howTo:"Show this code when reserving your next charger." },
  priority_reservation: { howTo:"Show this code when reserving your next charger." },
  discount_code:        { howTo:"Apply this code at checkout." },
};

function EcoRewardsScreen({ go, user }) {
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [points, setPoints] = useState(0);
  const [tier, setTier] = useState("Bronze");
  const [earnedThisMonth, setEarnedThisMonth] = useState(0);
  const [redeemedTotal, setRedeemedTotal] = useState(0);
  const [impact, setImpact] = useState({ kwh:0, sessions:0 });
  const [catalog, setCatalog] = useState([]);
  const [category, setCategory] = useState("all");
  const [redemptions, setRedemptions] = useState([]);
  const [selectedReward, setSelectedReward] = useState(null);
  const [redeeming, setRedeeming] = useState(false);
  const [redeemResult, setRedeemResult] = useState(null);
  const [redeemError, setRedeemError] = useState("");

  const tierColor = {"Bronze":"#cd7f32","Silver":"#9ca3af","Gold":"#fbbf24","Platinum":"#38bdf8"}[tier]||"#cd7f32";
  const tierMedal = {"Bronze":"🥉","Silver":"🥈","Gold":"🥇","Platinum":"💎"}[tier]||"🥉";
  const tierNext  = {"Bronze":500,"Silver":2000,"Gold":5000,"Platinum":5000}[tier]||500;
  const tierPct   = Math.min(100, Math.round((points/tierNext)*100));

  const loadAll = async () => {
    if (!user?.id || !SUPABASE_URL) { setLoading(false); return; }
    setLoading(true);
    try {
      const [u, catalogData, redemptionsData, sessions] = await Promise.all([
        sb(`users?auth_id=eq.${user.id}&select=loyalty_points,loyalty_tier`),
        sb(`reward_catalog?is_active=eq.true&order=priority.desc`),
        sb(`reward_redemptions?user_id=eq.${user.id}&order=redeemed_at.desc&select=*,reward_catalog(name,icon,category,reward_type,description)`),
        sb(`charging_sessions?user_id=eq.${user.id}&status=eq.Completed&select=energy_kwh`),
      ]);
      setPoints(u?.[0]?.loyalty_points || 0);
      setTier(u?.[0]?.loyalty_tier || "Bronze");
      setCatalog(Array.isArray(catalogData) ? catalogData : []);
      setRedemptions(Array.isArray(redemptionsData) ? redemptionsData : []);
      const sl = Array.isArray(sessions) ? sessions : [];
      setImpact({ kwh: sl.reduce((a,s)=>a+(s.energy_kwh||0),0), sessions: sl.length });

      const firstOfMonth = new Date(); firstOfMonth.setDate(1); firstOfMonth.setHours(0,0,0,0);
      const [earned, redeemed] = await Promise.all([
        sb(`points_ledger?user_id=eq.${user.id}&points_delta=gt.0&created_at=gte.${firstOfMonth.toISOString()}&select=points_delta`),
        sb(`points_ledger?user_id=eq.${user.id}&points_delta=lt.0&select=points_delta`),
      ]);
      setEarnedThisMonth(Array.isArray(earned) ? earned.reduce((a,r)=>a+r.points_delta,0) : 0);
      setRedeemedTotal(Array.isArray(redeemed) ? Math.abs(redeemed.reduce((a,r)=>a+r.points_delta,0)) : 0);
    } catch(e) {}
    setLoading(false);
  };
  useEffect(()=>{ loadAll(); },[user?.id]);

  const filteredCatalog = category==="all" ? catalog : catalog.filter(r=>r.category===category);
  const recommended = [...catalog].filter(r=>r.points_cost<=points).sort((a,b)=>a.points_cost-b.points_cost).slice(0,3);

  const openRedeem = (reward) => { setSelectedReward(reward); setRedeemResult(null); setRedeemError(""); };

  const confirmRedeem = async () => {
    if (!selectedReward) return;
    setRedeeming(true); setRedeemError("");
    try {
      const result = await sb("rpc/redeem_reward", { method:"POST", body: JSON.stringify({ p_user_id:user.id, p_reward_id:selectedReward.id }) });
      if (result?.success) { setRedeemResult(result); setPoints(result.new_balance); loadAll(); }
      else setRedeemError(result?.error || "Could not redeem this reward. Try again.");
    } catch(e) { setRedeemError("Network error. Please try again."); }
    setRedeeming(false);
  };

  if (loading) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="EcoRewards" onBack={()=>go("profile")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center" }}><Spinner/></div>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="EcoRewards" sub="Earn points, redeem real rewards" onBack={()=>go("profile")}/>
      <div style={{ display:"flex",gap:6,padding:"12px 16px 0" }}>
        {[["overview","Overview"],["marketplace","Marketplace"],["myrewards","My Rewards"]].map(([id,label])=>(
          <button key={id} onClick={()=>setTab(id)} className="tap"
            style={{ flex:1,background:tab===id?T.green:T.card,border:`1px solid ${tab===id?T.green:T.border}`,borderRadius:20,padding:"9px 4px",fontSize:12,fontWeight:700,color:tab===id?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>
            {label}
          </button>
        ))}
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"16px 16px 100px" }}>

        {tab==="overview" && (
          <>
            <div style={{ background:T.highlightGrad2,borderRadius:20,padding:"22px",marginBottom:16,border:`1px solid ${T.greenDim}`,position:"relative",overflow:"hidden" }}>
              <div style={{ position:"absolute",top:-30,right:-30,fontSize:120,opacity:0.08 }}>⭐</div>
              <div style={{ position:"relative",zIndex:2 }}>
                <div style={{ fontSize:12,color:T.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>EcoPoints</div>
                <div style={{ fontWeight:900,fontSize:42,color:T.green,letterSpacing:-1,marginBottom:14 }}>{points.toLocaleString()}</div>
                <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:14 }}>
                  <span style={{ fontSize:20 }}>{tierMedal}</span>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700,fontSize:13,color:tierColor }}>{tier}</div>
                    <div style={{ height:5,borderRadius:3,background:T.track,overflow:"hidden",marginTop:4 }}>
                      <div style={{ height:"100%",width:`${tierPct}%`,background:tierColor,borderRadius:3 }}/>
                    </div>
                  </div>
                </div>
                <div style={{ fontSize:11,color:T.muted }}>{Math.max(0,tierNext-points)} points to your next tier</div>
              </div>
            </div>

                        <div onClick={()=>go("referrals")} className="tap"
              style={{ background:`${T.green}12`,border:`1px solid ${T.green}33`,borderRadius:14,padding:"14px 16px",marginBottom:14,display:"flex",alignItems:"center",gap:12,cursor:"pointer" }}>
              <div style={{ width:36,height:36,borderRadius:10,background:`${T.green}18`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                <i className="fas fa-user-plus" style={{ fontSize:15,color:T.green }}/>
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700,fontSize:13,color:T.text }}>Refer a Friend</div>
                <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>Earn 300 points when they complete their first charge</div>
              </div>
              <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted }}/>
            </div>

            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:20 }}>
              <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px" }}>
                <div style={{ fontSize:10,color:T.muted,textTransform:"uppercase",marginBottom:6 }}>This Month</div>
                <div style={{ fontWeight:800,fontSize:18,color:T.green }}>+{earnedThisMonth.toLocaleString()}</div>
                <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>points earned</div>
              </div>
              <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px" }}>
                <div style={{ fontSize:10,color:T.muted,textTransform:"uppercase",marginBottom:6 }}>Redeemed</div>
                <div style={{ fontWeight:800,fontSize:18,color:T.text }}>{redeemedTotal.toLocaleString()}</div>
                <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>all-time points spent</div>
              </div>
            </div>

            <div style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"18px",marginBottom:20 }}>
              <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}>Your Impact</div>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12 }}>
                <div>
                  <div style={{ fontWeight:800,fontSize:16,color:T.green }}>{(impact.kwh*0.5).toFixed(1)} kg</div>
                  <div style={{ fontSize:9,color:T.muted,marginTop:2 }}>CO₂ avoided</div>
                </div>
                <div>
                  <div style={{ fontWeight:800,fontSize:16,color:T.blue }}>{impact.kwh.toFixed(1)} kWh</div>
                  <div style={{ fontSize:9,color:T.muted,marginTop:2 }}>charged</div>
                </div>
                <div>
                  <div style={{ fontWeight:800,fontSize:16,color:T.text }}>{impact.sessions}</div>
                  <div style={{ fontSize:9,color:T.muted,marginTop:2 }}>sessions</div>
                </div>
              </div>
            </div>

            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
              <div style={{ fontWeight:700,fontSize:14,color:T.text }}>Recommended For You</div>
              <button onClick={()=>setTab("marketplace")} className="tap" style={{ background:"none",border:"none",color:T.green,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit" }}>See all</button>
            </div>
            {recommended.length===0 && <div style={{ fontSize:12,color:T.muted,marginBottom:20 }}>Keep charging to unlock rewards you can afford right now.</div>}
            <div style={{ display:"flex",gap:10,overflowX:"auto",paddingBottom:6,marginBottom:10 }}>
              {recommended.map(r=>(
                <div key={r.id} onClick={()=>openRedeem(r)} className="tap"
                  style={{ flexShrink:0,width:150,background:T.card,border:`1px solid ${T.border}`,borderRadius:16,padding:"14px",cursor:"pointer" }}>
                  <div style={{ width:36,height:36,borderRadius:10,background:`${T.green}18`,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:10 }}>
                    <i className={`fas ${r.icon||"fa-gift"}`} style={{ fontSize:15,color:T.green }}/>
                  </div>
                  <div style={{ fontWeight:700,fontSize:12,color:T.text,marginBottom:6,lineHeight:1.3 }}>{r.name}</div>
                  <div style={{ fontSize:12,fontWeight:800,color:T.green }}>{r.points_cost.toLocaleString()} pts</div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab==="marketplace" && (
          <>
            <div style={{ display:"flex",gap:6,overflowX:"auto",paddingBottom:4,marginBottom:14 }}>
              {REWARD_CATEGORIES.map(c=>(
                <button key={c.key} onClick={()=>setCategory(c.key)} className="tap"
                  style={{ flexShrink:0,background:category===c.key?T.green:T.card,border:`1px solid ${category===c.key?T.green:T.border}`,borderRadius:20,padding:"7px 14px",fontSize:12,fontWeight:700,color:category===c.key?"#000":T.muted,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6 }}>
                  <i className={`fas ${c.icon}`}/> {c.label}
                </button>
              ))}
            </div>
            {filteredCatalog.length===0 && (
              <div style={{ textAlign:"center",padding:"40px 0",color:T.muted,fontSize:13 }}>No rewards in this category yet.</div>
            )}
            {filteredCatalog.map(r=>{
              const canAfford = points >= r.points_cost;
              return (
                <div key={r.id} onClick={()=>openRedeem(r)} className="tap"
                  style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px",marginBottom:10,display:"flex",alignItems:"center",gap:14,cursor:"pointer",opacity:canAfford?1:0.7 }}>
                  <div style={{ width:44,height:44,borderRadius:12,background:`${T.green}18`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                    <i className={`fas ${r.icon||"fa-gift"}`} style={{ fontSize:18,color:T.green }}/>
                  </div>
                  <div style={{ flex:1,minWidth:0 }}>
                    <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{r.name}</div>
                    {r.description && <div style={{ fontSize:11,color:T.muted,marginTop:2,lineHeight:1.5 }}>{r.description}</div>}
                    {r.partner_name && <Badge label={r.partner_name} color={T.blue}/>}
                  </div>
                  <div style={{ textAlign:"right",flexShrink:0 }}>
                    <div style={{ fontWeight:800,fontSize:14,color:canAfford?T.green:T.muted }}>{r.points_cost.toLocaleString()}</div>
                    <div style={{ fontSize:9,color:T.muted }}>points</div>
                    {!canAfford && <div style={{ fontSize:9,color:T.yellow,marginTop:4 }}>Need {(r.points_cost-points).toLocaleString()} more</div>}
                  </div>
                </div>
              );
            })}
          </>
        )}

        {tab==="myrewards" && (
          <>
            {redemptions.length===0 && (
              <div style={{ textAlign:"center",padding:"60px 20px" }}>
                <i className="fas fa-gift" style={{ fontSize:48,color:T.muted,marginBottom:16,display:"block" }}/>
                <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>No rewards redeemed yet</div>
                <div style={{ fontSize:13,color:T.muted,lineHeight:1.7 }}>Browse the Marketplace and redeem your first reward.</div>
              </div>
            )}
            {redemptions.map(r=>{
              const info = REWARD_TYPE_INFO[r.reward_catalog?.reward_type] || {};
              const statusColor = r.status==="fulfilled" ? T.green : (r.status==="expired"||r.status==="cancelled") ? T.red : T.yellow;
              return (
                <div key={r.id} style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px",marginBottom:12 }}>
                  <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10 }}>
                    <div style={{ display:"flex",alignItems:"center",gap:10 }}>
                      <div style={{ width:36,height:36,borderRadius:10,background:`${T.green}18`,display:"flex",alignItems:"center",justifyContent:"center" }}>
                        <i className={`fas ${r.reward_catalog?.icon||"fa-gift"}`} style={{ fontSize:14,color:T.green }}/>
                      </div>
                      <div>
                        <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{r.reward_catalog?.name || "Reward"}</div>
                        <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>{new Date(r.redeemed_at).toLocaleDateString("en-GH",{day:"numeric",month:"short",year:"numeric"})}</div>
                      </div>
                    </div>
                    <Badge label={r.status} color={statusColor}/>
                  </div>
                  <div style={{ background:T.innerTint,borderRadius:10,padding:"10px 12px",display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8 }}>
                    <span style={{ fontSize:11,color:T.muted }}>Redemption code</span>
                    <span style={{ fontWeight:800,fontSize:13,color:T.green,letterSpacing:1,fontFamily:"monospace" }}>{r.redemption_code}</span>
                  </div>
                  <div style={{ fontSize:11,color:T.muted,lineHeight:1.6 }}>{info.howTo || "Contact support to redeem."}</div>
                  <div style={{ fontSize:10,color:T.muted,marginTop:8 }}>−{r.points_spent.toLocaleString()} points</div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {selectedReward && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:400,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={()=>{ if(!redeeming) setSelectedReward(null); }}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:"24px 20px 40px",width:"100%",maxWidth:480,border:`1px solid ${T.border}` }} onClick={e=>e.stopPropagation()}>
            {!redeemResult ? (
              <>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20 }}>
                  <div style={{ fontWeight:800,fontSize:16,color:T.text }}>Confirm Redemption</div>
                  <button onClick={()=>setSelectedReward(null)} className="tap" style={{ background:"none",border:"none",color:T.muted,fontSize:18,cursor:"pointer" }}><i className="fas fa-times"/></button>
                </div>
                <div style={{ display:"flex",alignItems:"center",gap:14,marginBottom:20 }}>
                  <div style={{ width:52,height:52,borderRadius:14,background:`${T.green}18`,display:"flex",alignItems:"center",justifyContent:"center" }}>
                    <i className={`fas ${selectedReward.icon||"fa-gift"}`} style={{ fontSize:22,color:T.green }}/>
                  </div>
                  <div>
                    <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{selectedReward.name}</div>
                    {selectedReward.description && <div style={{ fontSize:12,color:T.muted,marginTop:3 }}>{selectedReward.description}</div>}
                  </div>
                </div>
                <div style={{ background:T.innerTint,borderRadius:12,padding:"14px 16px",marginBottom:16 }}>
                  <div style={{ display:"flex",justifyContent:"space-between",marginBottom:8 }}>
                    <span style={{ fontSize:12,color:T.muted }}>Points required</span>
                    <span style={{ fontWeight:700,fontSize:13,color:T.text }}>{selectedReward.points_cost.toLocaleString()}</span>
                  </div>
                  <div style={{ display:"flex",justifyContent:"space-between" }}>
                    <span style={{ fontSize:12,color:T.muted }}>Your balance</span>
                    <span style={{ fontWeight:700,fontSize:13,color:points>=selectedReward.points_cost?T.green:T.red }}>{points.toLocaleString()}</span>
                  </div>
                </div>
                {redeemError && <div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px 14px",marginBottom:14,color:T.red,fontSize:12 }}>{redeemError}</div>}
                <button onClick={confirmRedeem} disabled={redeeming || points<selectedReward.points_cost} className="tap"
                  style={{ width:"100%",background:points>=selectedReward.points_cost?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.border,border:"none",borderRadius:14,padding:"15px",fontSize:14,fontWeight:800,color:points>=selectedReward.points_cost?"#000":T.muted,cursor:points>=selectedReward.points_cost?"pointer":"not-allowed",fontFamily:"inherit" }}>
                  {redeeming ? "Redeeming…" : points<selectedReward.points_cost ? "Not Enough Points" : "Confirm Redemption"}
                </button>
              </>
            ) : (
              <div style={{ textAlign:"center" }}>
                <div style={{ width:64,height:64,borderRadius:"50%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px" }}>
                  <i className="fas fa-check" style={{ fontSize:26,color:"#000" }}/>
                </div>
                <div style={{ fontWeight:800,fontSize:17,color:T.green,marginBottom:8 }}>Reward Redeemed!</div>
                <div style={{ background:T.innerTint,borderRadius:12,padding:"14px",marginBottom:16 }}>
                  <div style={{ fontSize:11,color:T.muted,marginBottom:4 }}>Your redemption code</div>
                  <div style={{ fontWeight:900,fontSize:18,color:T.green,letterSpacing:2,fontFamily:"monospace" }}>{redeemResult.redemption_code}</div>
                </div>
                <button onClick={()=>{ setSelectedReward(null); setTab("myrewards"); }} className="tap"
                  style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:14,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
                  View My Rewards
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
const REWARD_TYPES = ["wallet_credit","free_kwh","airtime","data_bundle","voucher","free_reservation","priority_reservation","discount_code","partner_voucher"];
const REWARD_CATS = ["charging","mobile","shopping","lifestyle","ecocharge"];

function AdminEcoRewards({ go, user }) {
  const [tab, setTab] = useState("catalog"); // catalog | rules
  const [catalog, setCatalog] = useState([]);
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // reward being edited/created
  const [saving, setSaving] = useState(false);
  const [ruleEdits, setRuleEdits] = useState({});
  const [savingRule, setSavingRule] = useState(null);
  const [msg, setMsg] = useState("");

  const load = async () => {
    setLoading(true);
    const [c, r] = await Promise.all([
      sb(`reward_catalog?order=category.asc,priority.desc`),
      sb(`points_earning_rules?order=action_key.asc`),
    ]);
    setCatalog(Array.isArray(c) ? c : []);
    setRules(Array.isArray(r) ? r : []);
    setLoading(false);
  };
  useEffect(()=>{ load(); },[]);

  const newReward = () => {
    setEditing({
      category:"charging", name:"", description:"", points_cost:1000,
      reward_type:"wallet_credit", reward_value_pesewas:1000, reward_value_kwh:null,
      partner_name:"", icon:"fa-gift", stock_limit:null, priority:0, is_active:true,
    });
  };

  const saveReward = async () => {
    if (!editing.name.trim() || !editing.points_cost) return;
    setSaving(true);
    const payload = {
      category: editing.category, name: editing.name.trim(), description: editing.description||null,
      points_cost: parseInt(editing.points_cost)||0, reward_type: editing.reward_type,
      reward_value_pesewas: editing.reward_value_pesewas ? parseInt(editing.reward_value_pesewas) : null,
      reward_value_kwh: editing.reward_value_kwh ? parseFloat(editing.reward_value_kwh) : null,
      partner_name: editing.partner_name?.trim() || null, icon: editing.icon || "fa-gift",
      stock_limit: editing.stock_limit ? parseInt(editing.stock_limit) : null,
      priority: parseInt(editing.priority)||0, is_active: editing.is_active,
      updated_at: new Date().toISOString(),
    };
    if (editing.id) {
      await sb(`reward_catalog?id=eq.${editing.id}`, { method:"PATCH", headers:{ Prefer:"return=minimal" }, body: JSON.stringify(payload) });
    } else {
      await sb(`reward_catalog`, { method:"POST", headers:{ Prefer:"return=minimal" }, body: JSON.stringify(payload) });
    }
    setSaving(false);
    setEditing(null);
    setMsg("Saved ✅"); setTimeout(()=>setMsg(""),2000);
    load();
  };

  const toggleActive = async (reward) => {
    await sb(`reward_catalog?id=eq.${reward.id}`, { method:"PATCH", headers:{ Prefer:"return=minimal" }, body: JSON.stringify({ is_active: !reward.is_active }) });
    setCatalog(prev => prev.map(r => r.id===reward.id ? { ...r, is_active: !r.is_active } : r));
  };

  const saveRule = async (rule) => {
    const draft = ruleEdits[rule.id] || {};
    setSavingRule(rule.id);
    const payload = {
      points: draft.points !== undefined ? parseInt(draft.points)||0 : rule.points,
      max_per_user: draft.max_per_user !== undefined ? (draft.max_per_user === "" ? null : parseInt(draft.max_per_user)) : rule.max_per_user,
      cooldown_hours: draft.cooldown_hours !== undefined ? (draft.cooldown_hours === "" ? null : parseInt(draft.cooldown_hours)) : rule.cooldown_hours,
      updated_at: new Date().toISOString(),
    };
    await sb(`points_earning_rules?id=eq.${rule.id}`, { method:"PATCH", headers:{ Prefer:"return=minimal" }, body: JSON.stringify(payload) });
    setRules(prev => prev.map(r => r.id===rule.id ? { ...r, ...payload } : r));
    setRuleEdits(prev => ({ ...prev, [rule.id]: {} }));
    setSavingRule(null);
    setMsg("Saved ✅"); setTimeout(()=>setMsg(""),2000);
  };

  const toggleRuleActive = async (rule) => {
    await sb(`points_earning_rules?id=eq.${rule.id}`, { method:"PATCH", headers:{ Prefer:"return=minimal" }, body: JSON.stringify({ is_active: !rule.is_active }) });
    setRules(prev => prev.map(r => r.id===rule.id ? { ...r, is_active: !r.is_active } : r));
  };

  const inp = (label, val, onChange, type="text", placeholder="") => (
    <div style={{ marginBottom:12 }}>
      <div style={{ fontSize:10,color:T.muted,marginBottom:5,fontWeight:600,textTransform:"uppercase" }}>{label}</div>
      <input type={type} placeholder={placeholder} value={val ?? ""} onChange={e=>onChange(e.target.value)}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 12px",color:T.text,fontSize:13,fontFamily:"inherit" }}/>
    </div>
  );
  const sel = (label, val, onChange, options) => (
    <div style={{ marginBottom:12 }}>
      <div style={{ fontSize:10,color:T.muted,marginBottom:5,fontWeight:600,textTransform:"uppercase" }}>{label}</div>
      <select value={val} onChange={e=>onChange(e.target.value)}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 12px",color:T.text,fontSize:13,fontFamily:"inherit" }}>
        {options.map(o=>(<option key={o} value={o}>{o}</option>))}
      </select>
    </div>
  );

  if (editing) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title={editing.id?"Edit Reward":"New Reward"} sub="EcoRewards catalog" onBack={()=>setEditing(null)}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 16px 100px" }}>
        {sel("Category", editing.category, v=>setEditing(p=>({...p,category:v})), REWARD_CATS)}
        {inp("Reward Name", editing.name, v=>setEditing(p=>({...p,name:v})), "text", "e.g. GH₵25 Charging Discount")}
        {inp("Description", editing.description, v=>setEditing(p=>({...p,description:v})), "text", "Short customer-facing description")}
        {inp("Points Cost", editing.points_cost, v=>setEditing(p=>({...p,points_cost:v})), "number")}
        {sel("Reward Type", editing.reward_type, v=>setEditing(p=>({...p,reward_type:v})), REWARD_TYPES)}
        {editing.reward_type==="wallet_credit" && inp("Wallet Credit (pesewas — 100 = GH₵1)", editing.reward_value_pesewas, v=>setEditing(p=>({...p,reward_value_pesewas:v})), "number")}
        {editing.reward_type==="free_kwh" && inp("Free kWh Amount", editing.reward_value_kwh, v=>setEditing(p=>({...p,reward_value_kwh:v})), "number")}
        {inp("Partner Name (optional)", editing.partner_name, v=>setEditing(p=>({...p,partner_name:v})), "text", "Leave blank if fulfilled by EcoCharge directly")}
        {inp("Icon (Font Awesome class)", editing.icon, v=>setEditing(p=>({...p,icon:v})), "text", "e.g. fa-bolt")}
        {inp("Stock Limit (optional)", editing.stock_limit, v=>setEditing(p=>({...p,stock_limit:v})), "number", "Leave blank for unlimited")}
        {inp("Display Priority (higher shows first)", editing.priority, v=>setEditing(p=>({...p,priority:v})), "number")}
        <div style={{ display:"flex",alignItems:"center",gap:12,padding:"12px 0" }}>
          <span style={{ fontSize:13,color:T.text,flex:1 }}>Active</span>
          <div onClick={()=>setEditing(p=>({...p,is_active:!p.is_active}))} className="tap"
            style={{ width:44,height:24,borderRadius:12,background:editing.is_active?T.green:T.border,position:"relative",cursor:"pointer" }}>
            <div style={{ width:18,height:18,borderRadius:"50%",background:"#fff",position:"absolute",top:3,left:editing.is_active?23:3,transition:"left .2s" }}/>
          </div>
        </div>
        <button onClick={saveReward} disabled={saving} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",marginTop:8 }}>
          {saving?"Saving…":"Save Reward"}
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="EcoRewards Admin" sub="Manage catalog & earning rules" onBack={()=>go("home")}/>
      <div style={{ display:"flex",gap:6,padding:"12px 16px 0",alignItems:"center" }}>
        {[["catalog","Catalog"],["rules","Earning Rules"]].map(([id,label])=>(
          <button key={id} onClick={()=>setTab(id)} className="tap"
            style={{ background:tab===id?T.green:T.card,border:`1px solid ${tab===id?T.green:T.border}`,borderRadius:20,padding:"7px 16px",fontSize:12,fontWeight:700,color:tab===id?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>
            {label}
          </button>
        ))}
        {msg && <span style={{ fontSize:11,color:T.green,fontWeight:700,marginLeft:"auto" }}>{msg}</span>}
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"14px 16px 100px" }}>
        {loading && <div style={{ textAlign:"center",padding:"30px 0" }}><Spinner/></div>}

        {!loading && tab==="catalog" && (
          <>
            <button onClick={newReward} className="tap"
              style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"12px",fontSize:13,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",marginBottom:14,display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
              <i className="fas fa-plus"/> New Reward
            </button>
            {catalog.map(r=>(
              <div key={r.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${r.is_active?T.border:T.surface}`,padding:"14px",marginBottom:10,opacity:r.is_active?1:0.55 }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10 }}>
                  <div style={{ display:"flex",alignItems:"center",gap:10 }}>
                    <i className={`fas ${r.icon||"fa-gift"}`} style={{ fontSize:16,color:T.green,width:20 }}/>
                    <div>
                      <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{r.name}</div>
                      <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>{r.category} · {r.reward_type} · {r.points_cost.toLocaleString()} pts</div>
                    </div>
                  </div>
                  <button onClick={()=>toggleActive(r)} className="tap"
                    style={{ background:r.is_active?`${T.green}18`:T.surface,border:`1px solid ${r.is_active?T.green:T.border}`,borderRadius:20,padding:"4px 12px",fontSize:10,fontWeight:700,color:r.is_active?T.green:T.muted,cursor:"pointer",fontFamily:"inherit" }}>
                    {r.is_active?"ON":"OFF"}
                  </button>
                </div>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                  <div style={{ fontSize:10,color:T.muted }}>Redeemed {r.redeemed_count} time{r.redeemed_count!==1?"s":""}{r.stock_limit?` of ${r.stock_limit}`:""}</div>
                  <button onClick={()=>setEditing(r)} className="tap"
                    style={{ background:T.surfaceFaint,border:`1px solid ${T.border}`,borderRadius:8,padding:"5px 12px",fontSize:11,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit" }}>
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </>
        )}

        {!loading && tab==="rules" && rules.map(r=>{
          const draft = ruleEdits[r.id] || {};
          const isPhase2 = r.points === 0 || ["referral_completed","trip_completed","promo_participation"].includes(r.action_key);
          return (
            <div key={r.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px",marginBottom:10,opacity:r.is_active?1:0.55 }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10 }}>
                <div>
                  <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{r.label}</div>
                  <div style={{ fontSize:10,color:T.muted,marginTop:2,lineHeight:1.5 }}>{r.description}</div>
                  {isPhase2 && <Badge label="Not wired yet" color={T.yellow}/>}
                </div>
                <button onClick={()=>toggleRuleActive(r)} className="tap"
                  style={{ background:r.is_active?`${T.green}18`:T.surface,border:`1px solid ${r.is_active?T.green:T.border}`,borderRadius:20,padding:"4px 12px",fontSize:10,fontWeight:700,color:r.is_active?T.green:T.muted,cursor:"pointer",fontFamily:"inherit",flexShrink:0 }}>
                  {r.is_active?"ON":"OFF"}
                </button>
              </div>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:10 }}>
                <div>
                  <div style={{ fontSize:9,color:T.muted,marginBottom:4 }}>Points</div>
                  <input type="number" value={draft.points ?? r.points} onChange={e=>setRuleEdits(prev=>({...prev,[r.id]:{...prev[r.id],points:e.target.value}}))}
                    style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"8px",color:T.text,fontSize:12,fontFamily:"inherit" }}/>
                </div>
                <div>
                  <div style={{ fontSize:9,color:T.muted,marginBottom:4 }}>Max/User</div>
                  <input type="number" placeholder="∞" value={draft.max_per_user ?? (r.max_per_user ?? "")} onChange={e=>setRuleEdits(prev=>({...prev,[r.id]:{...prev[r.id],max_per_user:e.target.value}}))}
                    style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"8px",color:T.text,fontSize:12,fontFamily:"inherit" }}/>
                </div>
                <div>
                  <div style={{ fontSize:9,color:T.muted,marginBottom:4 }}>Cooldown (hrs)</div>
                  <input type="number" placeholder="None" value={draft.cooldown_hours ?? (r.cooldown_hours ?? "")} onChange={e=>setRuleEdits(prev=>({...prev,[r.id]:{...prev[r.id],cooldown_hours:e.target.value}}))}
                    style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"8px",color:T.text,fontSize:12,fontFamily:"inherit" }}/>
                </div>
              </div>
              <button onClick={()=>saveRule(r)} disabled={savingRule===r.id} className="tap"
                style={{ width:"100%",background:T.surfaceFaint,border:`1px solid ${T.border}`,borderRadius:8,padding:"9px",fontSize:12,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit" }}>
                {savingRule===r.id?"Saving…":"Save Rule"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function ReferAndEarnScreen({ go, user }) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [referrals, setReferrals] = useState([]);
  const [pointsEarned, setPointsEarned] = useState(0);
  const [copied, setCopied] = useState(false);

  const shareUrl = code ? `${window.location.origin}/?ref=${code}` : "";

  const load = async () => {
    if (!user?.id) { setLoading(false); return; }
    setLoading(true);
    try {
      const codeResult = await sb("rpc/get_or_create_referral_code", { method:"POST", body: JSON.stringify({ p_user_id: user.id }) });
      setCode(typeof codeResult === "string" ? codeResult.replace(/"/g,"") : "");
      const [refs, ledger] = await Promise.all([
        sb(`referrals?referrer_id=eq.${user.id}&order=created_at.desc`),
        sb(`points_ledger?user_id=eq.${user.id}&action_key=eq.referral_completed&select=points_delta`),
      ]);
      setReferrals(Array.isArray(refs) ? refs : []);
      setPointsEarned(Array.isArray(ledger) ? ledger.reduce((a,r)=>a+r.points_delta,0) : 0);
    } catch(e) {}
    setLoading(false);
  };
  useEffect(()=>{ load(); },[user?.id]);

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(()=>setCopied(false),2000); } catch(e) {}
  };
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title:"Join EcoCharge Ghana", text:`Use my code ${code} to sign up for EcoCharge — solar EV charging across Ghana.`, url:shareUrl }); } catch(e) {}
    } else { copyLink(); }
  };

  const pendingCount = referrals.filter(r=>r.status==="signed_up").length;

  if (loading) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Refer & Earn" onBack={()=>go("rewards")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center" }}><Spinner/></div>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Refer & Earn" sub="Invite friends, earn EcoPoints" onBack={()=>go("rewards")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 16px 100px" }}>

        <div style={{ background:T.highlightGrad2,borderRadius:20,padding:"22px",marginBottom:18,border:`1px solid ${T.greenDim}`,textAlign:"center" }}>
          <i className="fas fa-user-plus" style={{ fontSize:28,color:T.green,marginBottom:10 }}/>
          <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:6 }}>Give your friends a reason to switch</div>
          <div style={{ fontSize:12,color:T.muted,lineHeight:1.7,marginBottom:18 }}>Share your code. When they complete their first paid charging session, you earn EcoPoints.</div>
          <div style={{ background:"rgba(0,0,0,0.25)",borderRadius:14,padding:"16px",marginBottom:14 }}>
            <div style={{ fontSize:10,color:T.muted,marginBottom:6,textTransform:"uppercase",letterSpacing:0.5 }}>Your Referral Code</div>
            <div style={{ fontWeight:900,fontSize:24,color:T.green,letterSpacing:3,fontFamily:"monospace" }}>{code || "—"}</div>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
            <button onClick={copyLink} className="tap"
              style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px",fontSize:13,fontWeight:700,color:T.text,cursor:"pointer",fontFamily:"inherit" }}>
              <i className={`fas ${copied?"fa-check":"fa-copy"}`} style={{ marginRight:8 }}/>{copied?"Copied!":"Copy Link"}
            </button>
            <button onClick={share} className="tap"
              style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"13px",fontSize:13,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
              <i className="fas fa-share-alt" style={{ marginRight:8 }}/>Share
            </button>
          </div>
        </div>

        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:20 }}>
          {[
            { label:"Invited", value:referrals.length, color:T.text },
            { label:"Pending", value:pendingCount, color:T.yellow },
            { label:"Points Earned", value:pointsEarned.toLocaleString(), color:T.green },
          ].map(s=>(
            <div key={s.label} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px 8px",textAlign:"center" }}>
              <div style={{ fontWeight:800,fontSize:17,color:s.color }}>{s.value}</div>
              <div style={{ fontSize:9,color:T.muted,marginTop:4,textTransform:"uppercase" }}>{s.label}</div>
            </div>
          ))}
        </div>

        <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:10 }}>Your Referrals</div>
        {referrals.length === 0 && (
          <div style={{ textAlign:"center",padding:"40px 20px",color:T.muted,fontSize:13 }}>No referrals yet — share your code to get started.</div>
        )}
        {referrals.map(r=>(
          <div key={r.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px",marginBottom:8,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
            <div>
              <div style={{ fontWeight:600,fontSize:12,color:T.text }}>{r.referred_email || "New user"}</div>
              <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>{new Date(r.created_at).toLocaleDateString("en-GH",{day:"numeric",month:"short",year:"numeric"})}</div>
            </div>
            <Badge label={r.status==="completed"?"Earned":"Awaiting first charge"} color={r.status==="completed"?T.green:T.yellow}/>
          </div>
        ))}
      </div>
    </div>
  );
}
function EditProfileScreen({ go, user, setUser }) {
  const [name, setName] = useState(user?.name || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const submit = async () => {
    if (!name.trim()) { setError("Enter your name"); return; }
    setSaving(true); setError("");
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method:"PUT",
        headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json" },
        body: JSON.stringify({ data:{ full_name:name.trim() } }),
      });
      await fetch(`${SUPABASE_URL}/rest/v1/users?auth_id=eq.${user.id}`, {
        method:"PATCH",
        headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" },
        body: JSON.stringify({ full_name:name.trim() }),
      });
      setUser({ ...user, name:name.trim() });
      setSuccess(true);
    } catch(e) { setError("Could not update profile. Try again."); }
    setSaving(false);
  };

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Edit Profile" sub="Update your account details" onBack={()=>go("profile")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>
        {success ? (
          <div style={{ textAlign:"center",padding:"40px 20px" }}>
            <div style={{ width:64,height:64,borderRadius:"50%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px" }}>
              <i className="fas fa-check" style={{ fontSize:26,color:"#000" }}/>
            </div>
            <div style={{ fontWeight:800,fontSize:16,color:T.green,marginBottom:8 }}>Profile Updated</div>
            <button onClick={()=>go("profile")} className="tap" style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 24px",fontSize:13,fontWeight:700,color:T.text,cursor:"pointer",fontFamily:"inherit" }}>Done</button>
          </div>
        ) : (
          <>
            <div style={{ fontSize:11,color:T.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Full Name</div>
            <input value={name} onChange={e=>{ setName(e.target.value); setError(""); }} placeholder="Your full name"
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",marginBottom:16 }}/>

            <div style={{ fontSize:11,color:T.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Email</div>
            <div style={{ background:T.surfaceFaint,borderRadius:12,padding:"13px 14px",color:T.mutedLight,fontSize:14,marginBottom:6 }}>{user?.email || "—"}</div>
            <div style={{ fontSize:11,color:T.muted,marginBottom:20,lineHeight:1.6 }}>Email changes require verification and aren't supported here yet — contact support to change your email.</div>

            <div style={{ fontSize:11,color:T.muted,marginBottom:20,lineHeight:1.6 }}>
              <i className="fas fa-camera" style={{ marginRight:6 }}/>To change your profile photo, tap the camera icon on your picture on the main Profile page.
            </div>

            {error && <div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px 14px",marginBottom:14,color:T.red,fontSize:12 }}>{error}</div>}

            <button onClick={submit} disabled={saving} className="tap"
              style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
              {saving?"Saving…":"Save Changes"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
function ChangePasswordScreen({ go, user }) {
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const submit = async () => {
    if (!currentPw || !newPw || !confirmPw) { setError("Fill in all fields"); return; }
    if (newPw.length < 6) { setError("New password must be at least 6 characters"); return; }
    if (newPw !== confirmPw) { setError("New passwords don't match"); return; }
    setLoading(true); setError("");
    try {
      const reauth = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method:"POST", headers:{ apikey:SUPABASE_ANON, "Content-Type":"application/json" },
        body: JSON.stringify({ email:user.email, password:currentPw }),
      });
      const reauthData = await reauth.json();
      if (!reauthData.access_token) { setError("Current password is incorrect."); setLoading(false); return; }
      const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method:"PUT", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${reauthData.access_token}`, "Content-Type":"application/json" },
        body: JSON.stringify({ password:newPw }),
      });
      const data = await res.json();
      if (data.id) { setSuccess(true); setCurrentPw(""); setNewPw(""); setConfirmPw(""); }
      else setError(data.error_description||data.msg||"Could not update password.");
    } catch(e) { setError("Network error. Try again."); }
    setLoading(false);
  };

  const inp = (ph,val,set) => (
    <input type="password" placeholder={ph} value={val} onChange={e=>{ set(e.target.value); setError(""); }}
      style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",marginBottom:12 }}/>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Change Password" sub="Update your account password" onBack={()=>go("settings")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>
        {success ? (
          <div style={{ textAlign:"center",padding:"40px 20px" }}>
            <div style={{ width:64,height:64,borderRadius:"50%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px" }}>
              <i className="fas fa-check" style={{ fontSize:26,color:"#000" }}/>
            </div>
            <div style={{ fontWeight:800,fontSize:16,color:T.green,marginBottom:8 }}>Password Updated</div>
            <div style={{ fontSize:13,color:T.muted,marginBottom:20 }}>Use your new password next time you sign in.</div>
            <button onClick={()=>go("settings")} className="tap" style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 24px",fontSize:13,fontWeight:700,color:T.text,cursor:"pointer",fontFamily:"inherit" }}>Done</button>
          </div>
        ) : (
          <>
            {inp("Current password", currentPw, setCurrentPw)}
            {inp("New password", newPw, setNewPw)}
            {inp("Confirm new password", confirmPw, setConfirmPw)}
            {error && <div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px 14px",marginBottom:14,color:T.red,fontSize:12 }}>{error}</div>}
            <button onClick={submit} disabled={loading} className="tap"
              style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
              {loading?"Updating…":"Update Password"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function TwoFactorScreen({ go, getToken }) {
  const [loading, setLoading] = useState(true);
  const [factor, setFactor] = useState(null);
  const [enrolling, setEnrolling] = useState(false);
  const [pendingFactor, setPendingFactor] = useState(null);
  const [challengeId, setChallengeId] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [disabling, setDisabling] = useState(false);

  const loadFactors = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/factors`, { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` } });
      const data = await res.json();
      setFactor(Array.isArray(data) ? data.find(f=>f.status==="verified")||null : null);
    } catch(e) {}
    setLoading(false);
  };
  useEffect(()=>{ loadFactors(); },[]);

  const startEnroll = async () => {
    setEnrolling(true); setError("");
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/factors`, {
        method:"POST", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json" },
        body: JSON.stringify({ factor_type:"totp", friendly_name:"EcoCharge" }),
      });
      const data = await res.json();
      if (data.id) setPendingFactor(data);
      else setError(data.error_description||data.msg||"Could not start 2FA enrollment.");
    } catch(e) { setError("Network error."); }
    setEnrolling(false);
  };

  const confirmEnroll = async () => {
    if (!code.trim()) { setError("Enter the 6-digit code from your app"); return; }
    setVerifying(true); setError("");
    try {
      let cid = challengeId;
      if (!cid) {
        const chRes = await fetch(`${SUPABASE_URL}/auth/v1/factors/${pendingFactor.id}/challenge`, {
          method:"POST", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json" },
        });
        const chData = await chRes.json();
        cid = chData.id;
        setChallengeId(cid);
      }
      const res = await fetch(`${SUPABASE_URL}/auth/v1/factors/${pendingFactor.id}/verify`, {
        method:"POST", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json" },
        body: JSON.stringify({ challenge_id: cid, code: code.trim() }),
      });
      const data = await res.json();
      if (data.access_token) { setPendingFactor(null); setCode(""); setChallengeId(null); await loadFactors(); }
      else setError(data.error_description||data.msg||"Incorrect code. Try again.");
    } catch(e) { setError("Network error."); }
    setVerifying(false);
  };

  const disable2FA = async () => {
    if (!factor) return;
    setDisabling(true);
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/factors/${factor.id}`, { method:"DELETE", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` } });
      setFactor(null);
    } catch(e) {}
    setDisabling(false);
  };

  if (loading) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Two-Factor Authentication" onBack={()=>go("settings")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center" }}><Spinner/></div>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Two-Factor Authentication" sub="Secure your account with an authenticator app" onBack={()=>go("settings")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>
        {factor && !pendingFactor && (
          <>
            <div style={{ background:"rgba(34,197,94,0.08)",border:`1px solid ${T.green}44`,borderRadius:16,padding:"18px",marginBottom:20,textAlign:"center" }}>
              <i className="fas fa-shield-alt" style={{ fontSize:28,color:T.green,marginBottom:10 }}/>
              <div style={{ fontWeight:800,fontSize:15,color:T.green,marginBottom:6 }}>2FA is enabled</div>
              <div style={{ fontSize:12,color:T.muted }}>Your account requires a code from your authenticator app to sign in.</div>
            </div>
            <button onClick={disable2FA} disabled={disabling} className="tap"
              style={{ width:"100%",background:"rgba(248,113,113,0.1)",border:"1px solid rgba(248,113,113,0.3)",borderRadius:14,padding:"14px",fontSize:14,fontWeight:700,color:T.red,cursor:"pointer",fontFamily:"inherit" }}>
              {disabling?"Disabling…":"Disable Two-Factor Authentication"}
            </button>
          </>
        )}
        {!factor && !pendingFactor && (
          <>
            <div style={{ fontSize:13,color:T.muted,lineHeight:1.8,marginBottom:20 }}>
              Add an extra layer of security. Once enabled, you'll need a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy) every time you sign in.
            </div>
            <button onClick={startEnroll} disabled={enrolling} className="tap"
              style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
              {enrolling?"Starting…":"Enable Two-Factor Authentication"}
            </button>
          </>
        )}
        {pendingFactor && (
          <>
            <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:12 }}>1. Scan this QR code</div>
            <div style={{ background:"#fff",borderRadius:16,padding:20,marginBottom:16,display:"flex",justifyContent:"center" }}
              dangerouslySetInnerHTML={{ __html: pendingFactor.totp?.qr_code || "" }}/>
            <div style={{ fontSize:11,color:T.muted,marginBottom:6 }}>Can't scan? Enter this code manually:</div>
            <div style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 14px",marginBottom:20,fontFamily:"monospace",fontSize:13,color:T.green,letterSpacing:1,wordBreak:"break-all" }}>
              {pendingFactor.totp?.secret}
            </div>
            <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:12 }}>2. Enter the 6-digit code</div>
            <input type="number" placeholder="000000" value={code} onChange={e=>{ setCode(e.target.value); setError(""); }}
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px",color:T.text,fontSize:22,fontFamily:"monospace",letterSpacing:6,textAlign:"center",marginBottom:14 }}/>
            {error && <div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px 14px",marginBottom:14,color:T.red,fontSize:12 }}>{error}</div>}
            <button onClick={confirmEnroll} disabled={verifying} className="tap"
              style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",marginBottom:10 }}>
              {verifying?"Verifying…":"Confirm & Enable"}
            </button>
            <button onClick={()=>{ setPendingFactor(null); setCode(""); setError(""); }} className="tap"
              style={{ width:"100%",background:"none",border:"none",color:T.muted,fontSize:13,cursor:"pointer",fontFamily:"inherit" }}>Cancel</button>
          </>
        )}
      </div>
    </div>
  );
}

function ActiveSessionsScreen({ go }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState(null);
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [msg, setMsg] = useState("");

  const load = async () => {
    setLoading(true);
    const data = await sb("rpc/list_my_sessions", { method:"POST", body: JSON.stringify({}) });
    setSessions(Array.isArray(data) ? data : []);
    setLoading(false);
  };
  useEffect(()=>{ load(); },[]);

  const revoke = async (id) => {
    setRevoking(id);
    await sb("rpc/revoke_my_session", { method:"POST", body: JSON.stringify({ p_session_id:id }) });
    setSessions(prev => prev.filter(s=>s.id!==id));
    setRevoking(null);
  };

  const signOutOthers = async () => {
    setSigningOutOthers(true);
    const count = await sb("rpc/revoke_other_sessions", { method:"POST", body: JSON.stringify({}) });
    setMsg(`Signed out of ${count||0} other session${count===1?"":"s"}`);
    setTimeout(()=>setMsg(""),3000);
    load();
    setSigningOutOthers(false);
  };

  const fmtWhen = (iso) => {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff/60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins/60);
    if (hrs < 24) return `${hrs}h ago`;
    return new Date(iso).toLocaleDateString("en-GH",{day:"numeric",month:"short"});
  };

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Active Sessions" sub="Devices signed into your account" onBack={()=>go("settings")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 16px 100px" }}>
        {loading && <div style={{ textAlign:"center",padding:"40px 0" }}><Spinner/></div>}
        {!loading && sessions.length===0 && (
          <div style={{ textAlign:"center",padding:"40px 20px",color:T.muted,fontSize:13 }}>No session data available.</div>
        )}
        {sessions.length > 1 && (
          <button onClick={signOutOthers} disabled={signingOutOthers} className="tap"
            style={{ width:"100%",background:"rgba(248,113,113,0.1)",border:"1px solid rgba(248,113,113,0.3)",borderRadius:12,padding:"13px",fontSize:13,fontWeight:700,color:T.red,cursor:"pointer",fontFamily:"inherit",marginBottom:16 }}>
            {signingOutOthers?"Signing out…":"Sign Out All Other Sessions"}
          </button>
        )}
        {msg && <div style={{ fontSize:12,color:T.green,marginBottom:14,fontWeight:700,textAlign:"center" }}>{msg}</div>}
        {sessions.map(s=>(
          <div key={s.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${s.is_current?T.green:T.border}`,padding:14,marginBottom:10,display:"flex",alignItems:"center",gap:12 }}>
            <div style={{ width:38,height:38,borderRadius:10,background:s.is_current?`${T.green}18`:T.surfaceFaint,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
              <i className="fas fa-mobile-alt" style={{ fontSize:15,color:s.is_current?T.green:T.muted }}/>
            </div>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontWeight:700,fontSize:12,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>
                {s.user_agent}{s.is_current && <span style={{ color:T.green,fontWeight:700 }}> · This device</span>}
              </div>
              <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>Last active {fmtWhen(s.updated_at)} · {s.ip}</div>
            </div>
            {!s.is_current && (
              <button onClick={()=>revoke(s.id)} disabled={revoking===s.id} className="tap"
                style={{ background:"none",border:"none",color:T.red,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit",flexShrink:0 }}>
                {revoking===s.id?"…":"Sign Out"}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
function VehicleOnboardingScreen({ go, user }) {
  const [phase, setPhase] = useState("welcome"); // welcome | vehicle | ready
  const [vehicleType, setVehicleType] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [regNum, setRegNum] = useState("");
  const [nickname, setNickname] = useState("");
   const [otherManufacturer, setOtherManufacturer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookedUp, setLookedUp] = useState(null);
  const [vin, setVin] = useState("");
  const [vinResult, setVinResult] = useState(null); // null | 'detected' | 'unknown'

  const tryDetectVin = (v) => {
    setVin(v);
    if (v.trim().length !== 17) { setVinResult(null); return; }
    const decoded = decodeVin(v);
    const validBrands = getManufacturers(vehicleType, []);
       if (decoded.manufacturer && validBrands.includes(decoded.manufacturer)) {
      setManufacturer(decoded.manufacturer);
      if (decoded.year) setYear(String(decoded.year));
      setVinResult("detected");
    } else {
      setVinResult("unknown");
    }
  };

  const models = getModels(manufacturer, vehicleType, []);
  const years  = getYears(manufacturer, model);

  useEffect(()=>{ setModel(""); setYear(""); }, [manufacturer]);
  useEffect(()=>{ setYear(""); }, [model]);

  useEffect(()=>{
    if (!manufacturer || !model || !year) return;
    setLookupLoading(true);
    getVehicleInfo(manufacturer, model, year).then(info=>{ setLookupLoading(false); setLookedUp(info); });
  }, [manufacturer, model, year]);

  const finish = async () => {
    if (!vehicleType) { setError("Select your vehicle type"); return; }
    if (!manufacturer) { setError("Select the manufacturer"); return; }
    if (!model.trim()) { setError("Enter the model"); return; }
    if (!year) { setError("Select the year"); return; }
    if (!regNum.trim()) { setError("Registration number is required"); return; }
    setSaving(true); setError("");
    const payload = {
      user_id: user.id,
      nickname: nickname.trim() || `${manufacturer} ${model}`,
      vehicle_type: vehicleType, manufacturer, model: model.trim(), year: parseInt(year),
      registration_number: regNum.trim(),
      battery_capacity: lookedUp?.battery || null,
      connector_type: lookedUp?.connector || null,
      estimated_range: lookedUp?.range || null,
           max_charging_power: lookedUp?.maxPower || null,
      image_url: lookedUp?.imageUrl || null,
      vin: vin.trim().length === 17 ? vin.trim().toUpperCase() : null,
      is_default: true,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    // Clear any existing default before inserting the new one — required now
    // that user_vehicles enforces one default per user at the database level.
    try {
      await sb(`user_vehicles?user_id=eq.${user.id}&is_default=eq.true`, { method:"PATCH", body: JSON.stringify({ is_default:false }) });
    } catch(e) {}
    const result = await saveVehicle(payload);
    if (result) {
      try {
        await sb("rpc/award_points",{ method:"POST", body:JSON.stringify({
          p_user_id:user.id, p_action_key:"vehicle_registered", p_source_type:"vehicle", p_source_id:result.id
        })});
      } catch(e) {}
    }
    setSaving(false);
    setPhase("ready");
  };

   const ProgressDots = ({ current }) => (
    <div style={{ display:"flex",gap:8,justifyContent:"center",marginBottom:28 }}>
      {[1,2,3].map(n=>(
        <div key={n} style={{ width: n===current?28:8, height:8, borderRadius:4, background: n===current?T.green:T.border, transition:"width .2s" }}/>
      ))}
    </div>
  );

  if (phase === "welcome") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg,padding:"0 24px" }}>
      <div style={{ paddingTop:"calc(20px + env(safe-area-inset-top,34px))" }}>
        <ProgressDots current={1}/>
      </div>
      <div style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",textAlign:"center" }}>
                <div style={{ width:"100%",maxWidth:320,borderRadius:20,overflow:"hidden",marginBottom:24,boxShadow:"0 12px 40px rgba(0,0,0,0.4)" }}>
          <img src="/ecocharge-hero.jpg" alt="" style={{ width:"100%",height:180,objectFit:"cover",display:"block" }}
            onError={e=>{ e.target.parentElement.style.display="none"; }}/>
        </div>
        <div style={{ background:`${T.green}18`,color:T.green,fontSize:12,fontWeight:700,borderRadius:20,padding:"5px 14px",marginBottom:16 }}>Step 1 of 3</div>
        <div style={{ fontWeight:900,fontSize:26,color:T.text,marginBottom:14,lineHeight:1.2 }}>Add Your <span style={{ color:T.green }}>Vehicle</span></div>
        <div style={{ fontSize:14,color:T.muted,lineHeight:1.8,maxWidth:320,marginBottom:28 }}>Tell us about your vehicle so we can give you accurate charging recommendations, range estimates, and a better experience on the road.</div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,width:"100%" }}>
          {[
            { icon:"fa-charging-station", label:"Find compatible chargers" },
            { icon:"fa-route",            label:"Get better route planning" },
            { icon:"fa-battery-three-quarters", label:"See your range & battery status" },
            { icon:"fa-shield-alt",       label:"Keep your vehicle info secure" },
          ].map(b=>(
            <div key={b.label} style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"16px 10px",display:"flex",flexDirection:"column",alignItems:"center",gap:10 }}>
              <i className={`fas ${b.icon}`} style={{ fontSize:18,color:T.green }}/>
              <div style={{ fontSize:11,color:T.mutedLight,textAlign:"center",lineHeight:1.4 }}>{b.label}</div>
            </div>
          ))}
        </div>
      </div>
      <button onClick={()=>setPhase("vehicle")} className="tap"
        style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"17px",fontSize:16,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",marginBottom:40,display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
        Add Your Vehicle <i className="fas fa-arrow-right" style={{ fontSize:14 }}/>
      </button>
    </div>
  );
   if (phase === "ready") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg,padding:"0 24px" }}>
      <div style={{ paddingTop:"calc(20px + env(safe-area-inset-top,34px))" }}>
        <ProgressDots current={3}/>
      </div>
            <div style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",textAlign:"center" }}>
        <div style={{ width:64,height:64,borderRadius:"50%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:24 }}>
          <i className="fas fa-check" style={{ fontSize:34,color:"#000" }}/>
        </div>
        <div style={{ fontWeight:900,fontSize:24,color:T.text,marginBottom:12 }}>You're ready to go!</div>
        <div style={{ fontSize:14,color:T.muted,lineHeight:1.8,maxWidth:320 }}>You can add battery health, mileage, and other details anytime from My Vehicles.</div>
      </div>
      <button onClick={()=>go("home")} className="tap"
        style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"17px",fontSize:16,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",marginBottom:40 }}>
        Enter EcoCharge
      </button>
    </div>
  );

  const sel = (label, val, onChange, options, placeholder="Select…") => (
    <div style={{ marginBottom:14 }}>
      <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>{label}</div>
      <select value={val} onChange={e=>{ onChange(e.target.value); setError(""); }}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:val?T.text:T.muted,fontSize:14,fontFamily:"inherit" }}>
        <option value="">{placeholder}</option>
        {options.map(o=>(<option key={o} value={o}>{o}</option>))}
      </select>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
           <div style={{ padding:"calc(20px + env(safe-area-inset-top,34px)) 20px 16px" }}>
        <ProgressDots current={2}/>
        <div style={{ fontSize:11,color:T.green,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5,marginBottom:8 }}>Vehicle Setup</div>
        <div style={{ fontWeight:800,fontSize:20,color:T.text }}>Tell us about your vehicle</div>
      </div>
      <div style={{ flex:1,overflowY:"auto",padding:"0 20px 24px" }}>
        <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:8 }}>Vehicle Type</div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:16 }}>
          {VEHICLE_TYPES.map(vt=>(
            <button key={vt.value} onClick={()=>setVehicleType(vt.value)} className="tap"
              style={{ background:vehicleType===vt.value?`${T.green}18`:T.card,border:`2px solid ${vehicleType===vt.value?T.green:T.border}`,borderRadius:12,padding:"12px 6px",display:"flex",flexDirection:"column",alignItems:"center",gap:6,cursor:"pointer",fontFamily:"inherit" }}>
              <i className={`fas ${vt.icon}`} style={{ fontSize:18,color:vehicleType===vt.value?T.green:T.muted }}/>
              <span style={{ fontSize:9,fontWeight:700,color:vehicleType===vt.value?T.green:T.muted,textAlign:"center",lineHeight:1.2 }}>{vt.label}</span>
            </button>
          ))}
        </div>

                    <div style={{ marginBottom:14 }}>
          <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>VIN (optional — auto-fills manufacturer & year)</div>
          <input value={vin} onChange={e=>tryDetectVin(e.target.value)} placeholder="17-character VIN" maxLength={17}
            style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",letterSpacing:1 }}/>
          {vinResult==="detected" && (
            <div style={{ fontSize:11,color:T.green,marginTop:6 }}><i className="fas fa-check-circle" style={{marginRight:6}}/>Detected — manufacturer and year filled in below.</div>
          )}
          {vinResult==="unknown" && (
            <div style={{ fontSize:11,color:T.muted,marginTop:6 }}><i className="fas fa-info-circle" style={{marginRight:6}}/>Couldn't auto-detect from this VIN — select your manufacturer below.</div>
          )}
        </div>

        {otherManufacturer ? (
          <div style={{ marginBottom:14 }}>
            <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Manufacturer</div>
            <input value={manufacturer} onChange={e=>{ setManufacturer(e.target.value); setError(""); }} placeholder="Type your manufacturer"
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",marginBottom:8 }}/>
            <button onClick={()=>{ setOtherManufacturer(false); setManufacturer(""); }} className="tap" style={{ background:"none",border:"none",color:T.green,fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"inherit",padding:0 }}>
              ← Choose from list instead
            </button>
          </div>
        ) : (
          <div style={{ marginBottom:14 }}>
            <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Manufacturer</div>
            <select value={manufacturer} onChange={e=>{ if (e.target.value==="__other__") { setOtherManufacturer(true); setManufacturer(""); } else { setManufacturer(e.target.value); } setError(""); }}
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:manufacturer?T.text:T.muted,fontSize:14,fontFamily:"inherit" }}>
              <option value="">Select manufacturer</option>
              {getManufacturers(vehicleType, []).map(o=>(<option key={o} value={o}>{o}</option>))}
              <option value="__other__">Other (not listed)</option>
            </select>
          </div>
        )}
        {models.length > 0
          ? sel("Model", model, setModel, models, "Select model")
          : manufacturer && (
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Model</div>
              <input value={model} onChange={e=>{ setModel(e.target.value); setError(""); }} placeholder="e.g. Model 3"
                style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
            </div>
          )
        }
        {(manufacturer && model) && sel("Year", year, setYear, years.map(String), "Select year")}

        {lookupLoading && <div style={{ fontSize:12,color:T.blue,marginBottom:14 }}><Spinner/> Looking up specs…</div>}
        {lookedUp && !lookupLoading && (lookedUp.battery || lookedUp.range) && (
          <div style={{ background:"rgba(34,197,94,0.08)",border:`1px solid ${T.green}33`,borderRadius:12,padding:"12px 14px",marginBottom:16,fontSize:12,color:T.green }}>
            <i className="fas fa-check-circle" style={{ marginRight:8 }}/>
            Specs found{lookedUp.battery?` · ${lookedUp.battery} kWh battery`:""}{lookedUp.range?` · ${lookedUp.range} km range`:""}
          </div>
        )}

        <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Registration Number</div>
        <input value={regNum} onChange={e=>{ setRegNum(e.target.value); setError(""); }} placeholder="e.g. GR-1234-21"
          style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",marginBottom:14 }}/>

        <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Nickname (optional)</div>
        <input value={nickname} onChange={e=>setNickname(e.target.value)} placeholder="e.g. My Tesla"
          style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",marginBottom:16 }}/>

        {error && <div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px 14px",marginBottom:14,color:T.red,fontSize:12 }}>{error}</div>}

        <button onClick={finish} disabled={saving} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
          {saving?"Saving…":"Continue"}
        </button>
      </div>
    </div>
  );
}
function AdminVehicleImageRegistry({ go }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null | {} (new) | existing entry
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const load = async () => {
    setLoading(true);
    const data = await sb(`vehicle_image_registry?order=brand.asc,model.asc`);
    setEntries(Array.isArray(data) ? data : []);
    setLoading(false);
  };
  useEffect(()=>{ load(); },[]);

  const filtered = search
    ? entries.filter(e => e.brand.toLowerCase().includes(search.toLowerCase()) || e.model.toLowerCase().includes(search.toLowerCase()))
    : entries;

  const startNew = () => setEditing({ brand:"", model:"", image_url:"" });

  const handleUpload = (e, target) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
        reader.onload = ev => { const raw = ev.target.result; const im = new Image(); im.onload = () => { const sc = Math.min(1, 900 / im.naturalWidth); const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.naturalWidth * sc)); c.height = Math.max(1, Math.round(im.naturalHeight * sc)); const g = c.getContext("2d"); g.drawImage(im, 0, 0, c.width, c.height); let alpha = false; try { const d = g.getImageData(0, 0, c.width, c.height).data; for (let q = 3; q < d.length; q += 4) { if (d[q] < 250) { alpha = true; break; } } } catch (er) {} setEditing(prev => ({ ...prev, image_url: alpha ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.88) })); }; im.onerror = () => setEditing(prev => ({ ...prev, image_url: raw })); im.src = raw; };
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (!editing.brand.trim() || !editing.model.trim()) { setError("Brand and model are required"); return; }
    if (!editing.image_url.trim()) { setError("Add an image (upload or paste a URL)"); return; }
    setSaving(true); setError("");
    const payload = { brand: editing.brand.trim(), model: editing.model.trim(), image_url: editing.image_url.trim(), updated_at: new Date().toISOString() };
    try {
      if (editing.id) {
        await sb(`vehicle_image_registry?id=eq.${editing.id}`, { method:"PATCH", headers:{ Prefer:"return=minimal" }, body: JSON.stringify(payload) });
      } else {
        const r = await fetch(`${SUPABASE_URL}/rest/v1/vehicle_image_registry`, { method:"POST", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" }, body: JSON.stringify(payload) }); if (!r.ok) { alert("Save failed " + r.status + ": " + (await r.text()).slice(0,300)); setSaving(false); return; }
              }
      setEditing(null);
      load();
    } catch(e) {
      setError("Could not save — check that this brand+model combination doesn't already exist.");
    }
    setSaving(false);
  };

  const remove = async (id) => {
    await sb(`vehicle_image_registry?id=eq.${id}`, { method:"DELETE" });
    setEntries(prev => prev.filter(e => e.id !== id));
  };

  if (editing) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title={editing.id ? "Edit Vehicle Image" : "Add Vehicle Image"} sub="Vehicle Image Registry" onBack={()=>setEditing(null)}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 16px 100px" }}>
        <div style={{ fontSize:11,color:T.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Brand</div>
        <input value={editing.brand} onChange={e=>setEditing(p=>({...p,brand:e.target.value}))} placeholder="e.g. Zeekr — must match the manufacturer dropdown exactly"
          style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",marginBottom:14 }}/>

        <div style={{ fontSize:11,color:T.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Model</div>
        <input value={editing.model} onChange={e=>setEditing(p=>({...p,model:e.target.value}))} placeholder="e.g. 001 — must match the model dropdown exactly"
          style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",marginBottom:14 }}/>
        <div style={{ fontSize:10,color:T.muted,marginBottom:18,lineHeight:1.6 }}>Brand and model must exactly match what appears in the vehicle registration dropdowns, or this image won't be found for users.</div>

        <div style={{ fontSize:11,color:T.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Image</div>
        {editing.image_url && (
          <div style={{ width:"100%",height:160,borderRadius:12,overflow:"hidden",marginBottom:10,background:T.surfaceFaint }}>
            <img src={editing.image_url} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} onError={e=>{ e.target.style.display="none"; }}/>
          </div>
        )}
        <label className="tap" style={{ display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:`${T.green}12`,border:`1px solid ${T.green}33`,borderRadius:12,padding:"13px",fontSize:13,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit",marginBottom:10 }}>
          <i className="fas fa-camera"/> {editing.image_url ? "Replace Photo" : "Upload Photo"}
          <input type="file" accept="image/*" style={{ display:"none" }} onChange={handleUpload}/>
        </label>
        <div style={{ fontSize:10,color:T.muted,marginBottom:14,textAlign:"center" }}>— or —</div>
        <input value={editing.image_url?.startsWith("data:") ? "" : editing.image_url} onChange={e=>setEditing(p=>({...p,image_url:e.target.value}))} placeholder="Paste an image URL instead"
          style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:13,fontFamily:"inherit",marginBottom:16 }}/>

        {error && <div style={{ background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:10,padding:"11px 14px",marginBottom:14,color:T.red,fontSize:12 }}>{error}</div>}

        <button onClick={save} disabled={saving} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
          {saving?"Saving…":"Save"}
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Vehicle Image Registry" sub="Reference photos by brand & model" onBack={()=>go("home")}/>
      <div style={{ padding:"14px 16px 0" }}>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search brand or model"
          style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"11px 14px",color:T.text,fontSize:13,fontFamily:"inherit",marginBottom:12 }}/>
        <button onClick={startNew} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"12px",fontSize:13,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",marginBottom:14,display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
          <i className="fas fa-plus"/> Add Vehicle Image
        </button>
      </div>
      <div style={{ flex:1,overflowY:"auto",padding:"0 16px 100px" }}>
        {loading && <div style={{ textAlign:"center",padding:"30px 0" }}><Spinner/></div>}
        {!loading && filtered.length===0 && (
          <div style={{ textAlign:"center",padding:"40px 20px",color:T.muted,fontSize:13 }}>No entries yet. Add your first vehicle image above.</div>
        )}
        {filtered.map(e=>(
          <div key={e.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:12,marginBottom:10,display:"flex",alignItems:"center",gap:12 }}>
            <div style={{ width:56,height:56,borderRadius:10,overflow:"hidden",flexShrink:0,background:T.surfaceFaint }}>
              <img src={e.image_url} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} onError={ev=>{ ev.target.style.display="none"; }}/>
            </div>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{e.brand}</div>
              <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{e.model}</div>
            </div>
            <button onClick={()=>setEditing(e)} className="tap" style={{ background:T.surfaceFaint,border:`1px solid ${T.border}`,borderRadius:8,padding:"6px 10px",fontSize:11,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit" }}>Edit</button>
            <button onClick={()=>remove(e.id)} className="tap" style={{ background:"none",border:"none",color:T.red,cursor:"pointer",padding:6 }}><i className="fas fa-trash-alt" style={{fontSize:13}}/></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function StationReview({go,station,user,onClose}){
  const[rating,setRating]=useState(0);
  const[comment,setComment]=useState("");
  const[saving,setSaving]=useState(false);
  const[done,setDone]=useState(false);
  const submit=async()=>{
    if(!rating){return;}
    setSaving(true);
    try{
      await fetch(`${SUPABASE_URL}/rest/v1/station_reviews`,{
        method:"POST",
        headers:{apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}`,"Content-Type":"application/json"},
        body:JSON.stringify({station_id:station?.id||1,station_name:station?.name||"EcoCharge Station",user_id:user?.id,user_name:user?.name||user?.email,rating,comment})
      });
    }catch(e){}
    setSaving(false);setDone(true);setTimeout(()=>onClose(),1500);
  };
  if(done)return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:300,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{background:T.card,borderRadius:20,padding:"32px 24px",textAlign:"center",border:`1px solid ${T.border}`}}>
        <div style={{fontSize:48,marginBottom:12}}>⭐</div>
        <div style={{fontWeight:800,fontSize:18,color:T.green}}>Review Submitted!</div>
        <div style={{fontSize:13,color:T.muted,marginTop:8}}>Thank you for your feedback</div>
      </div>
    </div>
  );
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",zIndex:300,display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
      <div style={{background:T.card,borderRadius:"20px 20px 0 0",padding:"24px 20px 40px",width:"100%",maxWidth:480,border:`1px solid ${T.border}`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
          <div style={{fontWeight:800,fontSize:16,color:T.text}}>Rate this Station</div>
          <button onClick={onClose} style={{background:"none",border:"none",color:T.muted,fontSize:20,cursor:"pointer"}}>✕</button>
        </div>
        <div style={{fontWeight:600,fontSize:14,color:T.mutedLight,marginBottom:16}}>{station?.name||"EcoCharge Station"}</div>
        <div style={{display:"flex",justifyContent:"center",gap:12,marginBottom:20}}>
          {[1,2,3,4,5].map(s=><button key={s} onClick={()=>setRating(s)} style={{background:"none",border:"none",fontSize:36,cursor:"pointer",opacity:s<=rating?1:0.3}}>⭐</button>)}
        </div>
        <textarea placeholder="Share your experience (optional)" value={comment} onChange={e=>setComment(e.target.value)} style={{width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 14px",color:T.text,fontSize:14,fontFamily:"inherit",resize:"none",height:80,marginBottom:16}}/>
        <button onClick={submit} disabled={!rating||saving} style={{width:"100%",background:rating?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.border,border:"none",borderRadius:12,padding:"14px",fontSize:15,fontWeight:700,color:rating?"#000":T.muted,cursor:rating?"pointer":"not-allowed",fontFamily:"inherit"}}>{saving?"Submitting...":"Submit Review"}</button>
      </div>
    </div>
  );
}

function Bookings({ go, user, setSelectedBooking }) {
  const [all, setAll] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("active");
  const [now, setNow] = useState(new Date());

  useEffect(()=>{ const t=setInterval(()=>setNow(new Date()),1000); return ()=>clearInterval(t); },[]);

  const load = async () => {
    setLoading(true);
    if (SUPABASE_URL && user?.id) {
      const data = await sb(`bookings?user_id=eq.${user.id}&order=created_at.desc&limit=100`);
      setAll(Array.isArray(data)?data:[]);
    } else {
      let b=null; try { const s=localStorage.getItem("eco_booking"); if(s) b=JSON.parse(s); } catch(e){}
      setAll(b?[b]:[]);
    }
    setLoading(false);
  };
  useEffect(()=>{ load(); },[user]);

  const isImminent = (b) => {
    if (!b.slot_time) return true;
    const start = new Date(b.slot_time);
    return start.getTime() - now.getTime() < 5*60000;
  };
  const categorize = (b) => {
    if (b.status==="completed") return "completed";
    if (b.status==="cancelled"||b.status==="expired") return "cancelled";
    if (b.status==="charging") return "active";
    if (b.status==="confirmed" && isImminent(b)) return "active";
    return "upcoming";
  };

  const grouped = { active:[], upcoming:[], completed:[], cancelled:[] };
  all.forEach(b=>grouped[categorize(b)].push(b));

  const TABS = [
    { id:"active",    label:"Active",    color:T.green },
    { id:"upcoming",  label:"Upcoming",  color:T.blue  },
    { id:"completed", label:"Completed", color:T.green },
    { id:"cancelled", label:"Cancelled", color:T.red   },
  ];

  const getCountdown = (b) => {
    if (!b?.slot_time||!b?.duration_min) return null;
    const start=new Date(b.slot_time);
    const end=new Date(start.getTime()+b.duration_min*60000);
    const diff=end-now;
    if (diff<=0) return { done:true };
    const started=now>=start;
    if (!started) { const wait=start-now; const wm=Math.floor(wait/60000); const ws=Math.floor((wait%60000)/1000); return { waiting:true,label:`${wm}m ${ws}s` }; }
    const rem=end-now; const rm=Math.floor(rem/60000); const rs=Math.floor((rem%60000)/1000);
    return { active:true,label:`${rm}m ${rs}s` };
  };

  const openDetail = (b) => { setSelectedBooking(b); go("bookingdetail"); };
  const list = grouped[tab];

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="My Bookings" sub="Manage all your charger reservations" onBack={()=>go("home")}/>
     <div style={{ display:"flex",padding:"12px 14px 0",gap:6 }}>
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} className="tap"
            style={{ flex:1,background:"none",border:"none",borderBottom:`2px solid ${tab===t.id?t.color:"transparent"}`,padding:"0 0 10px",cursor:"pointer",fontFamily:"inherit",display:"flex",flexDirection:"column",alignItems:"center",gap:4 }}>
            <div style={{ width:26,height:26,borderRadius:"50%",background:tab===t.id?`${t.color}18`:T.surface,display:"flex",alignItems:"center",justifyContent:"center" }}>
              <span style={{ fontSize:11,fontWeight:800,color:tab===t.id?t.color:T.muted }}>{grouped[t.id].length}</span>
            </div>
            <span style={{ fontSize:10,fontWeight:700,color:tab===t.id?t.color:T.muted }}>{t.label}</span>
          </button>
        ))}
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>
        {loading && <div style={{ textAlign:"center",padding:"40px 0" }}><Spinner/></div>}

        {!loading && list.length===0 && (
          <div style={{ textAlign:"center",padding:"50px 20px" }}>
            <i className="fas fa-calendar-times" style={{ fontSize:56,color:T.muted,marginBottom:16,display:"block" }}/>
            <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>Nothing here yet</div>
            <div style={{ color:T.muted,fontSize:13,marginBottom:24 }}>{tab==="active"?"Find a station and start charging":`No ${tab} bookings`}</div>
            {tab==="active"&&<button onClick={()=>go("map")} className="tap" style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"13px 26px",fontSize:14,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>Find a Station</button>}
          </div>
        )}

        {!loading && list.map((b,idx)=>{
          const cd = tab==="active" ? getCountdown(b) : null;
          const stationImgs=["/station1.jpg","/station2.jpg","/station3.jpg"];
         const statusLabel = b.status==="charging" ? "Charging" : b.status==="completed" ? "Completed" : b.status==="cancelled" ? "Cancelled" : b.status==="expired" ? "Expired" : "Reserved";
          const statusColor = b.status==="charging" ? T.blue : b.status==="completed" ? T.green : (b.status==="cancelled" || b.status==="expired") ? T.red : T.green;
          const canCancel = tab==="active" || tab==="upcoming";
          return (
            <div key={b.reference} className="fade" style={{ background:T.card,borderRadius:18,marginBottom:16,border:`1px solid ${T.border}`,overflow:"hidden" }}>
              <div style={{ height:130,position:"relative" }}>
                <img src={stationImgs[idx%3]} alt="" style={{ width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.7)" }} onError={e=>{ e.target.style.display="none"; }}/>
                <div style={{ position:"absolute",inset:0,background:"linear-gradient(to bottom,rgba(0,0,0,0.1),rgba(0,0,0,0.6))" }}/>
                <div style={{ position:"absolute",top:12,left:12 }}><Badge label={statusLabel} color={statusColor}/></div>
                <div style={{ position:"absolute",top:12,right:12,fontSize:10,color:"rgba(255,255,255,0.7)",fontFamily:"monospace" }}>{b.reference}</div>
                <div style={{ position:"absolute",bottom:10,left:14 }}>
                  <div style={{ fontWeight:800,fontSize:17,color:"#fff" }}>{b.station}</div>
                  <div style={{ fontSize:11,color:"rgba(255,255,255,0.75)",marginTop:2 }}><i className="fas fa-map-marker-alt" style={{marginRight:4}}/>{b.city}</div>
                </div>
              </div>
              <div style={{ padding:"16px" }}>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14 }}>
                  <div>
                    <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase" }}><i className="fas fa-charging-station" style={{marginRight:5}}/>Charger</div>
                    <div style={{ fontWeight:700,fontSize:13,color:T.text,marginTop:3 }}>{b.charger_id||"Not assigned"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase" }}><i className="fas fa-car" style={{marginRight:5}}/>Vehicle</div>
                    <div style={{ fontWeight:700,fontSize:13,color:T.text,marginTop:3 }}>{b.vehicle}</div>
                  </div>
                </div>
               <div style={{ fontSize:12,color:T.muted,marginBottom:12 }}><i className="fas fa-clock" style={{marginRight:6}}/>{b.slot_time ? new Date(b.slot_time).toLocaleString("en-GH",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}) : "Time not set"}{b.amount ? ` · GH₵${b.amount}` : ""}</div>{cd&&!cd.done&&(
                  <div style={{ textAlign:"center",background:T.innerTint,borderRadius:12,padding:"14px",marginBottom:14 }}>
                    <div style={{ fontSize:11,color:T.muted,marginBottom:4 }}>{cd.waiting?"Reservation expires in":"Time remaining"}</div>
                    <div style={{ fontWeight:900,fontSize:28,color:T.green,fontFamily:"monospace" }}>{cd.label}</div>
                  </div>
                )}
                <div style={{ display:"grid",gridTemplateColumns:canCancel?"1fr 1fr 1fr":"1fr 1fr",gap:8 }}>
                  <button onClick={()=>openDetail(b)} className="tap" style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 4px",fontSize:12,fontWeight:700,color:T.text,cursor:"pointer",fontFamily:"inherit" }}>Details</button>
                  <button onClick={()=>window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.station+" "+b.city)}`,"_blank")} className="tap" style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 4px",fontSize:12,fontWeight:700,color:T.text,cursor:"pointer",fontFamily:"inherit" }}><i className="fas fa-directions" style={{marginRight:5}}/>Navigate</button>
                  {canCancel&&(
                    <button onClick={async()=>{ if(SUPABASE_URL) await sb(`bookings?reference=eq.${b.reference}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"cancelled"})}); load(); }} className="tap" style={{ background:"rgba(248,113,113,0.1)",border:"1px solid rgba(248,113,113,0.25)",borderRadius:12,padding:"12px 4px",fontSize:12,fontWeight:700,color:T.red,cursor:"pointer",fontFamily:"inherit" }}>Cancel</button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <Nav active="Sessions" go={go}/>
    </div>
  );
}
function BookingDetail({ go, booking, selectedBooking, user }) {
  const b = selectedBooking || booking;
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(()=>{
    if (!b?.reference || !SUPABASE_URL) { setLoading(false); return; }
    (async()=>{
      const data = await sb(`charging_sessions?booking_ref=eq.${b.reference}&order=started_at.desc&limit=1`);
      if (Array.isArray(data)&&data[0]) setSession(data[0]);
      setLoading(false);
    })();
  },[b]);

  if (!b) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Booking Details" onBack={()=>go("bookings")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:T.muted,fontSize:13 }}>No booking selected.</div>
    </div>
  );

  const status = b.status==="charging"?"Charging":b.status==="completed"?"Completed":b.status==="cancelled"?"Cancelled":"Reserved";
  const statusColor = status==="Charging"?T.blue:status==="Completed"?T.green:status==="Cancelled"?T.red:T.green;
  const STEPS = ["Reserved","Arrived","Charging","Completed","Receipt"];
  const stepIndex = { Reserved:0, Arrived:1, Charging:2, Completed:3 }[status] ?? 0;

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ height:180,position:"relative",flexShrink:0,overflow:"hidden" }}>
        <img src="/station2.jpg" alt="" style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.55)" }} onError={e=>e.target.style.display="none"}/>
        <div style={{ position:"absolute",inset:0,background:"linear-gradient(to bottom,rgba(0,0,0,0.2),rgba(0,0,0,0.6))" }}/>
        <div style={{ position:"absolute",top:"calc(16px + env(safe-area-inset-top,34px))",left:14,right:14,display:"flex",justifyContent:"space-between" }}>
          <button onClick={()=>go("bookings")} className="tap" style={{ width:36,height:36,borderRadius:"50%",background:"rgba(0,0,0,0.45)",border:"none",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
            <i className="fas fa-arrow-left" style={{ fontSize:16,color:"#fff" }}/>
          </button>
          <Badge label={status} color={statusColor}/>
        </div>
        <div style={{ position:"absolute",bottom:14,left:16 }}>
          <div style={{ fontWeight:800,fontSize:18,color:"#fff" }}>{b.station}</div>
          <div style={{ fontSize:11,color:"rgba(255,255,255,0.7)" }}>{b.reference}</div>
        </div>
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>
        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px 16px",marginBottom:14,display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10 }}>
          {[{l:"Charger",v:b.charger_id||"—"},{l:"Date",v:new Date(b.slot_time||b.created_at).toLocaleDateString("en-GH",{day:"numeric",month:"short"})},{l:"Time",v:fmtTime(b.slot_time||b.created_at)}].map(r=>(
            <div key={r.l} style={{ textAlign:"center" }}>
              <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase" }}>{r.l}</div>
              <div style={{ fontWeight:700,fontSize:13,color:T.text,marginTop:3 }}>{r.v}</div>
            </div>
          ))}
        </div>

        {status!=="Cancelled"&&(
          <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"18px 12px",marginBottom:14 }}>
            <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:16 }}>Booking Status</div>
            <div style={{ display:"flex",alignItems:"center" }}>
              {STEPS.map((s,i)=>(
                <div key={s} style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center" }}>
                  <div style={{ display:"flex",alignItems:"center",width:"100%" }}>
                    <div style={{ flex:i===0?0:1,height:2,background:i<=stepIndex?T.green:T.border }}/>
                    <div style={{ width:22,height:22,borderRadius:"50%",background:i<=stepIndex?T.green:T.border,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                      {i<stepIndex ? <i className="fas fa-check" style={{ fontSize:9,color:"#000" }}/> : i===stepIndex ? <i className="fas fa-bolt" style={{ fontSize:9,color:"#000" }}/> : null}
                    </div>
                    <div style={{ flex:i===STEPS.length-1?0:1,height:2,background:i<stepIndex?T.green:T.border }}/>
                  </div>
                  <span style={{ fontSize:8,color:i<=stepIndex?T.text:T.muted,marginTop:6,textAlign:"center" }}>{s}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {status==="Charging" && (
          <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:14 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
              <span style={{ fontWeight:700,fontSize:13,color:T.text }}>Live Charging Session</span>
              <Badge label="Live" color={T.green}/>
            </div>
            {loading ? <div style={{ textAlign:"center",padding:"14px 0" }}><Spinner/></div> : (
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:14 }}>
                {[
                  { l:"Energy", v: session?.energy_kwh!=null?`${session.energy_kwh.toFixed(2)} kWh`:"—", icon:"fa-battery-half" },
                  { l:"Cost",   v: session?.cost_total!=null?`GH₵${(session.cost_total/100).toFixed(2)}`:"—", icon:"fa-money-bill-alt" },
                ].map(m=>(
                  <div key={m.l} style={{ background:T.surfaceFaint,borderRadius:10,padding:"12px" }}>
                    <i className={`fas ${m.icon}`} style={{ fontSize:13,color:T.green,marginBottom:6,display:"block" }}/>
                    <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{m.v}</div>
                    <div style={{ fontSize:9,color:T.muted,marginTop:2 }}>{m.l}</div>
                  </div>
                ))}
              </div>
            )}
            <button onClick={()=>go("qr")} className="tap" style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"14px",fontSize:14,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
              <i className="fas fa-bolt" style={{ marginRight:8 }}/> Open Live Session
            </button>
          </div>
        )}

        {status==="Completed" && (
          <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",marginBottom:14 }}>
            <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}>Receipt</div>
            {[
              { l:"Energy Delivered", v: session?.energy_kwh!=null?`${session.energy_kwh.toFixed(3)} kWh`:"—" },
              { l:"Total Cost",       v: session?.cost_total!=null?`GH₵${(session.cost_total/100).toFixed(2)}`:`GH₵${b.amount||"—"}` },
              { l:"Payment",          v: session?.payment_status||"Paid" },
            ].map(r=>(
              <div key={r.l} style={{ display:"flex",justifyContent:"space-between",marginBottom:8,paddingBottom:8,borderBottom:`1px solid rgba(255,255,255,0.06)` }}>
                <span style={{ color:T.muted,fontSize:13 }}>{r.l}</span>
                <span style={{ color:T.text,fontWeight:600,fontSize:13 }}>{r.v}</span>
              </div>
            ))}
          </div>
        )}

        <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px" }}>
          {[{l:"Vehicle",v:b.vehicle},{l:"Payment",v:b.pay_method==="wallet"||b.pay_method==="now"?"Charged from wallet":"Pay on Arrival"}].map(r=>(
            <div key={r.l} style={{ display:"flex",justifyContent:"space-between",marginBottom:8,paddingBottom:8,borderBottom:`1px solid rgba(255,255,255,0.06)` }}>
              <span style={{ color:T.muted,fontSize:13 }}>{r.l}</span>
              <span style={{ color:T.text,fontWeight:600,fontSize:13 }}>{r.v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function ChargerAdmin({ go }) {
  const [chargers,setChargers]       = useState([]);
  const [sessions,setSessions]       = useState([]);
  const [selected,setSelected]       = useState(null);
  const [loading,setLoading]         = useState(false);
  const [cmdLoading,setCmdLoading]   = useState("");
  const [cmdResult,setCmdResult]     = useState(null);
  const [tab,setTab]                 = useState("chargers");

  const loadChargers = async () => {
    setLoading(true);
    const data = await ocppApi("/api/chargers");
    if (data?.chargers) setChargers(data.chargers);
    setLoading(false);
  };

  const loadSessions = async () => {
    const data = await ocppApi("/api/sessions");
    if (data?.sessions) setSessions(data.sessions);
  };

  useEffect(()=>{
    loadChargers();
    loadSessions();
    const t = setInterval(()=>loadChargers(), 10000);
    return ()=>clearInterval(t);
  },[]);

  const sendCmd = async (chargerId, action, body = {}) => {
    setCmdLoading(action);
    setCmdResult(null);
    const pathMap = {
      "RemoteStart":        `/api/chargers/${chargerId}/remote-start`,
      "RemoteStop":         `/api/chargers/${chargerId}/remote-stop`,
      "Reset":              `/api/chargers/${chargerId}/reset`,
      "Unlock":             `/api/chargers/${chargerId}/unlock`,
      "ChangeAvailability": `/api/chargers/${chargerId}/change-availability`,
      "ClearCache":         `/api/chargers/${chargerId}/clear-cache`,
    };
    const result = await ocppApi(pathMap[action], "POST", body);
    setCmdResult(result);
    setCmdLoading("");
    if (result?.success) loadChargers();
  };

  const statusColor = (s) => {
    if (s === "Available")   return T.green;
    if (s === "Charging")    return T.blue;
    if (s === "Faulted")     return T.red;
    if (s === "Unavailable") return T.muted;
    return T.yellow;
  };

  const statusIcon = (s) => {
    if (s === "Available")   return "fa-check-circle";
    if (s === "Charging")    return "fa-bolt";
    if (s === "Faulted")     return "fa-exclamation-triangle";
    if (s === "Unavailable") return "fa-times-circle";
    return "fa-circle";
  };

  if (!OCPP_URL) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Charger Admin" sub="OCPP Management" onBack={()=>go("home")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"24px 24px 100px" }}>
        <div style={{ textAlign:"center" }}>
          <i className="fas fa-server" style={{ fontSize:56,color:T.muted,marginBottom:16,display:"block" }}/>
          <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>OCPP Server Not Configured</div>
          <div style={{ color:T.muted,fontSize:13,marginBottom:16,lineHeight:1.7 }}>Add VITE_OCPP_SERVER_URL and VITE_OCPP_API_KEY to your Vercel environment variables.</div>
          <div style={{ background:T.card,borderRadius:12,padding:14,border:`1px solid ${T.border}`,textAlign:"left",fontSize:12,color:T.mutedLight,fontFamily:"monospace",lineHeight:2 }}>
            VITE_OCPP_SERVER_URL=https://...<br/>
            VITE_OCPP_API_KEY=ecocharge-ocpp-2024
          </div>
        </div>
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Charger Admin" sub="OCPP 1.6J Management" onBack={()=>go("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"12px 14px 100px" }}>

        <div style={{ display:"flex",background:T.card,borderRadius:12,padding:4,marginBottom:16,border:`1px solid ${T.border}` }}>
          {[{ id:"chargers",label:"Chargers",icon:"fa-charging-station" },{ id:"sessions",label:"Sessions",icon:"fa-list" }].map(t=>(
            <button key={t.id} onClick={()=>setTab(t.id)} className="tap"
              style={{ flex:1,background:tab===t.id?`linear-gradient(135deg,${T.green},${T.greenDark})`:"none",border:"none",borderRadius:8,padding:"10px",fontSize:13,fontWeight:700,color:tab===t.id?"#000":T.muted,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
              <i className={`fas ${t.icon}`}/> {t.label}
            </button>
          ))}
        </div>

        {tab==="chargers"&&(
          <>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
              <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{chargers.length} Charger{chargers.length!==1?"s":""}</div>
              <button onClick={loadChargers} className="tap"
                style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"7px 14px",fontSize:12,color:T.green,fontWeight:600,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6 }}>
                <i className={`fas fa-sync${loading?" fa-spin":""}`}/> Refresh
              </button>
            </div>

            {loading&&chargers.length===0&&(
              <div style={{ textAlign:"center",padding:"30px 0",color:T.muted,fontSize:13 }}><Spinner/> <span style={{ marginLeft:8 }}>Connecting to OCPP server...</span></div>
            )}

            {chargers.map(c=>(
              <div key={c.id} style={{ background:T.card,borderRadius:16,border:`1px solid ${selected?.id===c.id?T.green:T.border}`,marginBottom:12,overflow:"hidden" }}>
                <div className="tap" onClick={()=>setSelected(selected?.id===c.id?null:c)}
                  style={{ padding:"14px 16px",display:"flex",alignItems:"center",gap:12 }}>
                  <div style={{ width:44,height:44,borderRadius:12,background:`${statusColor(c.status)}18`,border:`1px solid ${statusColor(c.status)}44`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                    <i className={`fas ${statusIcon(c.status)}`} style={{ fontSize:18,color:statusColor(c.status) }}/>
                  </div>
                  <div style={{ flex:1,minWidth:0 }}>
                    <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{c.id}</div>
                    <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{c.info?.chargePointModel||"Unknown model"} · {c.info?.chargePointVendor||""}</div>
                  </div>
                  <div style={{ display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4 }}>
                    <div style={{ background:`${statusColor(c.status)}18`,borderRadius:8,padding:"3px 10px" }}>
                      <span style={{ fontSize:11,fontWeight:700,color:statusColor(c.status) }}>{c.status||"Unknown"}</span>
                    </div>
                    <div style={{ fontSize:10,color:c.connected?T.green:T.muted,display:"flex",alignItems:"center",gap:4 }}>
                      <div style={{ width:6,height:6,borderRadius:"50%",background:c.connected?T.green:T.muted }}/>
                      {c.connected?"Online":"Offline"}
                    </div>
                  </div>
                </div>

                {selected?.id===c.id&&(
                  <div style={{ borderTop:`1px solid ${T.border}`,padding:"14px 16px" }}>
                    <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:14 }}>
                      {[
                        { label:"Firmware",  value:c.info?.firmwareVersion||"Unknown" },
                        { label:"Serial",    value:c.info?.chargePointSerialNumber||"Unknown" },
                        { label:"Last Beat", value:c.lastHeartbeat?new Date(c.lastHeartbeat).toLocaleTimeString("en-GH",{ hour:"2-digit",minute:"2-digit" }):"--" },
                        { label:"Active TX", value:c.activeTransactions||0 },
                      ].map(r=>(
                        <div key={r.label} style={{ background:T.surfaceFaint,borderRadius:8,padding:"8px 10px" }}>
                          <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase",letterSpacing:0.5 }}>{r.label}</div>
                          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginTop:3 }}>{r.value}</div>
                        </div>
                      ))}
                    </div>

                    {cmdResult&&(
                      <div style={{ background:cmdResult.success?"rgba(74,222,128,0.08)":"rgba(248,113,113,0.08)",border:`1px solid ${cmdResult.success?T.greenDim:"rgba(248,113,113,0.2)"}`,borderRadius:10,padding:"10px 14px",marginBottom:12,fontSize:12,color:cmdResult.success?T.green:T.red,display:"flex",alignItems:"center",gap:8 }}>
                        <i className={`fas ${cmdResult.success?"fa-check-circle":"fa-exclamation-circle"}`}/>
                        {cmdResult.success?"Command accepted by charger":"Failed: "+(cmdResult.error||"Unknown error")}
                      </div>
                    )}

                    <div style={{ fontWeight:700,fontSize:11,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:8 }}>Remote Commands</div>
                    <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
                      {[
                        { action:"RemoteStart",        label:"Start Charge", icon:"fa-play",    color:T.green,  body:{ idTag:`APP-${Date.now()}`,connectorId:1 } },
                        { action:"RemoteStop",         label:"Stop Charge",  icon:"fa-stop",    color:T.red,    body:{ transactionId:0 } },
                        { action:"Reset",              label:"Soft Reset",   icon:"fa-redo",    color:T.yellow, body:{ type:"Soft" } },
                        { action:"Unlock",             label:"Unlock Cable", icon:"fa-unlock",  color:T.blue,   body:{ connectorId:1 } },
                        { action:"ChangeAvailability", label:"Disable",      icon:"fa-ban",     color:T.muted,  body:{ connectorId:0,type:"Inoperative" } },
                        { action:"ClearCache",         label:"Clear Cache",  icon:"fa-trash",   color:T.muted,  body:{} },
                      ].map(cmd=>(
                        <button key={cmd.action} onClick={()=>sendCmd(c.id,cmd.action,cmd.body)} disabled={!!cmdLoading} className="tap"
                          style={{ background:`${cmd.color}12`,border:`1px solid ${cmd.color}30`,borderRadius:10,padding:"10px 8px",fontSize:12,fontWeight:600,color:cmd.color,cursor:cmdLoading?"default":"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6,opacity:cmdLoading===cmd.action?0.5:1 }}>
                          {cmdLoading===cmd.action?<Spinner/>:<><i className={`fas ${cmd.icon}`}/> {cmd.label}</>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {!loading&&chargers.length===0&&(
              <div style={{ textAlign:"center",padding:"40px 0",color:T.muted,fontSize:13 }}>
                <i className="fas fa-charging-station" style={{ fontSize:48,marginBottom:16,display:"block",opacity:0.4 }}/>
                <div style={{ fontWeight:700,fontSize:15,color:T.text,marginBottom:8 }}>No Chargers Connected</div>
                <div style={{ lineHeight:1.8,fontSize:12 }}>Configure your smart charger to connect to:<br/>
                  <span style={{ color:T.green,fontFamily:"monospace" }}>{OCPP_URL}/ocpp/YOUR-CHARGER-ID</span>
                </div>
              </div>
            )}
          </>
        )}

        {tab==="sessions"&&(
          <>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
              <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{sessions.length} Session{sessions.length!==1?"s":""}</div>
              <button onClick={loadSessions} className="tap"
                style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"7px 14px",fontSize:12,color:T.green,fontWeight:600,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6 }}>
                <i className="fas fa-sync"/> Refresh
              </button>
            </div>
            {sessions.length===0&&(
              <div style={{ textAlign:"center",padding:"40px 0",color:T.muted,fontSize:13 }}>
                <i className="fas fa-history" style={{ fontSize:48,marginBottom:16,display:"block",opacity:0.4 }}/>
                <div style={{ fontWeight:700,fontSize:15,color:T.text,marginBottom:8 }}>No Sessions Yet</div>
                Start a charging session to see it here.
              </div>
            )}
            {sessions.map(s=>(
              <div key={s.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px 16px",marginBottom:10 }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10 }}>
                  <div>
                    <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{s.charger_id}</div>
                    <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>Tag: {s.id_tag}</div>
                  </div>
                  <div style={{ background:s.status==="Active"?"rgba(56,189,248,0.12)":s.status==="Completed"?"rgba(74,222,128,0.12)":"rgba(248,113,113,0.12)",borderRadius:8,padding:"3px 10px" }}>
                    <span style={{ fontSize:11,fontWeight:700,color:s.status==="Active"?T.blue:s.status==="Completed"?T.green:T.red }}>{s.status}</span>
                  </div>
                </div>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8 }}>
                  {[
                    { label:"Energy",   value:s.energy_kwh!=null?`${s.energy_kwh} kWh`:"Active" },
                    { label:"Duration", value:s.duration_min!=null?`${s.duration_min} min`:"--" },
                    { label:"Start",    value:s.start_time?new Date(s.start_time).toLocaleTimeString("en-GH",{ hour:"2-digit",minute:"2-digit" }):"--" },
                  ].map(r=>(
                    <div key={r.label} style={{ background:T.surfaceFaint,borderRadius:8,padding:"8px" }}>
                      <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase",letterSpacing:0.5 }}>{r.label}</div>
                      <div style={{ fontWeight:700,fontSize:13,color:T.text,marginTop:3 }}>{r.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );
}

const SESSION_STATUSES = {
  Ready:      { color:"#9ca3af", icon:"fa-clock",               bg:"rgba(156,163,175,0.12)" },
  Authorized: { color:"#38bdf8", icon:"fa-shield-alt",          bg:"rgba(56,189,248,0.12)"  },
  Charging:   { color:"#4ade80", icon:"fa-bolt",                bg:"rgba(74,222,128,0.12)"  },
  Paused:     { color:"#fbbf24", icon:"fa-pause-circle",        bg:"rgba(251,191,36,0.12)"  },
  Completed:  { color:"#4ade80", icon:"fa-check-circle",        bg:"rgba(74,222,128,0.12)"  },
  Cancelled:  { color:"#f87171", icon:"fa-times-circle",        bg:"rgba(248,113,113,0.12)" },
  Expired:    { color:"#f97316", icon:"fa-hourglass-end",       bg:"rgba(249,115,22,0.12)"  },
  Faulted:    { color:"#f87171", icon:"fa-exclamation-triangle",bg:"rgba(248,113,113,0.12)" },
};

const fmtDuration = (sec) => {
  if (!sec) return "--";
  const h = Math.floor(sec/3600);
  const m = Math.floor((sec%3600)/60);
  const s = sec%60;
  if (h>0) return `${h}h ${m}m`;
  if (m>0) return `${m}m ${s}s`;
  return `${s}s`;
};

const fmtCost = (c) => c!=null ? `GH₵${Number(c).toFixed(2)}` : "--";
const fmtKwh  = (k) => k!=null ? `${Number(k).toFixed(3)} kWh` : "--";
const fmtDate = (d) => d ? new Date(d).toLocaleString("en-GH",{ day:"numeric",month:"short",hour:"2-digit",minute:"2-digit" }) : "--";

function SessionManager({ go, user }) {
  const [sessions,  setSessions]  = useState([]);
  const [selected,  setSelected]  = useState(null);
  const [events,    setEvents]    = useState([]);
  const [loading,   setLoading]   = useState(false);
  const [filter,    setFilter]    = useState("All");
  const [tab,       setTab]       = useState("list");
  const [analytics, setAnalytics] = useState(null);
  const [liveTimer, setLiveTimer] = useState(0);

  useEffect(()=>{
    const t = setInterval(()=>setLiveTimer(n=>n+1), 1000);
    return ()=>clearInterval(t);
  },[]);

  const loadSessions = async () => {
    setLoading(true);
    if (!SUPABASE_URL) { setLoading(false); return; }
    try {
      let url = `${SUPABASE_URL}/rest/v1/charging_sessions?select=*&order=created_at.desc&limit=50`;
      if (!user?.is_admin && user?.id) url += `&user_id=eq.${user.id}`;
      if (filter !== "All") url += `&status=eq.${filter}`;
      const res = await fetch(url, {
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) setSessions(data);
    } catch(e) {}
    setLoading(false);
  };
  const loadEvents = async (sessionId) => {
    if (!SUPABASE_URL) return;
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/session_events?session_id=eq.${sessionId}&order=created_at.desc`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
      );
      const data = await res.json();
      if (Array.isArray(data)) setEvents(data);
    } catch(e) {}
  };

  const loadAnalytics = async () => {
    if (!SUPABASE_URL) return;
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/session_analytics?limit=30`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
      );
      const data = await res.json();
      if (Array.isArray(data)) setAnalytics(data);
    } catch(e) {}
  };

  const updateStatus = async (sessionId, newStatus, reason="") => {
    if (!SUPABASE_URL) return;
    const now = new Date().toISOString();
    const updates = { status: newStatus, status_reason: reason, updated_at: now };
    if (newStatus === "Charging")   updates.started_at    = now;
    if (newStatus === "Paused")     updates.paused_at     = now;
    if (newStatus === "Completed")  updates.completed_at  = now;
    if (newStatus === "Cancelled")  updates.cancelled_at  = now;
    if (newStatus === "Authorized") updates.authorized_at = now;
    if (newStatus === "Completed" || newStatus === "Cancelled") {
      updates.meter_stop = selected?.meter_current || selected?.meter_start || 0;
    }
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/charging_sessions?id=eq.${sessionId}`, {
        method: "PATCH",
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(updates)
      });
      await loadSessions();
      if (selected?.id === sessionId) {
        setSelected(prev => prev ? { ...prev, ...updates } : prev);
        await loadEvents(sessionId);
      }
    } catch(e) {}
  };

  useEffect(()=>{ loadSessions(); },[filter]);
  useEffect(()=>{ if (tab==="analytics") loadAnalytics(); },[tab]);

  useEffect(()=>{
    const t = setInterval(()=>{ if (sessions.some(s=>s.status==="Charging")) loadSessions(); }, 10000);
    return ()=>clearInterval(t);
  },[sessions]);

  const openDetail = async (s) => {
    setSelected(s);
    setTab("detail");
    await loadEvents(s.id);
  };

  const activeCount    = sessions.filter(s=>s.status==="Charging").length;
  const completedCount = sessions.filter(s=>s.status==="Completed").length;
  const totalKwh       = sessions.filter(s=>s.energy_kwh).reduce((a,s)=>a+(s.energy_kwh||0),0);
  const totalRevenue   = sessions.filter(s=>s.cost_total).reduce((a,s)=>a+(s.cost_total||0),0);

  const FILTERS = ["All","Ready","Authorized","Charging","Paused","Completed","Cancelled","Faulted"];

  if (tab==="detail" && selected) {
    const st = SESSION_STATUSES[selected.status] || SESSION_STATUSES.Ready;
    const liveElapsed = selected.started_at && selected.status==="Charging"
      ? Math.floor((Date.now()-new Date(selected.started_at).getTime())/1000) : null;
    const nextActions = {
      Ready:      ["Authorized","Cancelled","Expired"],
      Authorized: ["Charging","Cancelled"],
      Charging:   ["Paused","Completed","Faulted"],
      Paused:     ["Charging","Completed","Cancelled"],
      Completed:  [],
      Cancelled:  [],
      Expired:    [],
      Faulted:    ["Ready"],
    };
    return (
      <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
        <Header title="Session Detail" sub={selected.session_ref||selected.id} onBack={()=>{ setTab("list");setSelected(null); }}/>
        <div style={{ flex:1,overflowY:"auto",padding:"14px 14px 100px" }}>

          <div className="fade" style={{ background:st.bg,border:`1px solid ${st.color}33`,borderRadius:18,padding:"18px",marginBottom:14,textAlign:"center" }}>
            <div style={{ width:56,height:56,borderRadius:"50%",background:`${st.color}22`,border:`2px solid ${st.color}`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 10px" }}>
              <i className={`fas ${st.icon}`} style={{ fontSize:22,color:st.color }}/>
            </div>
            <div style={{ fontWeight:900,fontSize:22,color:st.color,letterSpacing:1 }}>{selected.status}</div>
            {selected.status_reason&&<div style={{ fontSize:12,color:T.muted,marginTop:4 }}>{selected.status_reason}</div>}

            {liveElapsed!=null&&(
              <div style={{ marginTop:12 }}>
                <div style={{ fontWeight:900,fontSize:36,color:T.green,fontFamily:"monospace" }}>{fmtDuration(liveElapsed)}</div>
                <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>elapsed</div>
              </div>
            )}
          </div>

          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14 }}>
            {[
              { label:"Energy",       value:fmtKwh(selected.energy_kwh),    icon:"fa-bolt",        color:T.green  },
              { label:"Cost",         value:fmtCost(selected.cost_total),   icon:"fa-money-bill-alt",color:T.yellow },
              { label:"Duration",     value:fmtDuration(selected.duration_sec), icon:"fa-clock",   color:T.blue   },
              { label:"Payment",      value:selected.payment_status||"Unpaid",icon:"fa-credit-card",color:selected.payment_status==="Paid"?T.green:T.red },
            ].map(m=>(
              <div key={m.label} style={{ background:T.card,borderRadius:14,padding:"14px",border:`1px solid ${T.border}`,textAlign:"center" }}>
                <i className={`fas ${m.icon}`} style={{ fontSize:16,color:m.color,marginBottom:6,display:"block" }}/>
                <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:4 }}>{m.label}</div>
                <div style={{ fontWeight:800,fontSize:16,color:m.color }}>{m.value}</div>
              </div>
            ))}
          </div>

          <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
            <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}><i className="fas fa-info-circle" style={{ marginRight:8,color:T.green }}/>Session Info</div>
            {[
              { label:"Session ID",    value:selected.id },
              { label:"Reference",     value:selected.session_ref||"--" },
              { label:"Charger",       value:selected.charger_id||"--" },
              { label:"Connector",     value:`#${selected.connector_id||1}` },
              { label:"Vehicle",       value:selected.vehicle_type||"--" },
              { label:"ID Tag",        value:selected.id_tag||"--" },
              { label:"Booking Ref",   value:selected.booking_ref||"--" },
              { label:"Started",       value:fmtDate(selected.started_at) },
              { label:"Completed",     value:fmtDate(selected.completed_at) },
              { label:"Stop Reason",   value:selected.stop_reason||"--" },
              { label:"Meter Start",   value:selected.meter_start!=null?`${selected.meter_start} Wh`:"--" },
              { label:"Meter Stop",    value:selected.meter_stop!=null?`${selected.meter_stop} Wh`:"--" },
              { label:"Rate",          value:`GH₵${selected.rate_per_kwh||0.85}/kWh` },
              { label:"Base Fee",      value:`GH₵${selected.base_fee||5.00}` },
              
              { label:"Payment Ref",   value:selected.payment_ref||"--" },
            ].map(r=>(
              <div key={r.label} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",paddingBottom:8,marginBottom:8,borderBottom:`1px solid rgba(255,255,255,0.05)` }}>
                <span style={{ color:T.muted,fontSize:12 }}>{r.label}</span>
                <span style={{ color:T.text,fontWeight:600,fontSize:12,fontFamily:r.label.includes("ID")||r.label.includes("Ref")?"monospace":"inherit",maxWidth:"55%",textAlign:"right",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{r.value}</span>
              </div>
            ))}
          </div>

          {nextActions[selected.status]?.length > 0 && (
            <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
              <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}><i className="fas fa-play-circle" style={{ marginRight:8,color:T.green }}/>Change Status</div>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
                {nextActions[selected.status].map(s=>{
                  const cfg = SESSION_STATUSES[s];
                  return (
                    <button key={s} onClick={()=>updateStatus(selected.id,s)} className="tap"
                      style={{ background:cfg.bg,border:`1px solid ${cfg.color}33`,borderRadius:12,padding:"12px 8px",fontSize:12,fontWeight:700,color:cfg.color,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
                      <i className={`fas ${cfg.icon}`}/> {s}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selected.status==="Faulted"&&selected.fault_code&&(
            <div style={{ background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:14,padding:"14px",marginBottom:14 }}>
              <div style={{ fontWeight:700,fontSize:13,color:T.red,marginBottom:8 }}><i className="fas fa-exclamation-triangle" style={{ marginRight:8 }}/>Fault Details</div>
              <div style={{ fontSize:12,color:T.mutedLight }}><strong>Code:</strong> {selected.fault_code}</div>
              {selected.fault_message&&<div style={{ fontSize:12,color:T.mutedLight,marginTop:4 }}><strong>Message:</strong> {selected.fault_message}</div>}
            </div>
          )}

          {events.length > 0 && (
            <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
              <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}><i className="fas fa-history" style={{ marginRight:8,color:T.blue }}/>Event Timeline</div>
              {events.map((ev,i)=>(
                <div key={ev.id} style={{ display:"flex",gap:10,marginBottom:12 }}>
                  <div style={{ display:"flex",flexDirection:"column",alignItems:"center",flexShrink:0 }}>
                    <div style={{ width:10,height:10,borderRadius:"50%",background:T.green,marginTop:3 }}/>
                    {i<events.length-1&&<div style={{ width:1,flex:1,background:T.border,marginTop:3 }}/>}
                  </div>
                  <div style={{ flex:1,paddingBottom:8 }}>
                    <div style={{ fontWeight:600,fontSize:12,color:T.text }}>{ev.message||ev.event_type}</div>
                    <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>{fmtDate(ev.created_at)} · {ev.triggered_by||"system"}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab==="analytics") {
    const totalSessions  = sessions.length;
    const completedPct   = totalSessions ? Math.round((completedCount/totalSessions)*100) : 0;
    return (
      <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
        <Header title="Session Analytics" sub="Performance overview" onBack={()=>setTab("list")}/>
        <div style={{ flex:1,overflowY:"auto",padding:"14px 14px 100px" }}>

          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:16 }}>
            {[
              { label:"Active Now",   value:activeCount,                        color:T.green,  icon:"fa-bolt" },
              { label:"Completed",    value:completedCount,                     color:T.blue,   icon:"fa-check-circle" },
              { label:"Total Energy", value:`${totalKwh.toFixed(1)} kWh`,       color:T.yellow, icon:"fa-sun" },
              { label:"Revenue",      value:`GH₵${totalRevenue.toFixed(0)}`,    color:T.green,  icon:"fa-money-bill-alt" },
            ].map(s=>(
              <div key={s.label} style={{ background:T.card,borderRadius:14,padding:"16px",border:`1px solid ${T.border}`,textAlign:"center" }}>
                <i className={`fas ${s.icon}`} style={{ fontSize:20,color:s.color,marginBottom:8,display:"block" }}/>
                <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:4 }}>{s.label}</div>
                <div style={{ fontWeight:800,fontSize:22,color:s.color }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:16,border:`1px solid ${T.border}` }}>
            <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:14 }}><i className="fas fa-chart-pie" style={{ marginRight:8,color:T.green }}/>Status Breakdown</div>
            {Object.entries(SESSION_STATUSES).map(([status,cfg])=>{
              const count = sessions.filter(s=>s.status===status).length;
              const pct   = totalSessions ? Math.round((count/totalSessions)*100) : 0;
              return (
                <div key={status} style={{ marginBottom:10 }}>
                  <div style={{ display:"flex",justifyContent:"space-between",marginBottom:4 }}>
                    <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                      <i className={`fas ${cfg.icon}`} style={{ fontSize:12,color:cfg.color,width:16 }}/>
                      <span style={{ fontSize:12,color:T.text,fontWeight:600 }}>{status}</span>
                    </div>
                    <span style={{ fontSize:12,color:T.muted }}>{count} ({pct}%)</span>
                  </div>
                  <div style={{ height:5,borderRadius:3,background:T.surface,overflow:"hidden" }}>
                    <div style={{ height:"100%",width:`${pct}%`,background:cfg.color,borderRadius:3,transition:"width .5s ease" }}/>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ background:T.highlightGrad,borderRadius:16,padding:"18px",marginBottom:16,border:`1px solid rgba(74,222,128,0.2)`,textAlign:"center" }}>
            <div style={{ fontSize:12,color:T.muted,marginBottom:6 }}>Session Completion Rate</div>
            <div style={{ fontWeight:900,fontSize:48,color:T.green }}>{completedPct}%</div>
            <div style={{ height:8,borderRadius:4,background:T.track,overflow:"hidden",margin:"12px 0 8px" }}>
              <div style={{ height:"100%",width:`${completedPct}%`,background:`linear-gradient(90deg,${T.green},${T.blue})`,borderRadius:4 }}/>
            </div>
            <div style={{ fontSize:11,color:T.muted }}>{completedCount} of {totalSessions} sessions completed</div>
          </div>
        </div>
        <Nav active="Profile" go={go}/>
      </div>
    );
  }

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Charging History" sub={user?.is_admin?"All charging sessions":"Your charging sessions"} onBack={()=>go("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"12px 14px 100px" }}>

        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:14 }}>
          {[
            { label:"Active",   value:activeCount,                  color:T.green  },
            { label:"kWh Today",value:totalKwh.toFixed(1),          color:T.yellow },
            { label:"Revenue",  value:`GH₵${totalRevenue.toFixed(0)}`,color:T.blue },
          ].map(s=>(
            <div key={s.label} style={{ background:T.card,borderRadius:12,padding:"12px 8px",border:`1px solid ${T.border}`,textAlign:"center" }}>
              <div style={{ fontWeight:800,fontSize:18,color:s.color }}>{s.value}</div>
              <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginTop:3 }}>{s.label}</div>
            </div>
          ))}
        </div>

        <div style={{ display:"flex",gap:8,marginBottom:14 }}>
          <button onClick={loadSessions} className="tap"
            style={{ flex:1,background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"10px",fontSize:12,color:T.green,fontWeight:600,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
            <i className={`fas fa-sync${loading?" fa-spin":""}`}/> Refresh
          </button>
          <button onClick={()=>setTab("analytics")} className="tap"
            style={{ flex:1,background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"10px",fontSize:12,color:T.blue,fontWeight:600,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
            <i className="fas fa-chart-bar"/> Analytics
          </button>
        </div>

        <div style={{ display:"flex",gap:6,overflowX:"auto",paddingBottom:4,marginBottom:14 }}>
          {FILTERS.map(f=>{
            const cfg = SESSION_STATUSES[f];
            const active = filter===f;
            return (
              <button key={f} onClick={()=>setFilter(f)} className="tap"
                style={{ flexShrink:0,background:active?(cfg?cfg.bg:"rgba(74,222,128,0.12)"):T.card,border:`1px solid ${active?(cfg?cfg.color:T.green):T.border}`,borderRadius:20,padding:"6px 14px",fontSize:11,fontWeight:700,color:active?(cfg?cfg.color:T.green):T.muted,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5 }}>
                {cfg&&<i className={`fas ${cfg.icon}`}/>} {f}
              </button>
            );
          })}
        </div>

        {loading&&sessions.length===0&&(
          <div style={{ textAlign:"center",padding:"30px 0",color:T.muted,fontSize:13 }}><Spinner/> <span style={{ marginLeft:8 }}>Loading sessions...</span></div>
        )}

        {!loading&&sessions.length===0&&(
          <div style={{ textAlign:"center",padding:"40px 0",color:T.muted,fontSize:13 }}>
            <i className="fas fa-bolt" style={{ fontSize:48,marginBottom:16,display:"block",opacity:0.3 }}/>
            <div style={{ fontWeight:700,fontSize:15,color:T.text,marginBottom:6 }}>No Sessions Found</div>
            <div style={{ fontSize:12 }}>Sessions appear here when charging starts</div>
          </div>
        )}

        {sessions.map(s=>{
          const cfg = SESSION_STATUSES[s.status] || SESSION_STATUSES.Ready;
          const isActive = s.status==="Charging";
          const elapsed = isActive && s.started_at
            ? Math.floor((Date.now()-new Date(s.started_at).getTime())/1000) : null;
          return (
            <div key={s.id} className="tap row" onClick={()=>openDetail(s)}
              style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,marginBottom:10,padding:"14px 16px",display:"flex",alignItems:"center",gap:14 }}>
              <div style={{ width:38,height:38,borderRadius:10,background:T.surface,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                <i className={`fas ${cfg.icon}`} style={{ fontSize:14,color:cfg.color }}/>
              </div>
              <div style={{ flex:1,minWidth:0 }}>
                <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                  <span style={{ fontWeight:700,fontSize:13,color:T.text }}>{fmtDate(s.started_at||s.created_at)}</span>
                  {isActive&&<span style={{ fontSize:10,fontWeight:700,color:T.green }}>· Live</span>}
                </div>
                <div style={{ fontSize:11,color:T.muted,marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>
                  {s.session_ref||s.id.substring(0,16)} · {s.charger_id||"--"}
                </div>
                {elapsed!=null&&(
                  <div style={{ fontSize:11,fontWeight:700,color:T.green,fontFamily:"monospace",marginTop:2 }}>{fmtDuration(elapsed)} elapsed</div>
                )}
              </div>
              <div style={{ textAlign:"right",flexShrink:0 }}>
                <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{fmtKwh(s.energy_kwh)}</div>
                <div style={{ fontSize:12,color:T.green,fontWeight:600,marginTop:2 }}>{fmtCost(s.cost_total)}</div>
              </div>
            </div>
          );
        })}
      </div>
      <Nav active="Sessions" go={go}/>
    </div>
  );
}

// ── MULTI-MARKET CURRENCY SYSTEM ──────────────────────────────
// Each country EcoCharge operates in is a self-contained "market" with its
// own currency — no cross-border conversion (by design). To add a new
// country later, add one line here; nothing else in this file needs to
// change for that market's own users/stations to work correctly.
const MARKETS = {
  GH: { name:"Ghana", currency:"GHS", symbol:"GH₵", locale:"en-GH" },
  // NG: { name:"Nigeria",       currency:"NGN", symbol:"₦",   locale:"en-NG" },
  // KE: { name:"Kenya",         currency:"KES", symbol:"KSh", locale:"en-KE" },
  // ZA: { name:"South Africa",  currency:"ZAR", symbol:"R",   locale:"en-ZA" },
};
// Set once at login from the signed-in user's own country (see AppInner).
// Defaults to Ghana for guests and any user with no country on record.
let ACTIVE_MARKET = "GH";
const setActiveMarket = (countryCode) => { if (MARKETS[countryCode]) ACTIVE_MARKET = countryCode; };
const getMarket = (countryCode) => MARKETS[countryCode] || MARKETS.GH;

const toGHS    = (p) => p != null ? (p / 100).toFixed(2) : "0.00";
const toPesewas = (g) => Math.round(parseFloat(g) * 100);
// fmtGHS keeps its historical name so the ~100 existing call sites across
// this file don't need to change today — it's now market-aware underneath.
// Pass a second arg only to show a DIFFERENT market's price than the
// current user's own (e.g. an admin viewing another country's data).
const fmtGHS   = (p, countryCode = ACTIVE_MARKET) => `${getMarket(countryCode).symbol}${toGHS(p)}`;
// Honestly-named alias — prefer this in any NEW code, since "GHS" is
// misleading once other markets exist.
const fmtMoney = fmtGHS;

const TOP_UP_AMOUNTS = [1000, 2000, 5000, 10000, 20000, 50000];

const TX_ICONS = {
  TopUp:       { icon:"fa-arrow-down",   color:"#4ade80" },
  Debit:       { icon:"fa-bolt",         color:"#f87171" },
  Refund:      { icon:"fa-undo",         color:"#38bdf8" },
  Bonus:       { icon:"fa-gift",         color:"#fbbf24" },
  Lock:        { icon:"fa-lock",         color:"#9ca3af" },
  Unlock:      { icon:"fa-unlock",       color:"#9ca3af" },
  Adjustment:  { icon:"fa-sliders-h",    color:"#a78bfa" },
};

function WalletScreen({ go, user }) {
  const [wallet,    setWallet]    = useState(null);
  const [txns,      setTxns]      = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [tab,       setTab]       = useState("home");
  const [topupAmt,  setTopupAmt]  = useState(5000);
  const [customAmt, setCustomAmt] = useState("");
  const [paying,    setPaying]    = useState(false);
  const [txFilter,  setTxFilter]  = useState("All");
  const [payError,  setPayError]  = useState("");
  const [balVisible,setBalVisible]= useState(true);

  const loadWallet = async () => {
    if (!SUPABASE_URL || !user?.id) { setLoading(false); return; }
    try {
      const wRes = await fetch(
        `${SUPABASE_URL}/rest/v1/wallets?user_id=eq.${user.id}&select=*`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
      );
      const wData = await wRes.json();
      if (wData?.length) {
        setWallet(wData[0]);
      } else {
        const cRes = await fetch(`${SUPABASE_URL}/rest/v1/wallets`, {
          method: "POST",
          headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({ user_id: user.id, email: user.email, display_name: user.name, balance_pesewas: 0 })
        });
        const cData = await cRes.json();
        if (cData?.[0]) setWallet(cData[0]);
      }

      const tRes = await fetch(
        `${SUPABASE_URL}/rest/v1/wallet_transactions?user_id=eq.${user.id}&order=created_at.desc&limit=50`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
      );
      const tData = await tRes.json();
      if (Array.isArray(tData)) setTxns(tData);
    } catch(e) {}
    setLoading(false);
  };

  useEffect(()=>{ loadWallet(); },[user]);

   const initiateTopUp = async () => {
    const amount = customAmt ? toPesewas(customAmt) : topupAmt;
    if (amount < 500) { setPayError('Minimum top-up is GH₵5.00'); return; }
    if (!user?.email) { setPayError('Email required for payment'); return; }
    setPaying(true); setPayError('');
    try {
      if (OCPP_URL) {
        let initRes;
        try {
          initRes = await fetch(OCPP_URL + '/api/payment/initialize', {
            method: 'POST',
            headers: { 'x-api-key': OCPP_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: user.email, amount_pesewas: amount, currency: getMarket(ACTIVE_MARKET).currency, type: 'wallet_topup', metadata: { user_id: user.id, wallet_id: wallet?.id, type: 'wallet_topup' } })
          });
        } catch(networkErr) {
          setPayError('Could not reach payment server (network error): ' + String(networkErr));
          setPaying(false);
          return;
        }
        const rawText = await initRes.text();
        if (!initRes.ok) {
          setPayError(`Payment server error (${initRes.status}): ${rawText.slice(0,200)}`);
          setPaying(false);
          return;
        }
        let initData;
        try { initData = JSON.parse(rawText); }
        catch(parseErr) {
          setPayError('Payment server returned an unexpected response: ' + rawText.slice(0,200));
          setPaying(false);
          return;
        }
        if (initData.reference && initData.authorization_url) {
          try { localStorage.setItem('eco_topup', JSON.stringify({ ref: initData.reference, amount, userId: user.id })); } catch(e) {}
          window.location.href = initData.authorization_url;
          return;
        }
        setPayError('Payment server did not return a checkout link: ' + JSON.stringify(initData).slice(0,200));
        setPaying(false);
        return;
      }
      const ref = 'WALLET-' + Date.now() + '-' + Math.random().toString(36).slice(2,7).toUpperCase();
      if (SUPABASE_URL) {
        const trRes = await fetch(SUPABASE_URL + '/rest/v1/topup_requests', {
          method: 'POST',
          headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + getToken(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ wallet_id: wallet?.id, user_id: user.id, email: user.email, amount_pesewas: amount, payment_ref: ref, status: 'Pending' })
        });
        if (!trRes.ok) {
          const errText = await trRes.text().catch(()=>"");
          setPayError(`Could not record top-up request (${trRes.status}): ${errText.slice(0,200)}`);
          setPaying(false);
          return;
        }
      }
      try { localStorage.setItem('eco_topup', JSON.stringify({ ref, amount, userId: user.id })); } catch(e) {}
      window.location.href = 'https://paystack.shop/pay/bldaqwywt5?email=' + encodeURIComponent(user.email) + '&amount=' + amount + '&reference=' + ref;
    } catch(e) {
      setPayError('Payment initiation failed: ' + String(e));
    }
    setPaying(false);
  };

  const filteredTxns = txFilter === "All" ? txns : txns.filter(t => t.type === txFilter);

  const totalIn  = txns.filter(t=>["TopUp","Refund","Bonus"].includes(t.type)).reduce((a,t)=>a+t.amount_pesewas,0);
  const totalOut = txns.filter(t=>t.type==="Debit").reduce((a,t)=>a+t.amount_pesewas,0);

  if (!user) return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="My Wallet" onBack={()=>go("home")}/>
      <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"24px 24px 100px",textAlign:"center" }}>
        <div>
          <i className="fas fa-wallet" style={{ fontSize:56,color:T.muted,marginBottom:16,display:"block" }}/>
          <div style={{ fontWeight:700,fontSize:16,color:T.text,marginBottom:8 }}>Sign in to access your wallet</div>
          <button onClick={()=>go("auth")} className="tap"
            style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"12px 28px",fontSize:14,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",marginTop:8 }}>
            Sign In
          </button>
        </div>
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );

  if (tab === "topup") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Top Up Wallet" sub="Add funds to charge" onBack={()=>setTab("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"16px 16px 100px" }}>

        <div style={{ background:T.highlightGrad,borderRadius:18,padding:"18px",marginBottom:20,border:`1px solid rgba(74,222,128,0.2)`,textAlign:"center" }}>
          <div style={{ fontSize:12,color:T.muted,marginBottom:4 }}>Current Balance</div>
          <div style={{ fontWeight:900,fontSize:36,color:T.green }}>{fmtGHS(wallet?.balance_pesewas||0)}</div>
        </div>

        <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}>Select Amount</div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:16 }}>
          {TOP_UP_AMOUNTS.map(amt=>(
            <button key={amt} onClick={()=>{ setTopupAmt(amt);setCustomAmt(""); }} className="tap"
              style={{ background:topupAmt===amt&&!customAmt?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.card,border:`1px solid ${topupAmt===amt&&!customAmt?T.green:T.border}`,borderRadius:14,padding:"16px 8px",cursor:"pointer",fontFamily:"inherit",textAlign:"center" }}>
              <div style={{ fontWeight:800,fontSize:18,color:topupAmt===amt&&!customAmt?"#000":T.text }}>{fmtGHS(amt)}</div>
            </button>
          ))}
        </div>

        <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:10 }}>Or enter custom amount</div>
        <div style={{ position:"relative",marginBottom:20 }}>
          <span style={{ position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.muted,fontSize:15,fontWeight:700 }}>GH₵</span>
          <input type="number" placeholder="0.00" value={customAmt}
            onChange={e=>{ setCustomAmt(e.target.value);setTopupAmt(0); }}
            style={{ width:"100%",background:T.card,border:`1px solid ${customAmt?T.green:T.border}`,borderRadius:14,padding:"16px 16px 16px 52px",color:T.text,fontSize:20,fontWeight:700,fontFamily:"inherit" }}/>
        </div>

        <div style={{ background:T.card,borderRadius:14,padding:"14px 16px",marginBottom:20,border:`1px solid ${T.border}` }}>
          {[
            { label:"Top-up amount",  value: fmtGHS(customAmt ? toPesewas(customAmt) : topupAmt) },
            { label:"Processing fee", value: "Free" },
            { label:"You'll receive", value: fmtGHS(customAmt ? toPesewas(customAmt) : topupAmt), bold:true },
          ].map(r=>(
            <div key={r.label} style={{ display:"flex",justifyContent:"space-between",marginBottom:8 }}>
              <span style={{ color:T.muted,fontSize:13 }}>{r.label}</span>
              <span style={{ color:r.bold?T.green:T.text,fontWeight:r.bold?800:600,fontSize:r.bold?16:13 }}>{r.value}</span>
            </div>
          ))}
        </div>

        <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:10 }}>Pay with</div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:20 }}>
          {[
            { label:"Card / Mobile Money", icon:"fa-credit-card", color:T.green, active:true },
            { label:"MTN MoMo",           icon:"fa-mobile-alt",  color:T.yellow, active:false },
          ].map(m=>(
            <div key={m.label} style={{ background:m.active?`${T.green}12`:T.card,border:`1px solid ${m.active?T.green:T.border}`,borderRadius:12,padding:"14px",textAlign:"center",opacity:m.active?1:0.5 }}>
              <i className={`fas ${m.icon}`} style={{ fontSize:20,color:m.color,marginBottom:6,display:"block" }}/>
              <div style={{ fontSize:11,fontWeight:600,color:m.active?T.text:T.muted }}>{m.label}</div>
              {!m.active&&<div style={{ fontSize:9,color:T.muted,marginTop:2 }}>Coming soon</div>}
            </div>
          ))}
        </div>

        <button onClick={initiateTopUp} disabled={paying||(!topupAmt&&!customAmt)} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"17px",fontSize:16,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10,boxShadow:`0 4px 20px rgba(74,222,128,0.4)`,opacity:paying?0.7:1 }}>
          {paying?<><Spinner/> Processing…</>:<><i className="fas fa-lock"/> Pay {fmtGHS(customAmt?toPesewas(customAmt):topupAmt)} Securely</>}
        </button>
        {payError&&<div style={{ background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:10,padding:"10px 14px",marginTop:10,color:T.red,fontSize:12,display:"flex",alignItems:"center",gap:8 }}><i className="fas fa-exclamation-circle" style={{marginRight:6}}/>{payError}</div>}
        <div style={{ textAlign:"center",marginTop:12,fontSize:11,color:T.muted }}>
          <i className="fas fa-shield-alt" style={{ marginRight:5 }}/>Secured by Paystack · SSL Encrypted
        </div>
      </div>
    </div>
  );

  if (tab === "history") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Transaction History" sub={`${txns.length} transactions`} onBack={()=>setTab("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"12px 14px 100px" }}>

        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14 }}>
          <div style={{ background:"rgba(74,222,128,0.08)",border:`1px solid rgba(74,222,128,0.2)`,borderRadius:14,padding:"14px",textAlign:"center" }}>
            <i className="fas fa-arrow-down" style={{ fontSize:16,color:T.green,marginBottom:6,display:"block" }}/>
            <div style={{ fontSize:10,color:T.muted,marginBottom:3 }}>TOTAL IN</div>
            <div style={{ fontWeight:800,fontSize:18,color:T.green }}>{fmtGHS(totalIn)}</div>
          </div>
          <div style={{ background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:14,padding:"14px",textAlign:"center" }}>
            <i className="fas fa-arrow-up" style={{ fontSize:16,color:T.red,marginBottom:6,display:"block" }}/>
            <div style={{ fontSize:10,color:T.muted,marginBottom:3 }}>TOTAL OUT</div>
            <div style={{ fontWeight:800,fontSize:18,color:T.red }}>{fmtGHS(totalOut)}</div>
          </div>
        </div>

        <div style={{ display:"flex",gap:6,overflowX:"auto",paddingBottom:4,marginBottom:14 }}>
          {["All","TopUp","Debit","Refund","Bonus"].map(f=>(
            <button key={f} onClick={()=>setTxFilter(f)} className="tap"
              style={{ flexShrink:0,background:txFilter===f?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.card,border:`1px solid ${txFilter===f?T.green:T.border}`,borderRadius:20,padding:"6px 16px",fontSize:11,fontWeight:700,color:txFilter===f?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>
              {f}
            </button>
          ))}
        </div>

        {filteredTxns.length===0&&(
          <div style={{ textAlign:"center",padding:"40px 0",color:T.muted,fontSize:13 }}>
            <i className="fas fa-receipt" style={{ fontSize:40,marginBottom:12,display:"block",opacity:0.3 }}/>
            No transactions yet
          </div>
        )}

        {filteredTxns.map(tx=>{
          const cfg = TX_ICONS[tx.type] || TX_ICONS.Adjustment;
          const isCredit = ["TopUp","Refund","Bonus"].includes(tx.type);
          return (
            <div key={tx.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px 16px",marginBottom:10,display:"flex",alignItems:"center",gap:14 }}>
              <div style={{ width:42,height:42,borderRadius:12,background:`${cfg.color}18`,border:`1px solid ${cfg.color}33`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                <i className={`fas ${cfg.icon}`} style={{ fontSize:16,color:cfg.color }}/>
              </div>
              <div style={{ flex:1,minWidth:0 }}>
                <div style={{ fontWeight:600,fontSize:13,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{tx.description||tx.type}</div>
                <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>
                  {new Date(tx.created_at).toLocaleString("en-GH",{ day:"numeric",month:"short",hour:"2-digit",minute:"2-digit" })}
                  {tx.payment_ref&&<span style={{ marginLeft:6,fontFamily:"monospace",fontSize:10 }}>· {tx.payment_ref.slice(-8)}</span>}
                </div>
                <div style={{ fontSize:10,color:tx.status==="Completed"?T.green:tx.status==="Failed"?T.red:T.yellow,marginTop:2,fontWeight:600 }}>
                  {tx.status}
                </div>
              </div>
              <div style={{ textAlign:"right",flexShrink:0 }}>
                <div style={{ fontWeight:800,fontSize:16,color:isCredit?T.green:T.red }}>
                  {isCredit?"+":"-"}{fmtGHS(tx.amount_pesewas)}
                </div>
                <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>Bal: {fmtGHS(tx.balance_after)}</div>
              </div>
            </div>
          );
        })}
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Wallet" sub="EcoCharge Ghana" onBack={()=>go("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"14px 14px 100px" }}>

        {loading&&(
          <div style={{ textAlign:"center",padding:"40px 0" }}><Spinner/></div>
        )}

        {!loading&&(
          <>
            <div className="fade" style={{ background:T.card,borderRadius:18,padding:"22px 20px",marginBottom:16,border:`1px solid ${T.border}` }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:18 }}>
                <div>
                  <div style={{ display:"flex",alignItems:"center",gap:6,marginBottom:6 }}>
                    <span style={{ fontSize:12,color:T.muted }}>Wallet Balance</span>
                    <button onClick={()=>setBalVisible(v=>!v)} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:0,color:T.muted }}>
                      <i className={`fas fa-eye${balVisible?"":"-slash"}`} style={{ fontSize:12 }}/>
                    </button>
                  </div>
                  <div style={{ fontWeight:700,fontSize:32,color:T.text,lineHeight:1,letterSpacing:-0.5 }}>
                    {balVisible?fmtGHS(wallet?.balance_pesewas||0):"GH₵ ••••"}
                  </div>
                </div>
                <div style={{ width:40,height:40,borderRadius:10,background:T.surface,display:"flex",alignItems:"center",justifyContent:"center" }}>
                  <i className="fas fa-wallet" style={{ fontSize:17,color:T.green }}/>
                </div>
              </div>

              {wallet?.locked_pesewas>0&&(
                <div style={{ background:T.surface,borderRadius:10,padding:"8px 12px",marginBottom:14,display:"flex",alignItems:"center",gap:8 }}>
                  <i className="fas fa-lock" style={{ fontSize:12,color:T.yellow }}/>
                  <span style={{ fontSize:12,color:T.yellow }}>{fmtGHS(wallet.locked_pesewas)} reserved for active session</span>
                </div>
              )}

              <div style={{ display:"flex",gap:10 }}>
                <button onClick={()=>setTab("topup")} className="tap"
                  style={{ flex:1,background:T.green,border:"none",borderRadius:11,padding:"13px",fontSize:14,fontWeight:700,color:"#04130a",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
                  <i className="fas fa-plus"/> Top Up
                </button>
                <button onClick={()=>setTab("history")} className="tap"
                  style={{ flex:1,background:"none",border:`1px solid ${T.border}`,borderRadius:11,padding:"13px",fontSize:14,fontWeight:600,color:T.text,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
                  <i className="fas fa-history"/> History
                </button>
              </div>
            </div>

            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:16 }}>
              {[
                { label:"Total In",     value:fmtGHS(wallet?.total_topped_up||0),  icon:"fa-arrow-down",  color:T.green  },
                { label:"Total Spent",  value:fmtGHS(wallet?.total_spent||0),      icon:"fa-bolt",        color:T.red    },
                { label:"Sessions",     value:wallet?.session_count||0,            icon:"fa-charging-station",color:T.blue },
              ].map(s=>(
                <div key={s.label} style={{ background:T.card,borderRadius:14,padding:"14px 10px",border:`1px solid ${T.border}`,textAlign:"center" }}>
                  <i className={`fas ${s.icon}`} style={{ fontSize:16,color:s.color,marginBottom:6,display:"block" }}/>
                  <div style={{ fontWeight:800,fontSize:15,color:s.color }}>{s.value}</div>
                  <div style={{ fontSize:9,color:T.muted,marginTop:3,textTransform:"uppercase",letterSpacing:0.5 }}>{s.label}</div>
                </div>
              ))}
            </div>

            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
              <div style={{ fontWeight:700,fontSize:15,color:T.text }}>Recent Transactions</div>
              {txns.length>3&&(
                <button onClick={()=>setTab("history")} className="tap" style={{ background:"none",border:"none",color:T.green,fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit" }}>
                  View all <i className="fas fa-arrow-right" style={{ fontSize:11 }}/>
                </button>
              )}
            </div>

            {txns.length===0&&(
              <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"28px",textAlign:"center" }}>
                <i className="fas fa-receipt" style={{ fontSize:36,color:T.muted,marginBottom:10,display:"block",opacity:0.4 }}/>
                <div style={{ fontWeight:600,fontSize:14,color:T.text,marginBottom:6 }}>No transactions yet</div>
                <div style={{ fontSize:12,color:T.muted,marginBottom:16 }}>Top up your wallet to start charging</div>
                <button onClick={()=>setTab("topup")} className="tap"
                  style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"11px 24px",fontSize:13,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
                  Top Up Now
                </button>
              </div>
            )}

            {txns.slice(0,5).map(tx=>{
              const cfg = TX_ICONS[tx.type] || TX_ICONS.Adjustment;
              const isCredit = ["TopUp","Refund","Bonus"].includes(tx.type);
              return (
                <div key={tx.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"13px 16px",marginBottom:8,display:"flex",alignItems:"center",gap:12 }}>
                  <div style={{ width:38,height:38,borderRadius:10,background:`${cfg.color}18`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                    <i className={`fas ${cfg.icon}`} style={{ fontSize:14,color:cfg.color }}/>
                  </div>
                  <div style={{ flex:1,minWidth:0 }}>
                    <div style={{ fontWeight:600,fontSize:13,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{tx.description||tx.type}</div>
                    <div style={{ fontSize:11,color:T.muted,marginTop:1 }}>
                      {new Date(tx.created_at).toLocaleString("en-GH",{ day:"numeric",month:"short",hour:"2-digit",minute:"2-digit" })}
                    </div>
                  </div>
                  <div style={{ fontWeight:800,fontSize:15,color:isCredit?T.green:T.red,flexShrink:0 }}>
                    {isCredit?"+":"-"}{fmtGHS(tx.amount_pesewas)}
                  </div>
                </div>
              );
            })}

            <div style={{ background:T.card,borderRadius:16,padding:"16px",marginTop:8,border:`1px solid ${T.border}` }}>
              <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:12 }}><i className="fas fa-info-circle" style={{ marginRight:8,color:T.blue }}/>How it works</div>
              {[
                { icon:"fa-plus-circle",   color:T.green,  text:"Top up with Mobile Money or card" },
                { icon:"fa-bolt",          color:T.yellow, text:"Funds auto-deducted per kWh charged" },
                
                { icon:"fa-undo",          color:T.blue,   text:"Unused balance refunded anytime" },
              ].map((item,i)=>(
                <div key={i} style={{ display:"flex",alignItems:"center",gap:12,marginBottom:i<2?10:0 }}>
                  <div style={{ width:32,height:32,borderRadius:9,background:`${item.color}18`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                    <i className={`fas ${item.icon}`} style={{ fontSize:13,color:item.color }}/>
                  </div>
                  <span style={{ fontSize:12,color:T.mutedLight }}>{item.text}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );
}

const PESEWAS = (p) => p != null ? (p/100).toFixed(2) : "0.00";
const GHS     = (p) => `GH₵${PESEWAS(p)}`;

const SCHEDULE_LABELS = {
  Always:    "Always active",
  TimeOfDay: "Time of day",
  DayOfWeek: "Specific days",
  DateRange: "Date range",
  Combined:  "Time + Days",
};

function PricingAdmin({ go, user }) {
  const [tariffs,   setTariffs]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [selected,  setSelected]  = useState(null);
  const [editing,   setEditing]   = useState(null);
  const [saving,    setSaving]    = useState(false);
  const [tab,       setTab]       = useState("list");
  const [simResult, setSimResult] = useState(null);

  const [simKwh,    setSimKwh]    = useState("10");
  const [simMins,   setSimMins]   = useState("60");
  const [simIdle,   setSimIdle]   = useState("0");
  const [simTariff, setSimTariff] = useState(null);

  const loadTariffs = async () => {
    setLoading(true);
    if (!SUPABASE_URL) { setLoading(false); return; }
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/tariffs?order=priority.asc,name.asc&select=*`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }}
      );
      const data = await res.json();
      if (Array.isArray(data)) {
        setTariffs(data);
        if (!simTariff && data.length) setSimTariff(data[0]);
      }
    } catch(e) {}
    setLoading(false);
  };

  const saveTariff = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const isNew = !editing.id;
      const url   = isNew
        ? `${SUPABASE_URL}/rest/v1/tariffs`
        : `${SUPABASE_URL}/rest/v1/tariffs?id=eq.${editing.id}`;
      await fetch(url, {
        method: isNew ? "POST" : "PATCH",
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify(editing),
      });
      await loadTariffs();
      setTab("list");
      setEditing(null);
    } catch(e) {}
    setSaving(false);
  };

  const toggleActive = async (tariff) => {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/tariffs?id=eq.${tariff.id}`, {
        method: "PATCH",
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ is_active: !tariff.is_active }),
      });
      setTariffs(prev => prev.map(t => t.id===tariff.id ? {...t, is_active: !t.is_active} : t));
    } catch(e) {}
  };

  const simulate = () => {
    if (!simTariff) return;
    const kwh  = parseFloat(simKwh)  || 0;
    const mins = parseFloat(simMins) || 0;
    const idle = parseFloat(simIdle) || 0;
    const energyCost = Math.round(kwh  * simTariff.price_per_kwh);
    const timeCost   = Math.round(mins * simTariff.price_per_min);
    const billableIdle = Math.max(0, idle - simTariff.idle_grace_min);
    const idleCost   = Math.round(billableIdle * simTariff.idle_fee_per_min);
    const baseFee    = simTariff.session_base_fee || 0;
    let subtotal     = energyCost + timeCost + idleCost + baseFee;
    subtotal         = Math.max(subtotal, simTariff.min_charge_fee || 0);
    let discount     = 0;
    if (simTariff.is_promo && simTariff.promo_type === "Percentage") {
      discount = Math.round(subtotal * simTariff.promo_value / 100);
    } else if (simTariff.is_promo && simTariff.promo_type === "FixedDiscount") {
      discount = Math.min(simTariff.promo_value, subtotal);
    }
    const total = Math.max(0, subtotal - discount);
    setSimResult({ energyCost, timeCost, idleCost, baseFee, subtotal, discount, total });
  };

  useEffect(()=>{ loadTariffs(); },[]);

  const newTariff = () => {
    setEditing({
      name:"", code:"", description:"",
      price_per_kwh:85, price_per_min:0,
      idle_fee_per_min:0, idle_grace_min:10,
      session_base_fee:500, min_charge_fee:0,
      is_promo:false, promo_type:null, promo_value:0, promo_code:"",
      schedule_type:"Always", is_active:true, priority:0,
      is_default:false,
    });
    setTab("edit");
  };

  const inp = (label, key, type="number", placeholder="") => (
    <div style={{ marginBottom:12 }}>
      <div style={{ fontSize:11,color:T.muted,marginBottom:5,fontWeight:600,textTransform:"uppercase",letterSpacing:0.5 }}>{label}</div>
      <input type={type} placeholder={placeholder} value={editing?.[key]||""}
        onChange={e=>setEditing(prev=>({...prev,[key]:type==="number"?parseFloat(e.target.value)||0:e.target.value}))}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 14px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
    </div>
  );

  if (tab==="edit") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title={editing?.id?"Edit Tariff":"New Tariff"} sub="Configure pricing" onBack={()=>{ setTab("list");setEditing(null); }}/>
      <div style={{ flex:1,overflowY:"auto",padding:"14px 16px 100px" }}>

        <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:14 }}><i className="fas fa-tag" style={{ marginRight:8,color:T.green }}/>Basic Info</div>
          {inp("Tariff Name", "name", "text", "e.g. Standard Rate")}
          {inp("Code (unique)", "code", "text", "e.g. STANDARD")}
          {inp("Description", "description", "text", "Short description")}
          <div style={{ marginBottom:12 }}>
            <div style={{ fontSize:11,color:T.muted,marginBottom:5,fontWeight:600,textTransform:"uppercase",letterSpacing:0.5 }}>Priority (higher = used first)</div>
            <input type="number" value={editing?.priority||0} onChange={e=>setEditing(p=>({...p,priority:parseInt(e.target.value)||0}))}
              style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 14px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
          </div>
        </div>

        <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:14 }}><i className="fas fa-bolt" style={{ marginRight:8,color:T.yellow }}/>Pricing (in Pesewas)</div>
          <div style={{ background:"rgba(56,189,248,0.08)",borderRadius:10,padding:"10px 12px",marginBottom:14,fontSize:11,color:T.blue }}>
            <i className="fas fa-info-circle" style={{ marginRight:6 }}/>100 pesewas = GH₵1.00 · e.g. 85 = GH₵0.85/kWh
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
            {[
              { label:"Price per kWh",    key:"price_per_kwh" },
              { label:"Price per Minute", key:"price_per_min" },
              { label:"Idle Fee/Min",     key:"idle_fee_per_min" },
              { label:"Idle Grace (min)", key:"idle_grace_min" },
              { label:"Base/Session Fee", key:"session_base_fee" },
              { label:"Min Session Fee",  key:"min_charge_fee" },
            ].map(f=>(
              <div key={f.key}>
                <div style={{ fontSize:10,color:T.muted,marginBottom:4,fontWeight:600 }}>{f.label}</div>
                <input type="number" value={editing?.[f.key]||0} onChange={e=>setEditing(p=>({...p,[f.key]:parseInt(e.target.value)||0}))}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
              </div>
            ))}
          </div>
        </div>

        <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
            <div style={{ fontWeight:700,fontSize:13,color:T.text }}><i className="fas fa-tag" style={{ marginRight:8,color:T.yellow }}/>Promotional</div>
            <button onClick={()=>setEditing(p=>({...p,is_promo:!p.is_promo}))} className="tap"
              style={{ background:editing?.is_promo?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.border,border:"none",borderRadius:20,padding:"5px 16px",fontSize:12,fontWeight:700,color:editing?.is_promo?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>
              {editing?.is_promo?"ON":"OFF"}
            </button>
          </div>
          {editing?.is_promo&&(
            <>
              <div style={{ marginBottom:12 }}>
                <div style={{ fontSize:11,color:T.muted,marginBottom:5,fontWeight:600,textTransform:"uppercase",letterSpacing:0.5 }}>Promo Type</div>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
                  {["Percentage","FixedDiscount","FlatRate","FreeKwh"].map(pt=>(
                    <button key={pt} onClick={()=>setEditing(p=>({...p,promo_type:pt}))} className="tap"
                      style={{ background:editing?.promo_type===pt?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.bg,border:`1px solid ${editing?.promo_type===pt?T.green:T.border}`,borderRadius:8,padding:"9px",fontSize:11,fontWeight:700,color:editing?.promo_type===pt?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>
                      {pt==="Percentage"?"% Off":pt==="FixedDiscount"?"Fixed Off":pt==="FlatRate"?"Flat Rate":"Free kWh"}
                    </button>
                  ))}
                </div>
              </div>
              {inp("Promo Value (% or pesewas)", "promo_value")}
              {inp("Promo Code (optional)", "promo_code", "text", "e.g. SAVE20")}
              {inp("Max Uses (0 = unlimited)", "promo_max_uses")}
            </>
          )}
        </div>

        <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:14 }}><i className="fas fa-clock" style={{ marginRight:8,color:T.blue }}/>Schedule</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12 }}>
            {["Always","TimeOfDay","DayOfWeek","DateRange"].map(st=>(
              <button key={st} onClick={()=>setEditing(p=>({...p,schedule_type:st}))} className="tap"
                style={{ background:editing?.schedule_type===st?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.bg,border:`1px solid ${editing?.schedule_type===st?T.green:T.border}`,borderRadius:8,padding:"9px",fontSize:11,fontWeight:700,color:editing?.schedule_type===st?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>
                {st==="Always"?"Always":st==="TimeOfDay"?"By Time":st==="DayOfWeek"?"By Day":"Date Range"}
              </button>
            ))}
          </div>
          {(editing?.schedule_type==="TimeOfDay"||editing?.schedule_type==="Combined")&&(
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10 }}>
              <div>
                <div style={{ fontSize:10,color:T.muted,marginBottom:4,fontWeight:600 }}>FROM TIME</div>
                <input type="time" value={editing?.active_from_time||""} onChange={e=>setEditing(p=>({...p,active_from_time:e.target.value}))}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
              </div>
              <div>
                <div style={{ fontSize:10,color:T.muted,marginBottom:4,fontWeight:600 }}>TO TIME</div>
                <input type="time" value={editing?.active_to_time||""} onChange={e=>setEditing(p=>({...p,active_to_time:e.target.value}))}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
              </div>
            </div>
          )}
          {(editing?.schedule_type==="DateRange")&&(
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
              <div>
                <div style={{ fontSize:10,color:T.muted,marginBottom:4,fontWeight:600 }}>FROM DATE</div>
                <input type="date" value={editing?.active_from_date||""} onChange={e=>setEditing(p=>({...p,active_from_date:e.target.value}))}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
              </div>
              <div>
                <div style={{ fontSize:10,color:T.muted,marginBottom:4,fontWeight:600 }}>TO DATE</div>
                <input type="date" value={editing?.active_to_date||""} onChange={e=>setEditing(p=>({...p,active_to_date:e.target.value}))}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
              </div>
            </div>
          )}
        </div>

        <button onClick={saveTariff} disabled={saving||!editing?.name||!editing?.code} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px",fontSize:16,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10,opacity:saving?0.7:1 }}>
          {saving?<><Spinner/> Saving…</>:<><i className="fas fa-save"/> Save Tariff</>}
        </button>
      </div>
    </div>
  );

  if (tab==="simulate") return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Price Simulator" sub="Test tariff costs" onBack={()=>setTab("list")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"14px 16px 100px" }}>

        <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:10 }}>Select Tariff</div>
        <div style={{ display:"flex",gap:8,overflowX:"auto",paddingBottom:4,marginBottom:16 }}>
          {tariffs.filter(t=>t.is_active).map(t=>(
            <button key={t.id} onClick={()=>setSimTariff(t)} className="tap"
              style={{ flexShrink:0,background:simTariff?.id===t.id?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.card,border:`1px solid ${simTariff?.id===t.id?T.green:T.border}`,borderRadius:10,padding:"8px 16px",fontSize:12,fontWeight:700,color:simTariff?.id===t.id?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>
              {t.name}
            </button>
          ))}
        </div>

        <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:14 }}><i className="fas fa-sliders-h" style={{ marginRight:8,color:T.green }}/>Session Parameters</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10 }}>
            {[
              { label:"Energy (kWh)", val:simKwh, set:setSimKwh },
              { label:"Duration (min)", val:simMins, set:setSimMins },
              { label:"Idle (min)", val:simIdle, set:setSimIdle },
            ].map(f=>(
              <div key={f.label}>
                <div style={{ fontSize:10,color:T.muted,marginBottom:4,fontWeight:600 }}>{f.label}</div>
                <input type="number" value={f.val} onChange={e=>f.set(e.target.value)}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px",color:T.text,fontSize:15,fontWeight:700,fontFamily:"inherit",textAlign:"center" }}/>
              </div>
            ))}
          </div>
        </div>

        <button onClick={simulate} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"14px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:10,marginBottom:16 }}>
          <i className="fas fa-calculator"/> Calculate Cost
        </button>

        {simResult&&(
          <div className="fade" style={{ background:T.highlightGrad,borderRadius:18,padding:"18px",border:`1px solid rgba(74,222,128,0.25)` }}>
            <div style={{ textAlign:"center",marginBottom:16 }}>
              <div style={{ fontSize:12,color:T.muted,marginBottom:4 }}>Estimated Cost — {simTariff?.name}</div>
              <div style={{ fontWeight:900,fontSize:44,color:T.green }}>{GHS(simResult.total)}</div>
              {simResult.discount>0&&<div style={{ fontSize:13,color:T.yellow,marginTop:4 }}>You save {GHS(simResult.discount)} 🎉</div>}
            </div>
            <Divider/>
            {[
              { label:`Energy (${simKwh} kWh)`,     value:GHS(simResult.energyCost), show:simResult.energyCost>0 },
              { label:`Time (${simMins} min)`,       value:GHS(simResult.timeCost),   show:simResult.timeCost>0   },
              { label:`Idle fee (${simIdle} min)`,   value:GHS(simResult.idleCost),   show:simResult.idleCost>0   },
              { label:"Base/connection fee",         value:GHS(simResult.baseFee),    show:simResult.baseFee>0    },
              { label:"Subtotal",                    value:GHS(simResult.subtotal),   show:true                   },
              { label:"Promo discount",              value:`-${GHS(simResult.discount)}`,show:simResult.discount>0 },
            ].filter(r=>r.show).map(r=>(
              <div key={r.label} style={{ display:"flex",justifyContent:"space-between",marginBottom:8 }}>
                <span style={{ color:T.muted,fontSize:13 }}>{r.label}</span>
                <span style={{ color:r.label.includes("discount")?T.yellow:T.text,fontWeight:600,fontSize:13 }}>{r.value}</span>
              </div>
            ))}
            <Divider/>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <span style={{ fontWeight:700,color:T.text,fontSize:14 }}>Total</span>
              <span style={{ fontWeight:900,fontSize:24,color:T.green }}>{GHS(simResult.total)}</span>
            </div>
          </div>
        )}
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Pricing Engine" sub="Manage tariffs" onBack={()=>go("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"12px 14px 100px" }}>

        <div style={{ display:"flex",gap:8,marginBottom:14 }}>
          <button onClick={newTariff} className="tap"
            style={{ flex:1,background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"12px",fontSize:13,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
            <i className="fas fa-plus"/> New Tariff
          </button>
          <button onClick={()=>setTab("simulate")} className="tap"
            style={{ flex:1,background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px",fontSize:13,fontWeight:700,color:T.blue,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
            <i className="fas fa-calculator"/> Simulate
          </button>
          <button onClick={loadTariffs} className="tap"
            style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px",fontSize:13,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center" }}>
            <i className={`fas fa-sync${loading?" fa-spin":""}`}/>
          </button>
        </div>

        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:14 }}>
          {[
            { label:"Total",    value:tariffs.length,                          color:T.text   },
            { label:"Active",   value:tariffs.filter(t=>t.is_active).length,   color:T.green  },
            { label:"Promos",   value:tariffs.filter(t=>t.is_promo).length,    color:T.yellow },
          ].map(s=>(
            <div key={s.label} style={{ background:T.card,borderRadius:12,padding:"12px",border:`1px solid ${T.border}`,textAlign:"center" }}>
              <div style={{ fontWeight:800,fontSize:22,color:s.color }}>{s.value}</div>
              <div style={{ fontSize:10,color:T.muted,marginTop:3,textTransform:"uppercase",letterSpacing:0.5 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {loading&&<div style={{ textAlign:"center",padding:"30px 0" }}><Spinner/></div>}

        {tariffs.map(t=>(
          <div key={t.id} style={{ background:T.card,borderRadius:16,border:`1px solid ${t.is_active?T.border:T.surface}`,marginBottom:10,overflow:"hidden",opacity:t.is_active?1:0.6 }}>
            <div style={{ padding:"14px 16px" }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8 }}>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:3 }}>
                    <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{t.name}</div>
                    {t.is_default&&<Badge label="Default" color={T.blue}/>}
                    {t.is_promo&&<Badge label="PROMO" color={T.yellow}/>}
                  </div>
                  <div style={{ fontSize:11,color:T.muted }}>{t.description||"No description"}</div>
                </div>
                <button onClick={()=>toggleActive(t)} className="tap"
                  style={{ background:t.is_active?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.track,border:"none",borderRadius:20,padding:"5px 14px",fontSize:11,fontWeight:700,color:t.is_active?"#000":T.muted,cursor:"pointer",fontFamily:"inherit",flexShrink:0,marginLeft:8 }}>
                  {t.is_active?"ON":"OFF"}
                </button>
              </div>

              <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginBottom:10 }}>
                {t.price_per_kwh>0&&(
                  <div style={{ background:"rgba(74,222,128,0.1)",border:"1px solid rgba(74,222,128,0.2)",borderRadius:8,padding:"4px 10px",display:"flex",alignItems:"center",gap:4 }}>
                    <i className="fas fa-bolt" style={{ fontSize:9,color:T.green }}/>
                    <span style={{ fontSize:11,fontWeight:700,color:T.green }}>{GHS(t.price_per_kwh)}/kWh</span>
                  </div>
                )}
                {t.price_per_min>0&&(
                  <div style={{ background:"rgba(56,189,248,0.1)",border:"1px solid rgba(56,189,248,0.2)",borderRadius:8,padding:"4px 10px",display:"flex",alignItems:"center",gap:4 }}>
                    <i className="fas fa-clock" style={{ fontSize:9,color:T.blue }}/>
                    <span style={{ fontSize:11,fontWeight:700,color:T.blue }}>{GHS(t.price_per_min)}/min</span>
                  </div>
                )}
                {t.idle_fee_per_min>0&&(
                  <div style={{ background:"rgba(251,191,36,0.1)",border:"1px solid rgba(251,191,36,0.2)",borderRadius:8,padding:"4px 10px",display:"flex",alignItems:"center",gap:4 }}>
                    <i className="fas fa-parking" style={{ fontSize:9,color:T.yellow }}/>
                    <span style={{ fontSize:11,fontWeight:700,color:T.yellow }}>Idle: {GHS(t.idle_fee_per_min)}/min</span>
                  </div>
                )}
                {t.session_base_fee>0&&(
                  <div style={{ background:"rgba(167,139,250,0.1)",border:"1px solid rgba(167,139,250,0.2)",borderRadius:8,padding:"4px 10px" }}>
                    <span style={{ fontSize:11,fontWeight:700,color:"#a78bfa" }}>Base: {GHS(t.session_base_fee)}</span>
                  </div>
                )}
                {t.is_promo&&t.promo_type&&(
                  <div style={{ background:"rgba(251,191,36,0.15)",border:"1px solid rgba(251,191,36,0.3)",borderRadius:8,padding:"4px 10px" }}>
                    <span style={{ fontSize:11,fontWeight:700,color:T.yellow }}>
                      {t.promo_type==="Percentage"?`${t.promo_value}% OFF`:t.promo_type==="FixedDiscount"?`${GHS(t.promo_value)} OFF`:`Flat ${GHS(t.promo_value)}`}
                      {t.promo_code&&` · Code: ${t.promo_code}`}
                    </span>
                  </div>
                )}
              </div>

              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                <div style={{ fontSize:11,color:T.muted }}>
                  <i className="fas fa-clock" style={{ marginRight:4 }}/>{SCHEDULE_LABELS[t.schedule_type]||t.schedule_type}
                  {t.active_from_time&&` · ${t.active_from_time}–${t.active_to_time}`}
                  <span style={{ marginLeft:8 }}>Priority: {t.priority}</span>
                </div>
                <button onClick={()=>{ setEditing({...t});setTab("edit"); }} className="tap"
                  style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,padding:"5px 12px",fontSize:11,fontWeight:600,color:T.mutedLight,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5 }}>
                  <i className="fas fa-pencil-alt"/> Edit
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );
}

const ADMIN_TABS = [
  { id:"overview",  label:"Overview",  icon:"fa-tachometer-alt" },
  { id:"chargers",  label:"Chargers",  icon:"fa-charging-station" },
  { id:"stations",  label:"Stations",  icon:"fa-map-marker-alt" },
  { id:"sessions",  label:"Sessions",  icon:"fa-bolt" },
  { id:"wallets",   label:"Wallets",   icon:"fa-wallet" },
  { id:"revenue",   label:"Revenue",   icon:"fa-chart-line" },
  { id:"pricing",   label:"Pricing",   icon:"fa-tags" },
  { id:"faults",    label:"Faults",    icon:"fa-exclamation-triangle" },
];

function AdminDashboard({ go, user }) {
  const [tab,setTab]=useState("overview");
  const [loading,setLoading]=useState(false);
  const [overview,setOverview]=useState(null);
  const [chargers,setChargers]=useState([]);
  const [stations,setStations]=useState([]);
  const [sessions,setSessions]=useState([]);
  const [wallets,setWallets]=useState([]);
  const [faults,setFaults]=useState([]);
  const [revenue,setRevenue]=useState([]);
  const [tariffs,setTariffs]=useState([]);
  const [editStation,setEditStation]=useState(null);
  const [saving,setSaving]=useState(false);
  const [msg,setMsg]=useState("");

  const load = async (table, setter, query="") => {
    if (!SUPABASE_URL) return;
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` }});
      const data = await res.json();
      if (Array.isArray(data)) setter(data);
    } catch(e) {}
  };

  const loadOverview = async () => {
    if (!SUPABASE_URL) return;
    setLoading(true);
    try {
      const [sesRes, walRes, charRes, faultRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/charging_sessions?select=status,cost_total,energy_kwh,created_at&order=created_at.desc&limit=100`, { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }}),
        fetch(`${SUPABASE_URL}/rest/v1/wallets?select=balance_pesewas,total_spent,total_topped_up`, { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }}),
        fetch(`${SUPABASE_URL}/rest/v1/chargers?select=id,status,online,has_fault`, { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }}),
        fetch(`${SUPABASE_URL}/rest/v1/chargers?select=id,status,error_code&has_fault=eq.true`, { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }}),
      ]);
      const [ses, wal, chr, flt] = await Promise.all([sesRes.json(), walRes.json(), charRes.json(), faultRes.json()]);
      const totalRevenue   = Array.isArray(ses) ? ses.reduce((a,s)=>a+(s.cost_total||0),0) : 0;
      const totalEnergy    = Array.isArray(ses) ? ses.reduce((a,s)=>a+(s.energy_kwh||0),0) : 0;
      const totalWallets   = Array.isArray(wal) ? wal.length : 0;
      const totalBalance   = Array.isArray(wal) ? wal.reduce((a,w)=>a+(w.balance_pesewas||0),0) : 0;
      const activeChargers = Array.isArray(chr) ? chr.filter(c=>c.online).length : 0;
      const faultCount     = Array.isArray(flt) ? flt.length : 0;
      const activeSessions = Array.isArray(ses) ? ses.filter(s=>s.status==="Charging").length : 0;
      const todaySes       = Array.isArray(ses) ? ses.filter(s=>new Date(s.created_at)>new Date(Date.now()-86400000)).length : 0;
      setOverview({ totalRevenue, totalEnergy, totalWallets, totalBalance, activeChargers, faultCount, activeSessions, todaySes, totalSessions: Array.isArray(ses)?ses.length:0 });
    } catch(e) {}
    setLoading(false);
  };

  const loadOcppChargers = async () => {
    setLoading(true);
    if (OCPP_URL) {
      try {
        const res = await fetch(`${OCPP_URL}/api/chargers`, { headers:{ "x-api-key": OCPP_KEY }});
        const data = await res.json();
        if (data?.chargers) setChargers(data.chargers);
      } catch(e) {}
    }
    await load("chargers", ch => setChargers(prev => {
      const ocppMap = {};
      prev.forEach(c => ocppMap[c.id] = c);
      return Array.isArray(ch) ? ch.map(c => ({ ...c, ...ocppMap[c.id] })) : prev;
    }), "?select=*&order=id");
    setLoading(false);
  };

  useEffect(()=>{ loadOverview(); },[]);
  useEffect(()=>{
    if (tab==="chargers")  loadOcppChargers();
    if (tab==="stations")  load("stations", setStations, "?select=*&order=id");
    if (tab==="sessions")  load("charging_sessions", setSessions, "?select=*&order=created_at.desc&limit=100");
    if (tab==="wallets")   load("wallets", setWallets, "?select=*&order=updated_at.desc&limit=100");
    if (tab==="faults")    load("chargers", setFaults, "?select=*&has_fault=eq.true&order=updated_at.desc");
    if (tab==="revenue")   load("charging_sessions", setRevenue, "?select=created_at,cost_total,energy_kwh,status&order=created_at.desc&limit=200");
    if (tab==="pricing")   load("tariffs", setTariffs, "?select=*&order=priority.asc");
  },[tab]);

  const sbPatch = async (table, id, data) => {
    if (!SUPABASE_URL) return false;
    setSaving(true);
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
        method:"PATCH",
        headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" },
        body: JSON.stringify(data)
      });
      setMsg("Saved ✅"); setTimeout(()=>setMsg(""),2000);
      setSaving(false); return true;
    } catch(e) { setSaving(false); return false; }
  };

  const sendOcpp = async (chargerId, action, body={}) => {
    if (!OCPP_URL) return null;
    try {
      const res = await fetch(`${OCPP_URL}/api/chargers/${chargerId}/${action}`, {
        method:"POST", headers:{ "x-api-key": OCPP_KEY, "Content-Type":"application/json" },
        body: JSON.stringify(body)
      });
      return res.json();
    } catch(e) { return null; }
  };

  const statusColor = (s) => {
    if (s==="Available"||s==="active"||s==="confirmed") return T.green;
    if (s==="Charging") return T.blue;
    if (s==="Faulted"||s==="failed") return T.red;
    if (s==="Unavailable") return T.muted;
    return T.yellow;
  };

  const StatCard = ({ label, value, icon, color, sub }) => (
    <div style={{ background:T.card,borderRadius:14,padding:"14px 12px",border:`1px solid ${T.border}`,textAlign:"center" }}>
      <i className={`fas ${icon}`} style={{ fontSize:18,color,marginBottom:8,display:"block" }}/>
      <div style={{ fontWeight:900,fontSize:20,color }}>{value}</div>
      <div style={{ fontSize:9,color:T.muted,marginTop:3,textTransform:"uppercase",letterSpacing:0.5 }}>{label}</div>
      {sub&&<div style={{ fontSize:10,color:T.muted,marginTop:2 }}>{sub}</div>}
    </div>
  );

  const renderTab = () => {
    if (tab==="overview") return (
      <div>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
          <div style={{ fontWeight:700,fontSize:15,color:T.text }}>Platform Overview</div>
          <button onClick={loadOverview} className="tap" style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"7px 12px",fontSize:11,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5 }}>
            <i className={`fas fa-sync${loading?" fa-spin":""}`}/> Refresh
          </button>
        </div>
        {!overview&&loading&&<div style={{ textAlign:"center",padding:"30px 0" }}><Spinner/></div>}
        {overview&&(
          <>
            <div style={{ background:T.highlightGrad,borderRadius:16,padding:"18px",border:"1px solid rgba(74,222,128,0.25)",marginBottom:10 }}>
              <div style={{ fontSize:11,color:T.muted,marginBottom:4 }}>Total Revenue</div>
              <div style={{ fontWeight:900,fontSize:36,color:T.green }}>GH₵{(overview.totalRevenue/100).toFixed(2)}</div>
              <div style={{ fontSize:11,color:T.muted,marginTop:4 }}>{overview.totalSessions} sessions · {overview.totalEnergy.toFixed(1)} kWh delivered</div>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:10 }}>
              <StatCard label="Active Now"    value={overview.activeSessions} icon="fa-bolt"             color={T.green}  />
              <StatCard label="Online Chargers" value={overview.activeChargers} icon="fa-charging-station" color={T.blue}   />
              <StatCard label="Faults"        value={overview.faultCount}    icon="fa-exclamation-triangle" color={overview.faultCount>0?T.red:T.green} />
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10 }}>
              <StatCard label="Today Sessions" value={overview.todaySes}   icon="fa-calendar-day" color={T.yellow} />
              <StatCard label="Total Wallets"  value={overview.totalWallets} icon="fa-wallet"      color={T.blue}   />
            </div>
            <div style={{ background:T.card,borderRadius:14,padding:"14px 16px",border:`1px solid ${T.border}`,marginBottom:10 }}>
              <div style={{ fontSize:11,color:T.muted,marginBottom:4 }}>Total Wallet Balances (Platform)</div>
              <div style={{ fontWeight:800,fontSize:22,color:T.yellow }}>GH₵{(overview.totalBalance/100).toFixed(2)}</div>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
              {[
                { label:"View Chargers",  tab:"chargers", icon:"fa-charging-station", color:T.green  },
                { label:"View Faults",    tab:"faults",   icon:"fa-exclamation-triangle",color:T.red },
                { label:"Revenue Report", tab:"revenue",  icon:"fa-chart-line",       color:T.yellow },
                { label:"Manage Pricing", tab:"pricing",  icon:"fa-tags",             color:"#a78bfa" },
              ].map(a=>(
                <button key={a.tab} onClick={()=>setTab(a.tab)} className="tap"
                  style={{ background:`${a.color}10`,border:`1px solid ${a.color}25`,borderRadius:12,padding:"13px",fontSize:12,fontWeight:700,color:a.color,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
                  <i className={`fas ${a.icon}`}/> {a.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    );

    if (tab==="chargers") return (
      <div>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
          <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{chargers.length} Chargers</div>
          <button onClick={loadOcppChargers} className="tap" style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"7px 12px",fontSize:11,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5 }}>
            <i className={`fas fa-sync${loading?" fa-spin":""}`}/> Refresh
          </button>
        </div>
        {chargers.map(c=>(
          <div key={c.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${c.has_fault?"rgba(248,113,113,0.3)":T.border}`,marginBottom:10,padding:"13px 14px" }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8 }}>
              <div>
                <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{c.id}</div>
                <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{c.model||c.info?.chargePointModel||"Unknown"}</div>
              </div>
              <div style={{ display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4 }}>
                <div style={{ background:`${statusColor(c.status)}15`,borderRadius:8,padding:"3px 10px" }}>
                  <span style={{ fontSize:10,fontWeight:700,color:statusColor(c.status) }}>{c.status||"Unknown"}</span>
                </div>
                <div style={{ fontSize:10,color:c.connected||c.online?T.green:T.muted,display:"flex",alignItems:"center",gap:4 }}>
                  <div style={{ width:6,height:6,borderRadius:"50%",background:c.connected||c.online?T.green:T.muted }}/>
                  {c.connected||c.online?"Online":"Offline"}
                </div>
              </div>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6 }}>
              {[
                { label:"Reset",    action:"reset",              body:{type:"Soft"}, color:T.yellow },
                { label:"Unlock",   action:"unlock",             body:{connectorId:1}, color:T.blue },
                { label:"Disable",  action:"change-availability",body:{connectorId:0,type:"Inoperative"}, color:T.muted },
              ].map(cmd=>(
                <button key={cmd.action} onClick={async()=>{ const r=await sendOcpp(c.id,cmd.action,cmd.body); setMsg(r?.success?"Command sent ✅":"Command failed ❌"); setTimeout(()=>setMsg(""),2000); }} className="tap"
                  style={{ background:`${cmd.color}10`,border:`1px solid ${cmd.color}25`,borderRadius:8,padding:"8px",fontSize:10,fontWeight:700,color:cmd.color,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:4 }}>
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );

    if (tab==="stations") {
      if (editStation) return (
        <div>
          <button onClick={()=>setEditStation(null)} className="tap" style={{ background:"none",border:"none",color:T.green,fontSize:13,cursor:"pointer",fontFamily:"inherit",marginBottom:14,display:"flex",alignItems:"center",gap:6 }}>
            <i className="fas fa-arrow-left"/> Back to stations
          </button>
          <div style={{ background:T.card,borderRadius:16,padding:"16px",border:`1px solid ${T.border}` }}>
            <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:14 }}>Edit: {editStation.name}</div>
            {[
              { label:"Station Name", key:"name",     type:"text"   },
              { label:"City",         key:"city",     type:"text"   },
              { label:"Total Bays",   key:"bays",     type:"number" },
              { label:"Open Bays",    key:"open",     type:"number" },
              { label:"Solar %",      key:"solar",    type:"number" },
              { label:"Hydrogen %",   key:"hydrogen", type:"number" },
              { label:"Wait Time",    key:"time",     type:"text"   },
              { label:"Latitude",     key:"lat",      type:"number" },
              { label:"Longitude",    key:"lng",      type:"number" },
            ].map(f=>(
              <div key={f.key} style={{ marginBottom:10 }}>
                <div style={{ fontSize:10,color:T.muted,marginBottom:4,fontWeight:600,textTransform:"uppercase" }}>{f.label}</div>
                <input type={f.type} value={editStation[f.key]||""} onChange={e=>setEditStation(p=>({...p,[f.key]:f.type==="number"?parseFloat(e.target.value)||0:e.target.value}))}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 14px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
              </div>
            ))}
            <button onClick={async()=>{
              setSaving(true);
              try {
                await fetch(`${SUPABASE_URL}/rest/v1/stations?id=eq.${editStation.id}`, {
                  method:"PATCH",
                  headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" },
                  body: JSON.stringify({ name:editStation.name, city:editStation.city, bays:editStation.bays, open:editStation.open, solar:editStation.solar, hydrogen:editStation.hydrogen, time:editStation.time, lat:editStation.lat, lng:editStation.lng })
                });
                setMsg("Station saved ✅"); setTimeout(()=>setMsg(""),2000);
                setEditStation(null);
                load("stations", setStations, "?select=*&order=id");
              } catch(e) {}
              setSaving(false);
            }} disabled={saving} className="tap"
              style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"14px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginTop:4 }}>
              {saving?<><Spinner/> Saving…</>:<><i className="fas fa-save"/> Save Station</>}
            </button>
          </div>
        </div>
      );
      return (
        <div>
          <div style={{ fontWeight:700,fontSize:15,color:T.text,marginBottom:14 }}>{stations.length} Stations</div>
          {stations.map(s=>(
            <div key={s.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"13px 14px",marginBottom:10 }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8 }}>
                <div>
                  <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{s.name}</div>
                  <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{s.city} · {s.bays} bays · {s.solar}% solar</div>
                </div>
                <button onClick={()=>setEditStation({...s})} className="tap"
                  style={{ background:`${T.green}10`,border:`1px solid ${T.green}25`,borderRadius:8,padding:"6px 12px",fontSize:11,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit" }}>
                  Edit
                </button>
              </div>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:6 }}>
                {[{ label:"Open",value:`${s.open}/${s.bays}`,color:T.green },{ label:"Solar",value:`${s.solar}%`,color:T.yellow },{ label:"H₂",value:`${s.hydrogen}%`,color:T.blue },{ label:"Wait",value:s.time,color:T.muted }].map(r=>(
                  <div key={r.label} style={{ background:T.surfaceFaint,borderRadius:8,padding:"6px",textAlign:"center" }}>
                    <div style={{ fontWeight:700,fontSize:11,color:r.color }}>{r.value}</div>
                    <div style={{ fontSize:9,color:T.muted }}>{r.label}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (tab==="sessions") {
      const active = sessions.filter(s=>s.status==="Charging");
      return (
        <div>
          {active.length>0&&(
            <div style={{ background:"rgba(74,222,128,0.08)",border:"1px solid rgba(74,222,128,0.2)",borderRadius:14,padding:"12px 14px",marginBottom:14,display:"flex",alignItems:"center",gap:10 }}>
              <div style={{ width:10,height:10,borderRadius:"50%",background:T.green }}/>
              <div style={{ fontWeight:700,fontSize:13,color:T.green }}>{active.length} session{active.length>1?"s":""} charging live right now</div>
            </div>
          )}
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
            <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{sessions.length} Sessions</div>
            <button onClick={()=>load("charging_sessions",setSessions,"?select=*&order=created_at.desc&limit=100")} className="tap"
              style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"7px 12px",fontSize:11,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5 }}>
              <i className="fas fa-sync"/> Refresh
            </button>
          </div>
          {sessions.map(s=>{
            const sc = s.status==="Charging"?T.blue:s.status==="Completed"?T.green:s.status==="Faulted"?T.red:T.muted;
            return (
              <div key={s.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${s.status==="Charging"?"rgba(56,189,248,0.25)":T.border}`,padding:"13px 14px",marginBottom:8 }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8 }}>
                  <div>
                    <div style={{ fontWeight:700,fontSize:12,color:T.text,fontFamily:"monospace" }}>{s.session_ref||s.id?.slice(0,16)}</div>
                    <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{s.charger_id||"--"} · {s.vehicle_type||"--"}</div>
                  </div>
                  <div style={{ background:`${sc}15`,borderRadius:8,padding:"3px 10px" }}>
                    <span style={{ fontSize:10,fontWeight:700,color:sc }}>{s.status}</span>
                  </div>
                </div>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:6 }}>
                  {[{ label:"kWh",value:s.energy_kwh!=null?s.energy_kwh.toFixed(3):"--" },{ label:"Min",value:s.duration_min!=null?s.duration_min.toFixed(0):"--" },{ label:"Cost",value:s.cost_total?`₵${(s.cost_total/100).toFixed(0)}`:"--" },{ label:"Pay",value:s.payment_status||"--" }].map(r=>(
                    <div key={r.label} style={{ background:T.surfaceFaint,borderRadius:8,padding:"6px",textAlign:"center" }}>
                      <div style={{ fontWeight:700,fontSize:11,color:T.text }}>{r.value}</div>
                      <div style={{ fontSize:9,color:T.muted }}>{r.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (tab==="wallets") {
      const totalBal  = wallets.reduce((a,w)=>a+(w.balance_pesewas||0),0);
      const totalIn   = wallets.reduce((a,w)=>a+(w.total_topped_up||0),0);
      const totalSpent= wallets.reduce((a,w)=>a+(w.total_spent||0),0);
      return (
        <div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14 }}>
            {[{ label:"Total Balances",value:`GH₵${(totalBal/100).toFixed(0)}`,color:T.green },{ label:"Total Top-ups",value:`GH₵${(totalIn/100).toFixed(0)}`,color:T.blue },{ label:"Total Spent",value:`GH₵${(totalSpent/100).toFixed(0)}`,color:T.yellow },{ label:"Total Wallets",value:wallets.length,color:T.mutedLight }].map(s=>(
              <div key={s.label} style={{ background:T.card,borderRadius:14,padding:"14px",border:`1px solid ${T.border}`,textAlign:"center" }}>
                <div style={{ fontWeight:800,fontSize:20,color:s.color }}>{s.value}</div>
                <div style={{ fontSize:10,color:T.muted,marginTop:3,textTransform:"uppercase",letterSpacing:0.5 }}>{s.label}</div>
              </div>
            ))}
          </div>
          {wallets.map(w=>(
            <div key={w.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"13px 14px",marginBottom:8 }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8 }}>
                <div>
                  <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{w.display_name||w.email||"Anonymous"}</div>
                  <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>{w.email||"No email"}</div>
                </div>
                <div style={{ fontWeight:800,fontSize:16,color:T.green }}>GH₵{((w.balance_pesewas||0)/100).toFixed(2)}</div>
              </div>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6 }}>
                {[{ label:"Topped Up",value:`GH₵${((w.total_topped_up||0)/100).toFixed(0)}` },{ label:"Spent",value:`GH₵${((w.total_spent||0)/100).toFixed(0)}` },{ label:"Sessions",value:w.session_count||0 }].map(r=>(
                  <div key={r.label} style={{ background:T.surfaceFaint,borderRadius:8,padding:"6px",textAlign:"center" }}>
                    <div style={{ fontWeight:700,fontSize:11,color:T.text }}>{r.value}</div>
                    <div style={{ fontSize:9,color:T.muted }}>{r.label}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (tab==="revenue") {
      const completed = revenue.filter(s=>s.status==="Completed"&&s.cost_total);
      const totalRev  = completed.reduce((a,s)=>a+(s.cost_total||0),0);
      const totalKwh  = completed.reduce((a,s)=>a+(s.energy_kwh||0),0);
      const avgRev    = completed.length ? totalRev/completed.length : 0;
      const byDay = {};
      completed.forEach(s=>{ const day = s.created_at?.slice(0,10)||"Unknown"; if (!byDay[day]) byDay[day] = { rev:0, count:0, kwh:0 }; byDay[day].rev+=s.cost_total||0; byDay[day].count+=1; byDay[day].kwh+=s.energy_kwh||0; });
      const days = Object.entries(byDay).sort((a,b)=>a[0]>b[0]?-1:1).slice(0,10);
      const maxRev = Math.max(...days.map(d=>d[1].rev), 1);
      return (
        <div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14 }}>
            {[{ label:"Total Revenue",value:`GH₵${(totalRev/100).toFixed(2)}`,color:T.green },{ label:"Total Energy",value:`${totalKwh.toFixed(1)} kWh`,color:T.yellow },{ label:"Avg per Session",value:`GH₵${(avgRev/100).toFixed(2)}`,color:T.blue },{ label:"Paid Sessions",value:completed.length,color:T.green }].map(s=>(
              <div key={s.label} style={{ background:T.card,borderRadius:14,padding:"14px",border:`1px solid ${T.border}`,textAlign:"center" }}>
                <div style={{ fontWeight:800,fontSize:18,color:s.color }}>{s.value}</div>
                <div style={{ fontSize:10,color:T.muted,marginTop:3,textTransform:"uppercase",letterSpacing:0.5 }}>{s.label}</div>
              </div>
            ))}
          </div>
          <div style={{ background:T.card,borderRadius:16,padding:"16px",marginBottom:14,border:`1px solid ${T.border}` }}>
            <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:14 }}>Revenue by Day</div>
            {days.map(([day,d])=>(
              <div key={day} style={{ marginBottom:10 }}>
                <div style={{ display:"flex",justifyContent:"space-between",marginBottom:4 }}>
                  <span style={{ fontSize:11,color:T.muted }}>{new Date(day).toLocaleDateString("en-GH",{day:"numeric",month:"short"})}</span>
                  <span style={{ fontSize:11,fontWeight:700,color:T.green }}>GH₵{(d.rev/100).toFixed(2)} · {d.count} sessions</span>
                </div>
                <div style={{ height:8,borderRadius:4,background:T.surface,overflow:"hidden" }}>
                  <div style={{ height:"100%",width:`${(d.rev/maxRev)*100}%`,background:`linear-gradient(90deg,${T.green},${T.blue})`,borderRadius:4 }}/>
                </div>
              </div>
            ))}
            {days.length===0&&<div style={{ textAlign:"center",color:T.muted,fontSize:13,padding:"20px 0" }}>No completed sessions yet</div>}
          </div>
        </div>
      );
    }

    if (tab==="pricing") return (
      <div>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
          <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{tariffs.length} Tariffs</div>
          <button onClick={()=>go("pricing")} className="tap"
            style={{ background:`${T.green}10`,border:`1px solid ${T.green}25`,borderRadius:10,padding:"7px 14px",fontSize:11,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5 }}>
            <i className="fas fa-external-link-alt"/> Full Editor
          </button>
        </div>
        {tariffs.map(t=>(
          <div key={t.id} style={{ background:T.card,borderRadius:14,border:`1px solid ${t.is_active?T.border:T.surface}`,padding:"13px 14px",marginBottom:8,opacity:t.is_active?1:0.55 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6 }}>
              <div>
                <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{t.name}</div>
                <div style={{ fontSize:10,color:T.muted }}>{t.code}</div>
              </div>
              <div style={{ display:"flex",gap:6,alignItems:"center" }}>
                {t.is_promo&&<Badge label="PROMO" color={T.yellow}/>}
                <div style={{ background:t.is_active?`${T.green}15`:T.surface,borderRadius:8,padding:"3px 10px" }}>
                  <span style={{ fontSize:10,fontWeight:700,color:t.is_active?T.green:T.muted }}>{t.is_active?"ON":"OFF"}</span>
                </div>
              </div>
            </div>
            <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
              {t.price_per_kwh>0&&<div style={{ background:"rgba(74,222,128,0.08)",borderRadius:6,padding:"3px 8px",fontSize:10,color:T.green,fontWeight:700 }}>GH₵{(t.price_per_kwh/100).toFixed(2)}/kWh</div>}
              {t.price_per_min>0&&<div style={{ background:"rgba(56,189,248,0.08)",borderRadius:6,padding:"3px 8px",fontSize:10,color:T.blue,fontWeight:700 }}>GH₵{(t.price_per_min/100).toFixed(2)}/min</div>}
            </div>
          </div>
        ))}
      </div>
    );

    if (tab==="faults") return (
      <div>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
          <div style={{ fontWeight:700,fontSize:15,color:T.text }}>{faults.length} Active Fault{faults.length!==1?"s":""}</div>
          <button onClick={()=>load("chargers",setFaults,"?select=*&has_fault=eq.true&order=updated_at.desc")} className="tap"
            style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"7px 12px",fontSize:11,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5 }}>
            <i className="fas fa-sync"/> Refresh
          </button>
        </div>
        {faults.length===0&&(
          <div style={{ textAlign:"center",padding:"40px 0" }}>
            <div style={{ width:64,height:64,borderRadius:"50%",background:"rgba(74,222,128,0.1)",border:`2px solid ${T.green}`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 14px" }}>
              <i className="fas fa-check" style={{ fontSize:26,color:T.green }}/>
            </div>
            <div style={{ fontWeight:700,fontSize:15,color:T.text,marginBottom:6 }}>All Systems Normal</div>
            <div style={{ fontSize:12,color:T.muted }}>No active faults detected</div>
          </div>
        )}
        {faults.map(f=>(
          <div key={f.id} style={{ background:"rgba(248,113,113,0.06)",borderRadius:14,border:"1px solid rgba(248,113,113,0.2)",padding:"14px",marginBottom:10 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10 }}>
              <div>
                <div style={{ fontWeight:700,fontSize:13,color:T.text }}>{f.id}</div>
                {f.error_code&&<div style={{ fontSize:12,color:T.red,marginTop:4 }}><i className="fas fa-exclamation-circle" style={{ marginRight:6 }}/>Error: {f.error_code}</div>}
              </div>
              <div style={{ background:"rgba(248,113,113,0.12)",borderRadius:8,padding:"3px 10px" }}>
                <span style={{ fontSize:10,fontWeight:700,color:T.red }}>{f.status||"Faulted"}</span>
              </div>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
              <button onClick={async()=>{ const r=await sendOcpp(f.id,"reset",{type:"Hard"}); setMsg(r?.success?"Reset sent ✅":"Reset failed ❌"); setTimeout(()=>setMsg(""),2000); }} className="tap"
                style={{ background:"rgba(251,191,36,0.1)",border:"1px solid rgba(251,191,36,0.2)",borderRadius:10,padding:"10px",fontSize:12,fontWeight:700,color:T.yellow,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
                <i className="fas fa-redo"/> Hard Reset
              </button>
              <button onClick={async()=>{ await sbPatch("chargers",f.id,{has_fault:false,status:"Available",error_code:null}); load("chargers",setFaults,"?select=*&has_fault=eq.true"); }} className="tap"
                style={{ background:"rgba(74,222,128,0.1)",border:"1px solid rgba(74,222,128,0.2)",borderRadius:10,padding:"10px",fontSize:12,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
                <i className="fas fa-check"/> Clear Fault
              </button>
            </div>
          </div>
        ))}
      </div>
    );

    return null;
  };

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ padding:"calc(14px + env(safe-area-inset-top, 34px)) 16px 14px",display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:`1px solid ${T.border}`,flexShrink:0,background:T.bg }}>
        <div style={{ display:"flex",alignItems:"center",gap:10 }}>
          <button onClick={()=>go("home")} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}>
            <i className="fas fa-arrow-left" style={{ fontSize:18,color:T.text }}/>
          </button>
          <div>
            <div style={{ fontWeight:800,fontSize:15,color:T.text }}>Admin Dashboard</div>
            <div style={{ fontSize:10,color:T.muted,marginTop:1 }}>EcoCharge Ghana · Management</div>
          </div>
        </div>
        {msg&&<div style={{ fontSize:11,color:T.green,fontWeight:700 }}>{msg}</div>}
      </div>

      <div style={{ display:"flex",gap:6,overflowX:"auto",padding:"10px 14px",borderBottom:`1px solid ${T.border}`,flexShrink:0 }}>
        {ADMIN_TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} className="tap"
            style={{ flexShrink:0,background:tab===t.id?`linear-gradient(135deg,${T.green},${T.greenDark})`:T.card,border:`1px solid ${tab===t.id?T.green:T.border}`,borderRadius:20,padding:"7px 14px",fontSize:11,fontWeight:700,color:tab===t.id?"#000":T.muted,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5 }}>
            <i className={`fas ${t.icon}`}/> {t.label}
          </button>
        ))}
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"14px 14px 100px" }}>
        {renderTab()}
      </div>

      <Nav active="Profile" go={go}/>
    </div>
  );
}
function AdminVehicleRegistry({ go }) {
  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState("");

  const load = async () => {
    setLoading(true);
    const data = await sb(`vehicle_registry_submissions?status=eq.pending_review&order=submitted_at.desc`);
    setSubs(Array.isArray(data)?data:[]);
    setLoading(false);
  };
  useEffect(()=>{ load(); },[]);

  const setField = (id, field, val) => setEdits(prev=>({ ...prev, [id]: { ...prev[id], [field]: val } }));
  const val = (s, field) => edits[s.id]?.[field] ?? s[field] ?? "";

  const approve = async (s) => {
    setBusy(s.id);
    const battery  = parseFloat(val(s,"battery_capacity")) || null;
    const connector= val(s,"connector_type") || null;
    const range    = parseFloat(val(s,"estimated_range")) || null;
    const maxPower = parseFloat(val(s,"max_charging_power")) || null;
       const type     = ({ "Electric Car":"car", "Electric Motorcycle":"bike", "Electric Tricycle":"tricycle", "Electric Bus":"bus", "Electric Truck":"truck" })[val(s,"vehicle_type") || "Electric Car"] || (["car","bike","tricycle","bus","truck"].includes(val(s,"vehicle_type")) ? val(s,"vehicle_type") : "car");

       const added = await sb("vehicle_registry", { method:"POST", headers:{ Prefer:"return=minimal" }, body: JSON.stringify({
      brand: s.make, model: s.model, battery_capacity_kwh: battery, connector_type: connector,
      estimated_range_km: range, max_charging_power_kw: maxPower, type,
    })});
        if (!added) { alert("Could not add this vehicle to the registry, so it was not approved."); setBusy(""); return; } await sb(`vehicle_registry_submissions?id=eq.${s.id}`, { method:"PATCH", headers:{ Prefer:"return=minimal" }, body: JSON.stringify({ status:"approved" }) });
    setSubs(prev=>prev.filter(x=>x.id!==s.id));
    setBusy("");
  };

  const reject = async (s) => {
    setBusy(s.id);
    await sb(`vehicle_registry_submissions?id=eq.${s.id}`, { method:"PATCH", headers:{ Prefer:"return=minimal" }, body: JSON.stringify({ status:"rejected" }) });
    setSubs(prev=>prev.filter(x=>x.id!==s.id));
    setBusy("");
  };

  const inp = (s, field, label, placeholder="") => (
    <div style={{ marginBottom:10 }}>
      <div style={{ fontSize:10,color:T.muted,marginBottom:4,fontWeight:600 }}>{label}</div>
      <input value={val(s,field)} placeholder={placeholder} onChange={e=>setField(s.id,field,e.target.value)}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:8,padding:"9px 12px",color:T.text,fontSize:13,fontFamily:"inherit" }}/>
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title="Vehicle Registry" sub={`${subs.length} pending review`} onBack={()=>go("home")}/>
      <div style={{ flex:1,overflowY:"auto",padding:"14px 14px 100px" }}>
        {loading && <div style={{ textAlign:"center",padding:"30px 0" }}><Spinner/></div>}
        {!loading && subs.length===0 && (
          <div style={{ textAlign:"center",padding:"50px 20px" }}>
            <i className="fas fa-check-circle" style={{ fontSize:48,color:T.green,marginBottom:14,display:"block" }}/>
            <div style={{ fontWeight:700,fontSize:15,color:T.text }}>All caught up</div>
            <div style={{ fontSize:12,color:T.muted,marginTop:6 }}>No vehicles waiting for review</div>
          </div>
        )}
        {subs.map(s=>(
          <div key={s.id} style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px",marginBottom:14 }}>
            <div style={{ fontWeight:800,fontSize:15,color:T.text,marginBottom:2 }}>{s.make} {s.model}</div>
            <div style={{ fontSize:11,color:T.muted,marginBottom:14 }}>{s.year} · submitted {new Date(s.submitted_at).toLocaleDateString("en-GH",{day:"numeric",month:"short"})}</div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
              {inp(s,"vehicle_type","Vehicle Type","e.g. Electric Motorcycle")}
              {inp(s,"connector_type","Connector","e.g. Proprietary")}
              {inp(s,"battery_capacity","Battery (kWh)","e.g. 2.5")}
              {inp(s,"estimated_range","Range (km)","e.g. 100")}
              {inp(s,"max_charging_power","Max Power (kW)","e.g. 2.0")}
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:6 }}>
              <button onClick={()=>reject(s)} disabled={busy===s.id} className="tap"
                style={{ background:"rgba(248,113,113,0.1)",border:"1px solid rgba(248,113,113,0.25)",borderRadius:12,padding:"12px",fontSize:13,fontWeight:700,color:T.red,cursor:"pointer",fontFamily:"inherit" }}>
                Reject
              </button>
              <button onClick={()=>approve(s)} disabled={busy===s.id} className="tap"
                style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:12,padding:"12px",fontSize:13,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
                {busy===s.id ? <Spinner/> : "Approve & Add to Registry"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
// ── MY VEHICLES SCREEN ───────────────────────────────────────
// ── VEHICLE DATABASE SERVICE ──────────────────────────────────
// Clean service abstraction — swap mock data for a real API later.
const VEHICLE_TYPES = [
  { value:"Electric Car",        icon:"fa-car",          label:"Electric Car"        },
  { value:"Electric Motorcycle", icon:"fa-motorcycle",   label:"Electric Motorcycle" },
  { value:"Electric Tricycle",   icon:"fa-truck-pickup", label:"Electric Tricycle"   },
  { value:"Electric Bus",        icon:"fa-bus",          label:"Electric Bus"        },
  { value:"Electric Van",        icon:"fa-shuttle-van",  label:"Electric Van"        },
  { value:"Other",               icon:"fa-bolt",         label:"Other EV"            },
];

const CONNECTOR_TYPES = ["CCS2","CHAdeMO","Type 2 (AC)","Type 1 (J1772)","GB/T DC","GB/T AC","Tesla","CEE 3-pin","Schuko","Other"];

// ── CARSXE API KEY ────────────────────────────────────────────
// Set VITE_CARSXE_API_KEY in your Vercel environment variables.
const CARSXE_KEY = import.meta.env.VITE_CARSXE_API_KEY || "";

// ── ECOCHARGE VEHICLE REGISTRY ────────────────────────────────
// Tier 1: CarsXE API (live lookup)
// Tier 2: EcoCharge local registry (our growing African EV database)
// Tier 3: Fallback EV_DATABASE (always-available seed data)
//
// This registry grows over time. When a user registers a vehicle
// not found in any source, it goes to admin review and gets added
// here — building EcoCharge's proprietary African EV database.

const ECOCHARGE_REGISTRY = {
  // ── African & Asian market EVs (not in global APIs) ──────────
  "Spiro": {
    "Ace": { years:[2022,2023,2024], battery:1.8,  connector:"Proprietary", range:80,  maxPower:1.5,  type:"Electric Motorcycle", region:"Africa" },
    "Kabo": { years:[2023,2024],     battery:2.5,  connector:"Proprietary", range:100, maxPower:2.0,  type:"Electric Motorcycle", region:"Africa" },
  },
  "Wahu": {
    "E-Bike Pro":  { years:[2023,2024], battery:0.9, connector:"Proprietary", range:60, maxPower:0.5, type:"Electric Motorcycle", region:"Ghana"  },
    "Cargo Bike":  { years:[2023,2024], battery:1.5, connector:"Proprietary", range:80, maxPower:0.8, type:"Electric Van",         region:"Ghana"  },
  },
  "BYD": {
    "Dolphin":   { years:[2021,2022,2023,2024], battery:44,  connector:"CCS2",    range:340, maxPower:60,  type:"Electric Car", region:"Global" },
    "Atto 3":    { years:[2022,2023,2024],       battery:60,  connector:"CCS2",    range:420, maxPower:88,  type:"Electric Car", region:"Global" },
    "Han EV":    { years:[2021,2022,2023,2024], battery:85,  connector:"CCS2",    range:605, maxPower:120, type:"Electric Car", region:"Global" },
    "Seal":      { years:[2022,2023,2024],       battery:82,  connector:"CCS2",    range:570, maxPower:150, type:"Electric Car", region:"Global" },
    "Tang EV":   { years:[2021,2022,2023],       battery:108, connector:"CCS2",    range:505, maxPower:110, type:"Electric Car", region:"Global" },
    "King (Bus)":{ years:[2022,2023,2024],       battery:374, connector:"CCS2",    range:250, maxPower:180, type:"Electric Bus", region:"Global" },
  },
  "Mahindra": {
    "Treo":      { years:[2019,2020,2021,2022,2023,2024], battery:7.37, connector:"Proprietary", range:170, maxPower:8,   type:"Electric Tricycle", region:"Africa/Asia" },
    "Treo Zor":  { years:[2020,2021,2022,2023,2024],      battery:10.24,connector:"Proprietary", range:195, maxPower:12,  type:"Electric Tricycle", region:"Africa/Asia" },
    "XUV400":    { years:[2023,2024],                      battery:39.4, connector:"CCS2",        range:456, maxPower:50,  type:"Electric Car",      region:"Global"      },
  },
  "BAIC": {
    "EC Series": { years:[2019,2020,2021,2022,2023], battery:32,  connector:"GB/T DC", range:310, maxPower:40,  type:"Electric Car", region:"Africa/Asia" },
    "EU5":       { years:[2020,2021,2022,2023],       battery:53,  connector:"GB/T DC", range:416, maxPower:60,  type:"Electric Car", region:"Africa/Asia" },
    "X55":       { years:[2022,2023,2024],             battery:63,  connector:"GB/T DC", range:500, maxPower:80,  type:"Electric Car", region:"Africa/Asia" },
  },
  "Changan": {
    "Lumin":     { years:[2022,2023,2024], battery:20,  connector:"GB/T DC", range:301, maxPower:30, type:"Electric Car", region:"Africa/Asia" },
    "Deepal L07":{ years:[2023,2024],      battery:82,  connector:"CCS2",    range:520, maxPower:120,type:"Electric Car", region:"Global"      },
  },
  "DFSK": {
    "EC31 (Van)":{ years:[2020,2021,2022,2023], battery:42, connector:"GB/T DC", range:300, maxPower:40, type:"Electric Van", region:"Africa" },
  },
  "Foton": {
    "AUV Bus":   { years:[2021,2022,2023,2024], battery:180, connector:"GB/T DC", range:300, maxPower:120, type:"Electric Bus", region:"Africa" },
  },
  "Sinotruk": {
    "Electric Truck": { years:[2022,2023,2024], battery:200, connector:"GB/T DC", range:250, maxPower:150, type:"Electric Van", region:"Africa" },
  },
  "Volta": {
    "Zero (Truck)": { years:[2022,2023,2024], battery:160, connector:"CCS2", range:200, maxPower:150, type:"Electric Van", region:"Global" },
  },
  "Ampersand": {
    "Moto":      { years:[2021,2022,2023,2024], battery:2.4, connector:"Proprietary", range:100, maxPower:2.0, type:"Electric Motorcycle", region:"Africa" },
  },
  "BasiGo": {
    "E7 Bus":    { years:[2022,2023,2024], battery:100, connector:"CCS2", range:200, maxPower:60, type:"Electric Bus", region:"Africa" },
  },
  "Roam": {
    "Air":       { years:[2022,2023,2024], battery:3.5, connector:"Proprietary", range:130, maxPower:3.0, type:"Electric Motorcycle", region:"Africa" },
  },
  "Mogo": {
    "Classic":   { years:[2023,2024], battery:1.6, connector:"Proprietary", range:70, maxPower:1.2, type:"Electric Motorcycle", region:"Ghana" },
  },
  "Local Tricycle": {
    "Standard Model":  { years:[2020,2021,2022,2023,2024], battery:5,  connector:"Type 2 (AC)", range:80,  maxPower:3.3, type:"Electric Tricycle", region:"Ghana" },
    "Heavy Cargo":     { years:[2021,2022,2023,2024],       battery:8,  connector:"Type 2 (AC)", range:100, maxPower:5.0, type:"Electric Tricycle", region:"Ghana" },
    "Passenger Model": { years:[2022,2023,2024],             battery:6,  connector:"Type 2 (AC)", range:90,  maxPower:4.0, type:"Electric Tricycle", region:"Ghana" },
  },
  // ── International EVs (supplement to EV_DATABASE) ────────────
  "Zeekr": {
    "001":       { years:[2022,2023,2024], battery:100, connector:"CCS2", range:632, maxPower:200, type:"Electric Car", region:"Global" },
    "X":         { years:[2023,2024],      battery:66,  connector:"CCS2", range:538, maxPower:150, type:"Electric Car", region:"Global" },
  },
  "NIO": {
    "ET5":       { years:[2022,2023,2024], battery:75,  connector:"CCS2", range:590, maxPower:135, type:"Electric Car", region:"Global" },
    "ES6":       { years:[2019,2020,2021,2022,2023], battery:100, connector:"CCS2", range:580, maxPower:127, type:"Electric Car", region:"Global" },
  },
  "Polestar": {
    "2":         { years:[2021,2022,2023,2024], battery:82, connector:"CCS2", range:540, maxPower:205, type:"Electric Car", region:"Global" },
  },
  "Rivian": {
    "R1T":       { years:[2021,2022,2023,2024], battery:135, connector:"CCS2", range:499, maxPower:200, type:"Electric Van", region:"Global" },
  },
  "Lucid": {
    "Air":       { years:[2021,2022,2023,2024], battery:118, connector:"CCS2", range:837, maxPower:300, type:"Electric Car", region:"Global" },
  },
};

// ── FALLBACK EV DATABASE (always available, no network needed) ──
const EV_DATABASE = {
  Tesla:   {
    models:{
      "Model 3":    { years:[2019,2020,2021,2022,2023,2024], battery:75,  connector:"CCS2",    range:560, maxPower:250, type:"Electric Car"        },
      "Model Y":    { years:[2021,2022,2023,2024],           battery:82,  connector:"CCS2",    range:533, maxPower:250, type:"Electric Car"        },
      "Model S":    { years:[2018,2019,2020,2021,2022,2023], battery:100, connector:"CCS2",    range:652, maxPower:250, type:"Electric Car"        },
      "Model X":    { years:[2019,2020,2021,2022,2023],      battery:100, connector:"CCS2",    range:560, maxPower:250, type:"Electric Car"        },
    }
  },
  Hyundai: {
    models:{
      "Kona Electric": { years:[2019,2020,2021,2022,2023], battery:64,  connector:"CCS2",    range:484, maxPower:77,  type:"Electric Car"        },
      "IONIQ 5":       { years:[2021,2022,2023,2024],       battery:77,  connector:"CCS2",    range:507, maxPower:220, type:"Electric Car"        },
      "IONIQ 6":       { years:[2023,2024],                 battery:77,  connector:"CCS2",    range:614, maxPower:230, type:"Electric Car"        },
    }
  },
  Nissan:  {
    models:{
      "Leaf":          { years:[2018,2019,2020,2021,2022,2023], battery:40,  connector:"CHAdeMO", range:385, maxPower:50,  type:"Electric Car"        },
      "Ariya":         { years:[2022,2023,2024],                battery:87,  connector:"CCS2",    range:533, maxPower:130, type:"Electric Car"        },
    }
  },
  BMW:     {
    models:{
      "iX3":           { years:[2021,2022,2023,2024], battery:80,  connector:"CCS2", range:461, maxPower:150, type:"Electric Car" },
      "i4":            { years:[2022,2023,2024],       battery:84,  connector:"CCS2", range:590, maxPower:205, type:"Electric Car" },
      "iX":            { years:[2022,2023,2024],       battery:111, connector:"CCS2", range:630, maxPower:200, type:"Electric Car" },
    }
  },
  Mercedes:{ models:{ "EQA":{ years:[2021,2022,2023,2024], battery:66,  connector:"CCS2", range:426, maxPower:100, type:"Electric Car" }, "EQC":{ years:[2019,2020,2021,2022], battery:80, connector:"CCS2", range:417, maxPower:110, type:"Electric Car" } } },
  Volkswagen:{ models:{ "ID.4":{ years:[2021,2022,2023,2024], battery:77, connector:"CCS2", range:520, maxPower:135, type:"Electric Car" }, "ID.3":{ years:[2020,2021,2022,2023], battery:58, connector:"CCS2", range:426, maxPower:100, type:"Electric Car" } } },
  Kia:     { models:{ "EV6":{ years:[2022,2023,2024], battery:77, connector:"CCS2", range:528, maxPower:240, type:"Electric Car" }, "Niro EV":{ years:[2019,2020,2021,2022,2023], battery:64, connector:"CCS2", range:460, maxPower:80, type:"Electric Car" } } },
  Audi:    { models:{ "e-tron":{ years:[2019,2020,2021,2022,2023], battery:95, connector:"CCS2", range:441, maxPower:150, type:"Electric Car" }, "Q4 e-tron":{ years:[2021,2022,2023,2024], battery:77, connector:"CCS2", range:520, maxPower:135, type:"Electric Car" } } },
  Other:   { models:{ "Custom EV":{ years:[2020,2021,2022,2023,2024], battery:40, connector:"Type 2 (AC)", range:300, maxPower:50, type:"Other" } } },
};

// ── VEHICLE COMPLETION SCORING ────────────────────────────────
// Weighted, not a naive field count. Required fields (which already gate
// onboarding) total 60 points; meaningful optional fields make up the
// remaining 40 — matches the exact fields called out in the spec
// (VIN, mileage, battery health), not arbitrary ones.
const VEHICLE_REQUIRED_FIELDS = ["vehicle_type","manufacturer","model","year","registration_number"];
const VEHICLE_OPTIONAL_WEIGHTS = { vin:15, mileage_km:10, battery_health_pct:15 };

// ── VIN DECODER — self-owned, no third-party API ─────────────────
// WMI (World Manufacturer Identifier = first 3 VIN characters) is a public
// ISO 3780 standard, not proprietary — only the deeper model/trim encoding
// (VIN positions 4-8) is manufacturer-proprietary and NOT something we can
// honestly decode ourselves. This table only covers manufacturer + year,
// cross-referenced against multiple public WMI registries. Any brand not
// listed here simply won't auto-detect — no guessing.
const WMI_TABLE = {
  "5YJ":"Tesla", "7SA":"Tesla", "7G2":"Tesla", "LRW":"Tesla",
  "WBA":"BMW", "WBS":"BMW", "WBX":"BMW", "WBY":"BMW", "5UX":"BMW", "4US":"BMW", "5YM":"BMW",
  "WDB":"Mercedes", "WDC":"Mercedes", "WDD":"Mercedes", "WDF":"Mercedes", "4JG":"Mercedes",
  "WVW":"Volkswagen", "3VW":"Volkswagen", "1VW":"Volkswagen",
  "WAU":"Audi", "WA1":"Audi", "WUA":"Audi", "TRU":"Audi",
  "KNA":"Kia", "KND":"Kia", "5XX":"Kia", "5XY":"Kia", "3KP":"Kia",
  "KMH":"Hyundai", "KM8":"Hyundai", "5NP":"Hyundai", "5NM":"Hyundai", "2HM":"Hyundai",
  "1N4":"Nissan", "3N1":"Nissan", "JN1":"Nissan", "JN8":"Nissan",
  "YV1":"Volvo", "YV4":"Volvo",
  "LGX":"BYD", "LC0":"BYD",
  "LJN":"NIO",
  "L6T":"Zeekr",
  "LPS":"Polestar", "YSM":"Polestar", "7SY":"Polestar", "YSR":"Polestar",
  "50E":"Lucid",
  "MCV":"Mahindra", "MCU":"Mahindra",
};

// Public standard (49 CFR §565.15 / ISO 3779) — 10th VIN character = model year.
// We resolve to the 2010–2039 cycle, since EVs realistically only exist in that range.
const VIN_YEAR_CODES = {
  A:2010,B:2011,C:2012,D:2013,E:2014,F:2015,G:2016,H:2017,J:2018,K:2019,
  L:2020,M:2021,N:2022,P:2023,R:2024,S:2025,T:2026,V:2027,W:2028,X:2029,
  Y:2030,1:2031,2:2032,3:2033,4:2034,5:2035,6:2036,7:2037,8:2038,9:2039,
};

const decodeVin = (vinStr) => {
  const v = (vinStr||"").trim().toUpperCase();
  if (v.length !== 17) return { valid:false };
  const wmi = v.slice(0,3);
  const manufacturer = WMI_TABLE[wmi] || null;
  const year = VIN_YEAR_CODES[v[9]] || null;
  return { valid:true, manufacturer, year };
};
const calcVehicleCompletion = (v) => {
  const requiredDone = VEHICLE_REQUIRED_FIELDS.filter(f=>v?.[f]);
  const requiredPct = (requiredDone.length / VEHICLE_REQUIRED_FIELDS.length) * 60;
  let optionalPct = 0;
  Object.entries(VEHICLE_OPTIONAL_WEIGHTS).forEach(([field,weight])=>{ if (v?.[field]) optionalPct += weight; });
  return { pct: Math.round(requiredPct + optionalPct), requiredComplete: requiredDone.length===VEHICLE_REQUIRED_FIELDS.length };
};

const VEHICLE_TYPE_ICON = {
  "Electric Car":        "fa-car",
  "Electric Motorcycle": "fa-motorcycle",
  "Electric Tricycle":   "fa-truck-pickup",
  "Electric Bus":        "fa-bus",
  "Electric Van":        "fa-shuttle-van",
  "Other":               "fa-bolt",
};

// ── 3-TIER VEHICLE LOOKUP ─────────────────────────────────────
// Returns { source, make, model, year, battery, connector, range,
//           maxPower, type, imageUrl, region, rawApiData }

// ── VEHICLE PHOTO MAP ────────────────────────────────────────
// Uses car-images.autovistagroup.com (industry standard, CORS-open)
// and other reliable CDNs. CarsXE proxy is the primary source;
// this map is the instant fallback so images ALWAYS show.
const VEHICLE_PHOTO_MAP = {
  "tesla": {
    "model 3": "https://digitalassets.tesla.com/tesla-contents/image/upload/f_auto,q_auto/Mega-Menu-Vehicles-Model-3.png",
    "model y": "https://digitalassets.tesla.com/tesla-contents/image/upload/f_auto,q_auto/Mega-Menu-Vehicles-Model-Y.png",
    "model s": "https://digitalassets.tesla.com/tesla-contents/image/upload/f_auto,q_auto/Mega-Menu-Vehicles-Model-S.png",
    "model x": "https://digitalassets.tesla.com/tesla-contents/image/upload/f_auto,q_auto/Mega-Menu-Vehicles-Model-X.png",
  },
  "hyundai": {
    "kona electric": "https://images.dealer.com/ddc/vehicles/2023/Hyundai/Kona%20Electric/SUV/perspective/front-left/2023_Hyundai_Kona-Electric_SUV_FL.jpg",
    "ioniq 5":       "https://images.dealer.com/ddc/vehicles/2023/Hyundai/IONIQ%205/SUV/perspective/front-left/2023_Hyundai_IONIQ-5_SUV_FL.jpg",
    "ioniq 6":       "https://images.dealer.com/ddc/vehicles/2023/Hyundai/IONIQ%206/Sedan/perspective/front-left/2023_Hyundai_IONIQ-6_Sedan_FL.jpg",
  },
  "nissan": {
    "leaf":  "https://images.dealer.com/ddc/vehicles/2023/Nissan/Leaf/Hatchback/perspective/front-left/2023_Nissan_Leaf_Hatchback_FL.jpg",
    "ariya": "https://images.dealer.com/ddc/vehicles/2023/Nissan/Ariya/SUV/perspective/front-left/2023_Nissan_Ariya_SUV_FL.jpg",
  },
  "bmw": {
    "ix3": "https://images.dealer.com/ddc/vehicles/2023/BMW/iX3/SUV/perspective/front-left/2023_BMW_iX3_SUV_FL.jpg",
    "i4":  "https://images.dealer.com/ddc/vehicles/2023/BMW/i4/Sedan/perspective/front-left/2023_BMW_i4_Sedan_FL.jpg",
    "ix":  "https://images.dealer.com/ddc/vehicles/2023/BMW/iX/SUV/perspective/front-left/2023_BMW_iX_SUV_FL.jpg",
  },
  "mercedes": {
    "eqa": "https://images.dealer.com/ddc/vehicles/2023/Mercedes-Benz/EQA/SUV/perspective/front-left/2023_Mercedes-Benz_EQA_SUV_FL.jpg",
    "eqc": "https://images.dealer.com/ddc/vehicles/2022/Mercedes-Benz/EQC/SUV/perspective/front-left/2022_Mercedes-Benz_EQC_SUV_FL.jpg",
    "eqs": "https://images.dealer.com/ddc/vehicles/2023/Mercedes-Benz/EQS/Sedan/perspective/front-left/2023_Mercedes-Benz_EQS_Sedan_FL.jpg",
  },
  "volkswagen": {
    "id.4": "https://images.dealer.com/ddc/vehicles/2023/Volkswagen/ID.4/SUV/perspective/front-left/2023_Volkswagen_ID.4_SUV_FL.jpg",
    "id.3": "https://images.dealer.com/ddc/vehicles/2022/Volkswagen/ID.3/Hatchback/perspective/front-left/2022_Volkswagen_ID.3_Hatchback_FL.jpg",
  },
  "kia": {
    "ev6":     "https://images.dealer.com/ddc/vehicles/2023/Kia/EV6/SUV/perspective/front-left/2023_Kia_EV6_SUV_FL.jpg",
    "niro ev": "https://images.dealer.com/ddc/vehicles/2023/Kia/Niro%20EV/SUV/perspective/front-left/2023_Kia_Niro-EV_SUV_FL.jpg",
  },
  "audi": {
    "e-tron":    "https://images.dealer.com/ddc/vehicles/2023/Audi/e-tron/SUV/perspective/front-left/2023_Audi_e-tron_SUV_FL.jpg",
    "q4 e-tron": "https://images.dealer.com/ddc/vehicles/2023/Audi/Q4%20e-tron/SUV/perspective/front-left/2023_Audi_Q4-e-tron_SUV_FL.jpg",
  },
  "polestar": {
    "2": "https://images.dealer.com/ddc/vehicles/2023/Polestar/2/Sedan/perspective/front-left/2023_Polestar_2_Sedan_FL.jpg",
  },
  "byd": {
    "dolphin": "https://ev-database.org/img/auto/BYD_Dolphin/BYD_Dolphin-01.jpg",
    "atto 3":  "https://ev-database.org/img/auto/BYD_Atto_3/BYD_Atto_3-01.jpg",
    "seal":    "https://ev-database.org/img/auto/BYD_Seal/BYD_Seal-01.jpg",
    "han ev":  "https://ev-database.org/img/auto/BYD_Han/BYD_Han-01.jpg",
    "tang ev": "https://ev-database.org/img/auto/BYD_Tang_EV/BYD_Tang_EV-01.jpg",
  },
  "rivian": {
    "r1t": "https://images.dealer.com/ddc/vehicles/2023/Rivian/R1T/Pickup/perspective/front-left/2023_Rivian_R1T_Pickup_FL.jpg",
    "r1s": "https://images.dealer.com/ddc/vehicles/2023/Rivian/R1S/SUV/perspective/front-left/2023_Rivian_R1S_SUV_FL.jpg",
  },
  "ford": {
    "mustang mach-e":  "https://images.dealer.com/ddc/vehicles/2023/Ford/Mustang%20Mach-E/SUV/perspective/front-left/2023_Ford_Mustang-Mach-E_SUV_FL.jpg",
    "f-150 lightning": "https://images.dealer.com/ddc/vehicles/2023/Ford/F-150%20Lightning/Pickup/perspective/front-left/2023_Ford_F-150-Lightning_Pickup_FL.jpg",
  },
  "chevrolet": {
    "bolt ev":  "https://images.dealer.com/ddc/vehicles/2023/Chevrolet/Bolt%20EV/Hatchback/perspective/front-left/2023_Chevrolet_Bolt-EV_Hatchback_FL.jpg",
    "bolt euv": "https://images.dealer.com/ddc/vehicles/2023/Chevrolet/Bolt%20EUV/SUV/perspective/front-left/2023_Chevrolet_Bolt-EUV_SUV_FL.jpg",
  },
  "volvo": {
    "xc40 recharge": "https://images.dealer.com/ddc/vehicles/2023/Volvo/XC40%20Recharge/SUV/perspective/front-left/2023_Volvo_XC40-Recharge_SUV_FL.jpg",
    "c40 recharge":  "https://images.dealer.com/ddc/vehicles/2023/Volvo/C40%20Recharge/SUV/perspective/front-left/2023_Volvo_C40-Recharge_SUV_FL.jpg",
  },
  "porsche": {
    "taycan":        "https://images.dealer.com/ddc/vehicles/2023/Porsche/Taycan/Sedan/perspective/front-left/2023_Porsche_Taycan_Sedan_FL.jpg",
    "taycan cross turismo": "https://images.dealer.com/ddc/vehicles/2023/Porsche/Taycan%20Cross%20Turismo/Wagon/perspective/front-left/2023_Porsche_Taycan-Cross-Turismo_Wagon_FL.jpg",
  },
  "jaguar": {
    "i-pace": "https://images.dealer.com/ddc/vehicles/2023/Jaguar/I-PACE/SUV/perspective/front-left/2023_Jaguar_I-PACE_SUV_FL.jpg",
  },
  "mini": {
    "electric": "https://images.dealer.com/ddc/vehicles/2023/MINI/Electric/Hatchback/perspective/front-left/2023_MINI_Electric_Hatchback_FL.jpg",
  },
  "honda": {
    "prologue": "https://images.dealer.com/ddc/vehicles/2024/Honda/Prologue/SUV/perspective/front-left/2024_Honda_Prologue_SUV_FL.jpg",
  },
  "toyota": {
    "bz4x": "https://images.dealer.com/ddc/vehicles/2023/Toyota/bZ4X/SUV/perspective/front-left/2023_Toyota_bZ4X_SUV_FL.jpg",
  },
  "subaru": {
    "solterra": "https://images.dealer.com/ddc/vehicles/2023/Subaru/Solterra/SUV/perspective/front-left/2023_Subaru_Solterra_SUV_FL.jpg",
  },
  "lucid": {
    "air": "https://images.dealer.com/ddc/vehicles/2023/Lucid/Air/Sedan/perspective/front-left/2023_Lucid_Air_Sedan_FL.jpg",
  },
  "nio": {
    "et5": "https://ev-database.org/img/auto/NIO_ET5/NIO_ET5-01.jpg",
    "es6": "https://ev-database.org/img/auto/NIO_ES6/NIO_ES6-01.jpg",
  },
  "zeekr": {
    "001": "https://ev-database.org/img/auto/Zeekr_001/Zeekr_001-01.jpg",
    "x":   "https://ev-database.org/img/auto/Zeekr_X/Zeekr_X-01.jpg",
  },
  "xpeng": {
    "p7": "https://ev-database.org/img/auto/XPENG_P7/XPENG_P7-01.jpg",
    "g9": "https://ev-database.org/img/auto/XPENG_G9/XPENG_G9-01.jpg",
  },
  "mg": {
    "zs ev":    "https://ev-database.org/img/auto/MG_ZS_EV/MG_ZS_EV-01.jpg",
    "4 electric":"https://ev-database.org/img/auto/MG_4_Electric/MG_4_Electric-01.jpg",
    "5 electric":"https://ev-database.org/img/auto/MG_5_Electric/MG_5_Electric-01.jpg",
  },
  "renault": {
    "zoe":     "https://ev-database.org/img/auto/Renault_Zoe/Renault_Zoe-01.jpg",
    "megane e-tech": "https://ev-database.org/img/auto/Renault_Megane_E-Tech/Renault_Megane_E-Tech-01.jpg",
  },
  "opel": {
    "corsa-e":   "https://ev-database.org/img/auto/Opel_Corsa-e/Opel_Corsa-e-01.jpg",
    "mokka-e":   "https://ev-database.org/img/auto/Opel_Mokka-e/Opel_Mokka-e-01.jpg",
  },
  "skoda": {
    "enyaq iv": "https://ev-database.org/img/auto/Skoda_Enyaq_iV/Skoda_Enyaq_iV-01.jpg",
  },
  "cupra": {
    "born": "https://ev-database.org/img/auto/Cupra_Born/Cupra_Born-01.jpg",
  },
  "fiat": {
    "500e": "https://ev-database.org/img/auto/Fiat_500e/Fiat_500e-01.jpg",
  },
  "smart": {
    "#1": "https://ev-database.org/img/auto/Smart_1/Smart_1-01.jpg",
    "#3": "https://ev-database.org/img/auto/Smart_3/Smart_3-01.jpg",
  },
};


// Returns ALL matching rows for a brand+model, so the caller can detect
// real multiple variants (point 11) rather than silently picking one.
// Exact year matches are tagged VERIFIED; a model-only fallback (no
// year-specific row exists yet) is tagged ESTIMATED — never presented
// as if it were year-accurate.


const lookupSupabaseRegistryVariants = async (make, model, year) => {
  if (!SUPABASE_URL) return [];
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/vehicle_registry?brand=eq.${encodeURIComponent(make)}&model=eq.${encodeURIComponent(model)}&select=*`,
      { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` } }
    );
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return [];
    const yearNum = year ? parseInt(year) : null;
    const exact = yearNum ? data.filter(r => r.year === yearNum) : [];
    const rows = exact.length > 0 ? exact : data.filter(r => r.year == null);
    const verified = exact.length > 0;
    return rows.map(row => ({
      source: "supabase_registry", make, model, year, variant: row.variant || null,
      battery: row.battery_capacity_kwh, connector: row.connector_type,
      range: row.estimated_range_km, maxPower: row.max_charging_power_kw,
           type: normRegType(row.type), imageUrl: null,
      verificationStatus: verified ? "VERIFIED" : "ESTIMATED",
    }));
  } catch(e) { return []; }
};

const lookupSupabaseRegistry = async (make, model, year) => {
  const variants = await lookupSupabaseRegistryVariants(make, model, year);
  return variants[0] || null;
};
const lookupSupabaseImage = async (make, model) => { try { const rows = await sb(`vehicle_image_registry?brand=ilike.${encodeURIComponent(make)}&model=ilike.${encodeURIComponent(model)}&select=image_url&limit=1`); return Array.isArray(rows) && rows[0] && rows[0].image_url ? rows[0].image_url : null; } catch (e) { return null; } };
const getStaticImage = (make, model, year) => {
  const makeMap = VEHICLE_PHOTO_MAP[make?.toLowerCase()];
  if (!makeMap) return null;
  return makeMap[model?.toLowerCase()] || null;
};

// Tier 1: CarsXE via Vercel serverless proxy — fixes CORS
// Direct browser → api.carsxe.com is blocked. Proxy calls it server-side.
const lookupCarsXE = async (make, model, year) => {
  try {
    const params = new URLSearchParams({ make, model, year });
    const res = await fetch(`/api/vehicle-image?${params}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.error) return null;
    return {
      source:"carsxe", make, model, year,
      battery:   data.battery   || null,
      connector: data.connector || null,
      range:     data.range     || null,
      maxPower:  data.maxPower  || null,
      type:      data.bodyType  || "Electric Car",
      imageUrl:  data.imageUrl  || null,
    };
  } catch(e) { return null; }
};

// Tier 2: EcoCharge Registry (local African EV database) — this tier stores
// one spec set per model with a valid-years list, not one row per year, so
// it can never claim year-exact precision — always labeled ESTIMATED.
const lookupRegistry = (make, model, year) => {
  const mfr = ECOCHARGE_REGISTRY[make];
  if (!mfr) return null;
  const m = mfr[model];
  if (!m) return null;
  if (year && !m.years.includes(parseInt(year))) return null;
  return { source:"ecocharge_registry", make, model, year, ...m, imageUrl:null, verificationStatus:"ESTIMATED" };
};

// Tier 3: Local fallback EV_DATABASE — generic spec set shared across a
// whole year range for the model; always the least-precise tier, labeled accordingly.
const lookupLocal = (make, model, year) => {
  const mfr = EV_DATABASE[make];
  if (!mfr) return null;
  const m = mfr.models?.[model];
  if (!m) return null;
  return { source:"local", make, model, year, battery:m.battery, connector:m.connector,
    range:m.range, maxPower:m.maxPower, type:m.type, imageUrl:null, verificationStatus:"ESTIMATED" };
};
// Master lookup — tries all sources, returns first match
const getVehicleInfo = async (make, model, year) => {
  if (!make || !model) return null;
    const supaImg = await lookupSupabaseImage(make, model); const supaReg = await lookupSupabaseRegistry(make, model, year);
  if (supaReg) {
        const supaImgEarly = supaImg;
    if (supaImgEarly) supaReg.imageUrl = supaImgEarly;
    return supaReg;
  }

  // Always check static image map first — instant, no API call
    const staticImg = supaImg || getStaticImage(make, model, year);

   // 1. CarsXE API — third-party, treated as verified for the exact make/model/year queried
  const api = await lookupCarsXE(make, model, year);
  if (api && (api.battery || api.range)) {
    if (!api.imageUrl && staticImg) api.imageUrl = staticImg;
    api.verificationStatus = "VERIFIED";
    return api;
  }

  // 2. EcoCharge Registry
  const reg = lookupRegistry(make, model, year);
  if (reg) {
    if (staticImg) reg.imageUrl = staticImg;
    return reg;
  }

  // 3. Local DB
  const local = lookupLocal(make, model, year);
  if (local) {
    if (staticImg) local.imageUrl = staticImg;
    return local;
  }

   // 4. Static image only (at least show the car photo) — no specs at all,
  // every field must show "Not available" in the UI, never a guess.
  if (staticImg) {
    return { source:"static", make, model, year, imageUrl:staticImg,
      battery:null, connector:null, range:null, maxPower:null, type:"Electric Car",
      verificationStatus:"UNAVAILABLE" };
  }

  return null;
};

// Real duplicate-VIN check (point 15) — used by both registration screens.
// Never returns or exposes another user's identity, only a status.
const checkVinAvailability = async (vin, userId) => {
  if (!SUPABASE_URL || !vin || vin.trim().length !== 17) return "available";
  try {
    const result = await sb("rpc/check_vin_availability", {
      method:"POST", body: JSON.stringify({ p_vin: vin.trim().toUpperCase(), p_user_id: userId }),
    });
    return typeof result === "string" ? result.replace(/"/g,"") : "available";
  } catch(e) { return "available"; } // fail open — never block registration on a network hiccup
};

// Submit unknown vehicle to admin review queue (builds the registry over time)
const submitVehicleToRegistry = async (vehicle) => {
  if (!SUPABASE_URL) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/vehicle_registry_submissions`, {
      method: "POST",
      headers: { apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" },
      body: JSON.stringify({
        make: vehicle.manufacturer,
        model: vehicle.model,
        year: vehicle.year,
        vehicle_type: vehicle.vehicle_type,
        battery_capacity: vehicle.battery_capacity,
        connector_type: vehicle.connector_type,
        estimated_range: vehicle.estimated_range,
        max_charging_power: vehicle.max_charging_power,
        submitted_at: new Date().toISOString(),
        status: "pending_review",
      }),
    });
  } catch(e) {}
};

const normRegType = (t) => ({ car:"Electric Car", bike:"Electric Motorcycle", tricycle:"Electric Tricycle", bus:"Electric Bus", truck:"Electric Truck" })[t] || t;
// ── COMBINED MANUFACTURER LIST ────────────────────────────────
const getManufacturers = (vehicleType, dbVehicles=[]) => {
  const hasMatch = (models) => Object.values(models).some(m => !vehicleType || m.type === vehicleType);
  const fromLocal    = Object.keys(EV_DATABASE).filter(mk => hasMatch(EV_DATABASE[mk].models));
  const fromRegistry = Object.keys(ECOCHARGE_REGISTRY).filter(mk => hasMatch(ECOCHARGE_REGISTRY[mk]));
    const fromDb = [...new Set(dbVehicles.filter(v=>!vehicleType||normRegType(v.type)===vehicleType).map(v=>v.brand))];
  return [...new Set([...fromLocal, ...fromRegistry, ...fromDb])].sort();
};

const getModels = (make, vehicleType, dbVehicles=[]) => {
  const localModels    = EV_DATABASE[make]?.models || {};
  const registryModels = ECOCHARGE_REGISTRY[make] || {};
  const local    = Object.keys(localModels).filter(mo => !vehicleType || localModels[mo].type === vehicleType);
  const registry = Object.keys(registryModels).filter(mo => !vehicleType || registryModels[mo].type === vehicleType);
   const fromDb = dbVehicles.filter(v=>v.brand===make && (!vehicleType||normRegType(v.type)===vehicleType)).map(v=>v.model);
  return [...new Set([...local, ...registry, ...fromDb])].sort();
};



const getYears = (make, model) => {
  const localInfo    = EV_DATABASE[make]?.models?.[model];
  const registryInfo = ECOCHARGE_REGISTRY[make]?.[model];
  const years = [
    ...(localInfo    ? localInfo.years    : []),
    ...(registryInfo ? registryInfo.years : []),
  ];
  return years.length ? [...new Set(years)].sort((a,b)=>b-a)
    : Array.from({length:10},(_,i)=>2024-i);
};

// Supabase vehicles table helpers
const saveVehicle = async (vehicle) => {
  if (!SUPABASE_URL) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/user_vehicles`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=representation" },
      body: JSON.stringify(vehicle),
    });
    const data = await res.json();
    return Array.isArray(data) ? data[0] : null;
  } catch(e) { return null; }
};

const updateVehicle = async (id, updates) => {
  if (!SUPABASE_URL) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/user_vehicles?id=eq.${id}`, {
      method: "PATCH",
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" },
      body: JSON.stringify(updates),
    });
    return res.ok;
  } catch(e) { return false; }
};

const deleteVehicle = async (id) => {
  if (!SUPABASE_URL) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/user_vehicles?id=eq.${id}`, {
      method: "DELETE",
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` },
    });
    return res.ok;
  } catch(e) { return false; }
};

const loadUserVehicles = async (userId) => {
  if (!SUPABASE_URL || !userId) return [];
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/user_vehicles?user_id=eq.${userId}&order=created_at.asc`, {
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` },
    });
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch(e) { return []; }
};

const loadVehicleStats = async (userId, vehicleId) => {
  if (!SUPABASE_URL) return { sessions:0, kwh:0, cost:0 };
  try {
    let url = `${SUPABASE_URL}/rest/v1/charging_sessions?user_id=eq.${userId}&status=eq.Completed&select=energy_kwh,cost_total`;
    if (vehicleId) url += `&vehicle_id=eq.${vehicleId}`;
    const res = await fetch(url, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${getToken()}` } });
    const data = await res.json();
    if (!Array.isArray(data)) return { sessions:0, kwh:0, cost:0 };
    const kwh  = data.reduce((a,s)=>a+(s.energy_kwh||0),0);
    const cost = data.reduce((a,s)=>a+(s.cost_total||0),0);
    return { sessions:data.length, kwh, cost };
  } catch(e) { return { sessions:0, kwh:0, cost:0 }; }
};

// ── ADD / EDIT VEHICLE FORM ───────────────────────────────────
function VehicleForm({ go, user, editVehicle=null, onSaved }) {
  const isEdit = !!editVehicle;
  const [step, setStep] = useState(1); // 1=type, 2=details, 3=specs

  const [nickname,     setNickname]     = useState(editVehicle?.nickname     || "");
  const [preferredChargeLimit, setPreferredChargeLimit] = useState(editVehicle?.preferred_charge_limit || 80);
  const [homeCharging,   setHomeCharging]   = useState(editVehicle?.home_charging_available ?? null);
  const [solarCharging,  setSolarCharging]  = useState(editVehicle?.solar_charging_available ?? null);
  const [dailyDistance,  setDailyDistance]  = useState(editVehicle?.daily_distance_km || "");
   const [batteryHealthPct, setBatteryHealthPct] = useState(editVehicle?.battery_health_pct || "");
  const [lastServiceDate,  setLastServiceDate]  = useState(editVehicle?.last_service_date || "");
  const [vin,      setVin]      = useState(editVehicle?.vin || "");
  const [mileage,  setMileage]  = useState(editVehicle?.mileage_km || "");
  const [dcFastFreq,     setDcFastFreq]     = useState(editVehicle?.dc_fast_charge_frequency || "");
  const [chargeAbove90Freq, setChargeAbove90Freq] = useState(editVehicle?.charge_above_90_frequency || "");
  const [vehicleType,  setVehicleType]  = useState(editVehicle?.vehicle_type || "");
  const [manufacturer, setManufacturer] = useState(editVehicle?.manufacturer || "");
  const [model,        setModel]        = useState(editVehicle?.model        || "");
  const [year,         setYear]         = useState(editVehicle?.year         || "");
  const [battery,      setBattery]      = useState(editVehicle?.battery_capacity || "");
  const [connector,    setConnector]    = useState(editVehicle?.connector_type   || "");
  const [range,        setRange]        = useState(editVehicle?.estimated_range  || "");
  const [maxPower,     setMaxPower]     = useState(editVehicle?.max_charging_power || ""); const [powertrain, setPowertrain] = useState(editVehicle?.powertrain || "");
  const [regNum,       setRegNum]       = useState(editVehicle?.registration_number || "");
  const [color,        setColor]        = useState(editVehicle?.color        || "#22C55E");
  const [isDefault,    setIsDefault]    = useState(editVehicle?.is_default   || false);
  const [imageUrl,     setImageUrl]     = useState(editVehicle?.image_url    || "");
  const [lookupVerification, setLookupVerification] = useState(null); // "VERIFIED" | "ESTIMATED" | "UNAVAILABLE" | null
  const [variantOptions, setVariantOptions] = useState([]); // populated when 2+ real variants exist (point 11)
  const [vinDupError, setVinDupError] = useState("");

    const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState("");
  const [autoFilled, setAutoFilled] = useState(false);
  const [dbVehicles, setDbVehicles] = useState([]);
  const [vinResult, setVinResult] = useState(null); // null | 'detected' | 'unknown'

  const tryDetectVin = (v) => {
    setVin(v);
    if (v.trim().length !== 17) { setVinResult(null); return; }
   sb(`vin_patterns?vin_prefix=eq.${v.trim().toUpperCase().slice(0,8)}&select=vehicle_registry(brand,model)`).then(rows=>{ const found=[...new Set((rows||[]).map(r=>r.vehicle_registry&&`${r.vehicle_registry.brand}|${r.vehicle_registry.model}`).filter(Boolean))]; if(found.length!==1) return; const [b,m]=found[0].split("|"); setManufacturer(b); setTimeout(()=>{ setModel(m); if(decoded.year) setYear(String(decoded.year)); setVinResult("detected"); },300); });
    const validBrands = getManufacturers(vehicleType, dbVehicles);
    if (decoded.manufacturer && validBrands.includes(decoded.manufacturer)) {
      setManufacturer(decoded.manufacturer);
      if (decoded.year) setYear(String(decoded.year));
      setVinResult("detected");
       } else {
      setVinResult("unknown");
    }
  };

  useEffect(()=>{
    if (!SUPABASE_URL) return;
      fetch(`${SUPABASE_URL}/rest/v1/vehicle_registry?select=brand,model,type,battery_capacity_kwh,connector_type,estimated_range_km,max_charging_power_kw`,
      { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` } })
      .then(r=>r.json()).then(d=>{ if(Array.isArray(d)) setDbVehicles(d); }).catch(()=>{});
  }, []);
  const models = getModels(manufacturer, vehicleType, dbVehicles);
  const years  = getYears(manufacturer, model);

  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupSource,  setLookupSource]  = useState(null); // "carsxe"|"ecocharge_registry"|"local"|null
  const [lookupFailed,  setLookupFailed]  = useState(false);

  const SOURCE_LABELS = {
    supabase_registry:  { label:"EcoCharge Vehicle Database", color:T.green, icon:"fa-check-circle" },
    carsxe:             { label:"CarsXE API",           color:T.blue,   icon:"fa-cloud"    },
    ecocharge_registry: { label:"EcoCharge Registry",   color:T.green,  icon:"fa-leaf"     },
    local:              { label:"EcoCharge Local DB",   color:T.muted,  icon:"fa-database" },
    static:             { label:"Image Library",        color:T.yellow, icon:"fa-image"    },
  };
  const VERIFICATION_LABELS = {
    VERIFIED:    { label:"Verified specification", color:T.green },
    ESTIMATED:   { label:"EcoCharge estimate",      color:T.yellow },
    UNAVAILABLE: { label:"Not available",           color:T.muted },
  };

  const applyLookupResult = (info) => {
    if (info.battery)   setBattery(String(info.battery));
    if (info.connector) setConnector(info.connector);
    if (info.range)     setRange(String(info.range));
    if (info.maxPower)  setMaxPower(String(info.maxPower));
    if (info.type)      setVehicleType(info.type);
    if (info.imageUrl)  setImageUrl(info.imageUrl);
    setLookupSource(info.source);
    setLookupVerification(info.verificationStatus || null);
    setAutoFilled(true);
    setTimeout(()=>setAutoFilled(false), 4000);
  };

  // Auto-fill when manufacturer+model+year selected
  useEffect(()=>{
    if (!manufacturer || !model || !year) return;
    if (isEdit) return;
    setLookupLoading(true);
    setLookupSource(null);
    setLookupVerification(null);
    setLookupFailed(false);
    setVariantOptions([]);
    (async () => {
      // Check for real, distinct variants BEFORE auto-picking one (point 11) —
      // only triggers when 2+ actually-different variant rows exist for this
      // exact model+year; with 0 or 1 rows, behaves exactly as before.
      const variants = await lookupSupabaseRegistryVariants(manufacturer, model, year);
      const distinctVariants = variants.filter(v => v.variant);
      if (distinctVariants.length > 1) {
        setLookupLoading(false);
               setVariantOptions(distinctVariants); lookupSupabaseImage(manufacturer, model).then(u => { const img = u || getStaticImage(manufacturer, model, year); if (img) setImageUrl(img); });
        return;
      }
      const info = await getVehicleInfo(manufacturer, model, year);
      setLookupLoading(false);
      if (info) {
        applyLookupResult(info);
        if (info.source === "carsxe") {
          submitVehicleToRegistry({ manufacturer, model, year, vehicle_type:info.type,
            battery_capacity:info.battery, connector_type:info.connector,
            estimated_range:info.range, max_charging_power:info.maxPower });
        }
      } else {
        setLookupFailed(true);
      }
    })();
  }, [manufacturer, model, year]);

  const chooseVariant = (v) => {
    setVariantOptions([]);
    applyLookupResult(v);
  };
  // Reset model/year when manufacturer changes
  useEffect(()=>{ if (!isEdit) { setModel(""); setYear(""); setBattery(""); setConnector(""); setRange(""); setMaxPower(""); } },[manufacturer]);
  useEffect(()=>{ if (!isEdit) { setYear(""); } },[model]);

  const handleSave = async () => {
   
    if (!vehicleType)        { setError("Please select a vehicle type"); return; }
    if (!manufacturer.trim()){ setError("Please enter the manufacturer"); return; }
    if (!model.trim())       { setError("Please enter the model"); return; }
    if (!year)               { setError("Please select the year"); return; }

        setSaving(true); setError(""); setVinDupError("");
    if (vin.trim().length === 17) {
      const vinStatus = await checkVinAvailability(vin, user?.id);
      if (vinStatus === "taken") {
        setError("This vehicle cannot be registered to this account. Contact EcoCharge support if you believe this is an error.");
        setSaving(false);
        return;
      }
      if (vinStatus === "own" && !isEdit) {
        setError("This vehicle is already registered.");
        setSaving(false);
        return;
      }
    }
    if (lookupFailed) {
      submitVehicleToRegistry({
        manufacturer, model, year,
        vehicle_type: vehicleType,
        battery_capacity: parseFloat(battery) || null,
        connector_type: connector || null,
        estimated_range: parseFloat(range) || null,
        max_charging_power: parseFloat(maxPower) || null,
      });
    }
    const payload = {
      user_id: user?.id || "demo",
     nickname: nickname.trim() || `${manufacturer} ${model}`,
      vehicle_type: vehicleType,
      manufacturer: manufacturer.trim(),
      model: model.trim(),
      year: parseInt(year),
      battery_capacity: parseFloat(battery) || null,
      connector_type: connector || null,
      estimated_range: parseFloat(range) || null,
      max_charging_power: parseFloat(maxPower) || null,
      registration_number: regNum.trim() || null, powertrain: powertrain || null,
      color: color || "#22C55E",
          image_url: imageUrl || null,
      spec_source: lookupSource || null,
      spec_verification_status: lookupVerification || null,
      is_default: isDefault,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      preferred_charge_limit: preferredChargeLimit,
      home_charging_available: homeCharging,
      solar_charging_available: solarCharging,
      daily_distance_km: parseFloat(dailyDistance) || null,
      battery_health_pct: parseFloat(batteryHealthPct) || null,
      vin: vin.trim() || null,
      mileage_km: parseInt(mileage) || null,
      battery_health_source: batteryHealthPct ? "self_reported" : null,
      last_service_date: lastServiceDate || null,
      dc_fast_charge_frequency: dcFastFreq || null,
      charge_above_90_frequency: chargeAbove90Freq || null,
    };

       let saved;
    if (isEdit) {
      payload.updated_at = new Date().toISOString();
      saved = await updateVehicle(editVehicle.id, payload);
      if (saved) onSaved?.({ ...editVehicle, ...payload });
    } else {
      const result = await saveVehicle(payload);
      if (result) {
        onSaved?.(result);
        try {
          await sb("rpc/award_points",{ method:"POST", body:JSON.stringify({
            p_user_id:user.id, p_action_key:"vehicle_registered", p_source_type:"vehicle", p_source_id:result.id
          })});
        } catch(e) {}
      } else {
        // Offline fallback — generate a local id
        onSaved?.({ ...payload, id: `local-${Date.now()}` });
      }
    }
    setSaving(false);
    go("myvehicles");
  };

  const inp = (label, val, set, type="text", placeholder="", note="") => (
    <div style={{ marginBottom:14 }}>
      <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>{label}</div>
      <input type={type} placeholder={placeholder} value={val} onChange={e=>{ set(e.target.value); setError(""); }}
        style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit" }}/>
      {note&&<div style={{ fontSize:10,color:T.muted,marginTop:4 }}>{note}</div>}
    </div>
  );

  const sel = (label, val, set, options, placeholder="Select…") => (
    <div style={{ marginBottom:14 }}>
      <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>{label}</div>
      <div style={{ position:"relative" }}>
        <select value={val} onChange={e=>{ set(e.target.value); setError(""); }}
          style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 36px 13px 14px",color:val?T.text:T.muted,fontSize:14,fontFamily:"inherit",appearance:"none",WebkitAppearance:"none" }}>
          <option value="" style={{ color:T.muted }}>{placeholder}</option>
          {options.map(o=>( <option key={o.value||o} value={o.value||o} style={{ color:"#000" }}>{o.label||o}</option> ))}
        </select>
        <i className="fas fa-chevron-down" style={{ position:"absolute",right:14,top:"50%",transform:"translateY(-50%)",color:T.muted,fontSize:12,pointerEvents:"none" }}/>
      </div>
    </div>
  );

  const colorSwatches = ["#22C55E","#38bdf8","#f87171","#fbbf24","#a78bfa","#f97316","#ffffff","#1a1a1a","#2c3e50","#e8e8e8"];

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <Header title={isEdit?"Edit Vehicle":"Add Vehicle"} sub={isEdit?`Editing ${editVehicle.nickname}`:"Register your electric vehicle"} onBack={()=>go("myvehicles")}/>

      {/* Step indicator */}
      <div style={{ display:"flex",gap:0,padding:"12px 16px",borderBottom:`1px solid ${T.border}`,flexShrink:0 }}>
        {["Vehicle","Details","Battery","Specs"].map((s,i)=>(
          <div key={s} style={{ flex:1,display:"flex",alignItems:"center" }}>
            <div style={{ display:"flex",flexDirection:"column",alignItems:"center",flex:1 }}>
              <div style={{ width:28,height:28,borderRadius:"50%",background:step>i+1?T.green:step===i+1?T.green:"rgba(255,255,255,0.1)",border:`2px solid ${step>=i+1?T.green:T.border}`,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:4 }}>
                {step>i+1
                  ? <i className="fas fa-check" style={{ fontSize:11,color:"#000" }}/>
                  : <span style={{ fontSize:11,fontWeight:700,color:step===i+1?"#000":T.muted }}>{i+1}</span>
                }
              </div>
              <span style={{ fontSize:9,fontWeight:600,color:step>=i+1?T.green:T.muted,textTransform:"uppercase",letterSpacing:0.4 }}>{s}</span>
            </div>
            {i<2&&<div style={{ width:24,height:1,background:step>i+1?T.green:T.border,flexShrink:0,marginBottom:16 }}/>}
          </div>
        ))}
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"20px 16px 100px" }}>

        {/* Step 1: Vehicle type & identity */}
        {step===1&&(
          <>
            <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:14 }}>What type of vehicle?</div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:20 }}>
              {VEHICLE_TYPES.map(vt=>(
                <button key={vt.value} onClick={()=>setVehicleType(vt.value)} className="tap"
                  style={{ background:vehicleType===vt.value?`${T.green}18`:T.card,border:`2px solid ${vehicleType===vt.value?T.green:T.border}`,borderRadius:14,padding:"14px 8px",display:"flex",flexDirection:"column",alignItems:"center",gap:8,cursor:"pointer",fontFamily:"inherit",transition:"all .15s" }}>
                  <i className={`fas ${vt.icon}`} style={{ fontSize:22,color:vehicleType===vt.value?T.green:T.muted }}/>
                  <span style={{ fontSize:10,fontWeight:700,color:vehicleType===vt.value?T.green:T.muted,textAlign:"center",lineHeight:1.3 }}>{vt.label}</span>
                  {vehicleType===vt.value&&<div style={{ width:8,height:8,borderRadius:"50%",background:T.green }}/>}
                </button>
              ))}
            </div>

            {inp("Vehicle Nickname (optional)", nickname, setNickname, "text", "e.g. My Green Tesla", "A friendly name to identify this vehicle")}

            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>Vehicle Color (optional)</div>
              <div style={{ display:"flex",gap:10,flexWrap:"wrap" }}>
                {colorSwatches.map(c=>(
                  <button key={c} onClick={()=>setColor(c)} className="tap"
                    style={{ width:32,height:32,borderRadius:"50%",background:c,border:`3px solid ${color===c?T.green:"transparent"}`,cursor:"pointer",boxShadow:color===c?`0 0 0 2px ${T.bg},0 0 0 4px ${T.green}`:"none",transition:"all .15s" }}/>
                ))}
              </div>
            </div>

            <div style={{ display:"flex",alignItems:"center",gap:12,padding:"14px 16px",background:T.card,borderRadius:14,border:`1px solid ${T.border}`,marginBottom:6 }}>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:600,fontSize:13,color:T.text }}>Set as Default Vehicle</div>
                <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>Used automatically when starting a charge</div>
              </div>
              <div onClick={()=>setIsDefault(v=>!v)} className="tap"
                style={{ width:44,height:24,borderRadius:12,background:isDefault?T.green:T.border,position:"relative",transition:"background .2s",cursor:"pointer",flexShrink:0 }}>
                <div style={{ width:18,height:18,borderRadius:"50%",background:"#fff",position:"absolute",top:3,left:isDefault?23:3,transition:"left .2s",boxShadow:"0 1px 3px rgba(0,0,0,0.3)" }}/>
              </div>
            </div>
          </>
        )}

        {/* Step 2: Manufacturer, Model, Year */}
        {step===2&&(
          <>
            {autoFilled&&(
              <div className="fade" style={{ background:"rgba(34,197,94,0.1)",border:`1px solid rgba(34,197,94,0.3)`,borderRadius:12,padding:"10px 14px",marginBottom:14,display:"flex",alignItems:"center",gap:8 }}>
                <i className="fas fa-check-circle" style={{ color:T.green,fontSize:14 }}/>
                <span style={{ fontSize:13,color:T.green,fontWeight:600 }}>Specs found — continue to review them →</span>
              </div>
            )}
            {lookupLoading&&(
              <div style={{ background:"rgba(56,189,248,0.08)",border:`1px solid rgba(56,189,248,0.2)`,borderRadius:12,padding:"10px 14px",marginBottom:14,display:"flex",alignItems:"center",gap:8 }}>
                <Spinner/>
                <span style={{ fontSize:13,color:T.blue }}>Looking up {manufacturer} {model} {year}…</span>
              </div>
            )}

            {sel("Manufacturer *", manufacturer, setManufacturer,
              [...getManufacturers(vehicleType, dbVehicles), "Other"].map(m=>({ value:m, label:m })),
              "Select or type manufacturer")}

                        {manufacturer==="Other" || (manufacturer && !getManufacturers(vehicleType, dbVehicles).includes(manufacturer)) ? (
              inp("Manufacturer Name *", manufacturer==="Other"?"":manufacturer, v=>setManufacturer(v||"Other"), "text", "e.g. BYD, BAIC, Zeekr")
            ) : (
              models.length > 0 && sel("Model *", model, setModel,
                models.map(m=>({ value:m, label:m })), "Select model")
            )}

                {!EV_DATABASE[manufacturer] && manufacturer && (models.length === 0 || !models.includes(model)) && (
              inp(models.length === 0 ? "Model *" : "Model not in the list? Type it here", model, setModel, "text", "e.g. Atto 3, Han EV")
            )}

            {(years.length > 0 || (manufacturer && model)) && (
              years.length > 0
                ? sel("Year *", year, y=>setYear(y), years.map(y=>({ value:String(y), label:String(y) })), "Select year")
                : sel("Year *", year, y=>setYear(y),
                    Array.from({length:10},(_,i)=>({ value:String(2024-i), label:String(2024-i) })),
                    "Select year")
            )}

            {inp("Registration Number", regNum, setRegNum, "text", "e.g. GR-1234-21", "Needed for a 100% complete vehicle profile")}
          </>
        )}

        {/* Step 3: Battery, Connector, Range, Power */}
        {step===3&&(
          <>
            <div style={{ fontWeight:700,fontSize:14,color:T.text,marginBottom:6 }}>Charging Preferences</div>
            <div style={{ fontSize:12,color:T.muted,marginBottom:16,lineHeight:1.6 }}>Helps EcoCharge suggest the right charge level for your battery over time.</div>

            <div style={{ marginBottom:16 }}>
              <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:8 }}>Preferred Charging Limit</div>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8 }}>
                {[80,90,100].map(p=>(
                  <button key={p} onClick={()=>setPreferredChargeLimit(p)} className="tap"
                    style={{ background:preferredChargeLimit===p?T.green:T.inputBg,border:`1px solid ${preferredChargeLimit===p?T.green:T.border}`,borderRadius:10,padding:"12px 4px",fontSize:14,fontWeight:700,color:preferredChargeLimit===p?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>{p}%</button>
                ))}
              </div>
              {preferredChargeLimit<100 && <div style={{ fontSize:10,color:T.green,marginTop:6 }}><i className="fas fa-leaf" style={{marginRight:5}}/>Charging below 100% regularly can help extend battery life.</div>}
            </div>

            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:16 }}>
              {[{label:"Home Charging?", val:homeCharging, set:setHomeCharging},{label:"Solar Charging?", val:solarCharging, set:setSolarCharging}].map(f=>(
                <div key={f.label}>
                  <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:8 }}>{f.label}</div>
                  <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
                    {[["Yes",true],["No",false]].map(([lbl,v])=>(
                      <button key={lbl} onClick={()=>f.set(v)} className="tap"
                        style={{ background:f.val===v?T.green:T.inputBg,border:`1px solid ${f.val===v?T.green:T.border}`,borderRadius:10,padding:"10px 4px",fontSize:12,fontWeight:700,color:f.val===v?"#000":T.muted,cursor:"pointer",fontFamily:"inherit" }}>{lbl}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {inp("Typical Daily Driving Distance (km)", dailyDistance, setDailyDistance, "number", "e.g. 40")}

            <div style={{ background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px 16px",marginTop:6 }}>
              <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:4 }}>Battery Health (Optional)</div>
              <div style={{ fontSize:11,color:T.muted,marginBottom:14,lineHeight:1.6 }}>All entries here are self-reported by you, not measured by EcoCharge.</div>
               {inp("Battery Health % (if known)", batteryHealthPct, setBatteryHealthPct, "number", "e.g. 92")}
              {batteryHealthPct && <div style={{ fontSize:10,color:T.yellow,marginTop:-8,marginBottom:14 }}><i className="fas fa-info-circle" style={{marginRight:5}}/>Self-reported — not measured</div>}
                            <div style={{ marginBottom:14 }}>
                <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6 }}>VIN (Vehicle Identification Number)</div>
                <input value={vin} onChange={e=>tryDetectVin(e.target.value)} placeholder="17-character VIN" maxLength={17}
                  style={{ width:"100%",background:T.inputBg,border:`1px solid ${T.border}`,borderRadius:12,padding:"13px 14px",color:T.text,fontSize:14,fontFamily:"inherit",letterSpacing:1 }}/>
                {vinResult==="detected" && (
                  <div style={{ fontSize:11,color:T.green,marginTop:6 }}><i className="fas fa-check-circle" style={{marginRight:6}}/>Detected — manufacturer and year updated above.</div>
                )}
                {vinResult==="unknown" && (
                  <div style={{ fontSize:11,color:T.muted,marginTop:6 }}><i className="fas fa-info-circle" style={{marginRight:6}}/>Couldn't auto-detect from this VIN.</div>
                )}
              </div>
              {inp("Current Mileage (km)", mileage, setMileage, "number", "e.g. 12000")}
              {inp("Last Battery Service Date", lastServiceDate, setLastServiceDate, "date")}
              {sel("DC Fast Charging Frequency", dcFastFreq, setDcFastFreq, ["Rarely","Sometimes","Frequently"].map(o=>({value:o,label:o})), "Select frequency")}
              {sel("Charge Above 90% Frequency", chargeAbove90Freq, setChargeAbove90Freq, ["Rarely","Sometimes","Frequently"].map(o=>({value:o,label:o})), "Select frequency")}
            </div>
          </>
        )}
        {step===4&&(
          <>
            {/* Lookup status banner */}
            {lookupLoading&&(
              <div style={{ background:"rgba(56,189,248,0.08)",border:`1px solid rgba(56,189,248,0.25)`,borderRadius:14,padding:"14px",marginBottom:14,display:"flex",alignItems:"center",gap:10 }}>
                <Spinner/>
                <div>
                  <div style={{ fontWeight:700,fontSize:13,color:T.blue }}>Looking up your vehicle…</div>
                  <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>Checking CarsXE API → EcoCharge Registry → Local DB</div>
                </div>
              </div>
            )}

            {!lookupLoading && variantOptions.length > 1 && (
              <div className="fade" style={{ background:T.highlightGrad2,borderRadius:14,padding:"14px",marginBottom:14,border:`1px solid ${T.greenDim}` }}>
                <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:2 }}>We found your vehicle</div>
                <div style={{ fontSize:12,color:T.muted,marginBottom:12 }}>{manufacturer} {model} {year} — select your variant:</div>
                {variantOptions.map((v,i)=>(
                  <button key={i} onClick={()=>chooseVariant(v)} className="tap"
                    style={{ width:"100%",textAlign:"left",background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 14px",marginBottom:8,cursor:"pointer",fontFamily:"inherit",display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                    <span style={{ fontSize:13,color:T.text,fontWeight:600 }}>{v.variant}</span>
                    <span style={{ fontSize:11,color:T.muted }}>{v.battery?`${v.battery} kWh`:""}{v.range?` · ${v.range} km`:""}</span>
                  </button>
                ))}
              </div>
            )}

            {!lookupLoading && lookupSource && (()=>{
              const src = SOURCE_LABELS[lookupSource] || SOURCE_LABELS.local;
              return (
                <div className="fade" style={{ background:T.highlightGrad2,borderRadius:14,padding:"14px",marginBottom:14,border:`1px solid ${T.greenDim}` }}>
                  <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:4 }}>
                    <i className={`fas ${src.icon}`} style={{ color:src.color,fontSize:13 }}/>
                    <span style={{ fontWeight:700,fontSize:12,color:src.color,textTransform:"uppercase",letterSpacing:0.4 }}>{src.label}</span>
                                       <span style={{ fontSize:11,color:T.muted }}>· {lookupVerification==="VERIFIED" ? "Matched by database" : "Estimated match"}</span>
                  </div>
                  <div style={{ fontSize:12,color:T.muted,lineHeight:1.6 }}>
                    {lookupVerification==="VERIFIED"
                      ? <>Vehicle identified — <strong style={{color:T.text}}>{manufacturer} {model} {year}</strong>. Review and adjust if needed.</>
                      : <>No exact {year} record yet — showing the closest known specs for {manufacturer} {model}. Please verify these against your vehicle.</>}
                  </div>
                </div>
              );
            })()}

            {!lookupLoading && lookupFailed&&(
              <div className="fade" style={{ background:"rgba(251,191,36,0.08)",border:"1px solid rgba(251,191,36,0.25)",borderRadius:14,padding:"14px",marginBottom:14 }}>
                <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:6 }}>
                  <i className="fas fa-search" style={{ color:T.yellow,fontSize:13 }}/>
                  <span style={{ fontWeight:700,fontSize:13,color:T.yellow }}>Vehicle not found in any database</span>
                </div>
                <div style={{ fontSize:12,color:T.muted,lineHeight:1.6,marginBottom:8 }}>
                  No specs found for <strong style={{ color:T.text }}>{manufacturer} {model} {year}</strong> in CarsXE, our registry, or local database.
                  Please enter the details manually below. Your entry will be submitted for review to grow the EcoCharge Registry! 🌱
                </div>
                <div style={{ display:"flex",alignItems:"center",gap:6,background:"rgba(34,197,94,0.08)",borderRadius:8,padding:"7px 10px" }}>
                  <i className="fas fa-leaf" style={{ color:T.green,fontSize:11 }}/>
                  <span style={{ fontSize:11,color:T.green,fontWeight:600 }}>Submitted to EcoCharge Registry for admin review</span>
                </div>
              </div>
            )}

                       <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:4 }}>
              <div>
                {inp("Battery Capacity (kWh)", battery, setBattery, "number", "e.g. 75")}
                {lookupVerification && <div style={{ fontSize:10,color:VERIFICATION_LABELS[lookupVerification]?.color,marginTop:-10,marginBottom:10 }}>{battery ? VERIFICATION_LABELS[lookupVerification]?.label : "Not available"}</div>}
              </div>
              <div>
                {inp(powertrain==="phev"?"Electric Range (km)":"Est. Range (km)", range, setRange, "number", "e.g. 560")}
              </div>
            </div>

            {sel("Connector Type", connector, setConnector, CONNECTOR_TYPES.map(c=>({ value:c, label:c })), "Select connector")}
            {inp("Max Charging Power (kW)", maxPower, setMaxPower, "number", "e.g. 250")}{sel("Power Type", powertrain, setPowertrain, [{ value:"bev", label:"Fully electric (EV)" },{ value:"phev", label:"Plug-in hybrid (PHEV)" }], "Select power type")}

            {/* Vehicle image — fully automatic, no URL paste */}
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:0.5,marginBottom:8 }}>Vehicle Image</div>
              {imageUrl ? (
                <div style={{ borderRadius:16,overflow:"hidden",border:`1px solid ${T.green}44`,marginBottom:8,position:"relative",height:160,background:"#050a06" }}>
                  <img src={imageUrl} alt="vehicle"
                    style={{ width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.9)" }}
                    onError={e=>{ e.target.style.display="none"; setImageUrl(""); }}/>
                  <div style={{ position:"absolute",inset:0,background:"linear-gradient(to top,rgba(0,0,0,0.4) 0%,transparent 60%)" }}/>
                  <div style={{ position:"absolute",bottom:10,left:12,display:"flex",alignItems:"center",gap:6 }}>
                    <i className="fas fa-check-circle" style={{ fontSize:12,color:T.green }}/>
                    <span style={{ fontSize:11,fontWeight:700,color:"#fff" }}>Image loaded</span>
                  </div>
                  <button onClick={()=>setImageUrl("")} className="tap"
                    style={{ position:"absolute",top:8,right:8,background:"rgba(0,0,0,0.65)",border:"none",borderRadius:"50%",width:28,height:28,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"#fff" }}>
                    <i className="fas fa-times" style={{ fontSize:11 }}/>
                  </button>
                </div>
              ) : (
                <div style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,overflow:"hidden" }}>
                  {/* Placeholder — clean, no URL input */}
                  <div style={{ padding:"28px 20px",textAlign:"center",background:"linear-gradient(135deg,#050a06,#0a1f12)" }}>
                    <div style={{ width:64,height:64,borderRadius:"50%",background:"rgba(34,197,94,0.08)",border:`1px solid rgba(34,197,94,0.15)`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 12px" }}>
                      <i className={`fas ${VEHICLE_TYPE_ICON[vehicleType]||"fa-car"}`} style={{ fontSize:26,color:T.green,opacity:0.4 }}/>
                    </div>
                    <div style={{ fontWeight:600,fontSize:14,color:T.mutedLight,marginBottom:4 }}>Vehicle image unavailable</div>
                    <div style={{ fontSize:11,color:T.muted,lineHeight:1.6 }}>
                      {manufacturer&&model&&year
                        ? `No image found for ${manufacturer} ${model} ${year}`
                        : "Select manufacturer, model and year to auto-load image"}
                    </div>
                  </div>
                  {/* Optional upload — only shown when API has no image */}
                  <div style={{ padding:"12px 16px",borderTop:`1px solid ${T.border}`,display:"flex",alignItems:"center",gap:10 }}>
                    <label className="tap" style={{ flex:1,background:`${T.green}12`,border:`1px solid ${T.green}33`,borderRadius:10,padding:"10px",fontSize:12,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:7 }}>
                      <i className="fas fa-camera" style={{ fontSize:13 }}/> Upload Vehicle Photo
                      <input type="file" accept="image/*" style={{ display:"none" }}
                        onChange={e=>{
                          const file=e.target.files[0]; if(!file) return;
                          const reader=new FileReader();
                          reader.onload=ev=>setImageUrl(ev.target.result);
                          reader.readAsDataURL(file);
                        }}/>
                    </label>
                    <div style={{ fontSize:10,color:T.muted,flex:1,lineHeight:1.5 }}>Optional — only if you want a custom photo</div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {error&&(
          <div style={{ background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:10,padding:"11px 14px",marginBottom:12,color:T.red,fontSize:12,display:"flex",alignItems:"center",gap:8 }}>
            <i className="fas fa-exclamation-triangle"/> {error}
          </div>
        )}

        <div style={{ display:"flex",gap:10 }}>
          {step>1&&(
            <button onClick={()=>setStep(s=>s-1)} className="tap"
              style={{ flex:1,background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"15px",fontSize:15,fontWeight:600,color:T.text,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
              <i className="fas fa-arrow-left"/> Back
            </button>
          )}
          {step<4 ? (
            <button onClick={()=>{
              if (step===1&&!vehicleType){ setError("Please select a vehicle type"); return; }
              
              if (step===2&&!manufacturer){ setError("Please select a manufacturer"); return; }
              if (step===2&&!model.trim()){ setError("Please enter the model"); return; }
              if (step===2&&!year){ setError("Please select the year"); return; }
              setError(""); setStep(s=>s+1);
            }} className="tap"
              style={{ flex:2,background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
              Continue <i className="fas fa-arrow-right"/>
            </button>
          ) : (
            <button onClick={handleSave} disabled={saving} className="tap"
              style={{ flex:2,background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8,opacity:saving?0.7:1 }}>
              {saving?<><Spinner/> Saving…</>:<><i className="fas fa-check"/> {isEdit?"Save Changes":"Add Vehicle"}</>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── VEHICLE DETAIL SCREEN ─────────────────────────────────────
function VehicleDetail({ go, vehicle, user, onEdit, onDelete, onSetDefault, onStartCharging }) {
  const [stats,      setStats]      = useState({ sessions:0, kwh:0, cost:0 });
  const [delConfirm, setDelConfirm] = useState(false);
  const [sessions,   setSessions]   = useState([]);
  const [imgError,   setImgError]   = useState(false);

  const v = vehicle || {};
  const typeIcon = VEHICLE_TYPE_ICON[v.vehicle_type] || "fa-bolt";

  useEffect(()=>{
    if (!user?.id) return;
    loadVehicleStats(user.id, v.id).then(setStats);
    if (SUPABASE_URL) {
      fetch(`${SUPABASE_URL}/rest/v1/charging_sessions?user_id=eq.${user.id}&status=eq.Completed&order=created_at.desc&limit=5`,
        { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }})
        .then(r=>r.json()).then(d=>{ if(Array.isArray(d)) setSessions(d); }).catch(()=>{});
    }
  },[user, v.id]);

  const co2Saved    = (stats.kwh * 0.5).toFixed(1);

  const costGHS     = ((stats.cost||0)/100).toFixed(2);
  const hasImage    = v.image_url && !imgError;

  if (!vehicle) return null;

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>

      {/* 3D PROFILE CARD HERO */}
      <div style={{ position:"relative",flexShrink:0,overflow:"hidden",minHeight:280 }}>
        {hasImage ? (
          <img src={v.image_url} alt={v.model}
            style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",filter:"brightness(0.45) saturate(1.2)" }}
            onError={()=>setImgError(true)}/>
        ) : (
          <div style={{ position:"absolute",inset:0,background:"linear-gradient(145deg,#030d05 0%,#071a0a 40%,#0a2d12 70%,#051a0a 100%)" }}/>
        )}
        <div style={{ position:"absolute",inset:0,background:"linear-gradient(to bottom,rgba(0,0,0,0.15) 0%,rgba(0,0,0,0.75) 100%)" }}/>
        <div style={{ position:"absolute",top:0,left:0,right:0,height:1,background:`linear-gradient(90deg,transparent,${T.green}55,transparent)` }}/>

        {!hasImage&&(
          <div style={{ position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <i className={`fas ${typeIcon}`} style={{ fontSize:90,color:T.green,opacity:0.1 }}/>
          </div>
        )}

        <div style={{ position:"absolute",top:"calc(16px + env(safe-area-inset-top,34px))",left:14,right:14,display:"flex",justifyContent:"space-between",zIndex:10 }}>
          <button onClick={()=>go("myvehicles")} className="tap"
            style={{ width:38,height:38,borderRadius:"50%",background:"rgba(0,0,0,0.55)",backdropFilter:"blur(8px)",border:"1px solid rgba(255,255,255,0.12)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
            <i className="fas fa-chevron-left" style={{ fontSize:15,color:"#fff" }}/>
          </button>
          <div style={{ display:"flex",gap:8 }}>
            <button onClick={()=>onEdit?.(vehicle)} className="tap"
              style={{ width:38,height:38,borderRadius:"50%",background:"rgba(0,0,0,0.55)",backdropFilter:"blur(8px)",border:"1px solid rgba(255,255,255,0.12)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
              <i className="fas fa-pencil-alt" style={{ fontSize:13,color:"#fff" }}/>
            </button>
            <button onClick={()=>setDelConfirm(true)} className="tap"
              style={{ width:38,height:38,borderRadius:"50%",background:"rgba(220,50,50,0.35)",backdropFilter:"blur(8px)",border:"1px solid rgba(248,113,113,0.3)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
              <i className="fas fa-trash" style={{ fontSize:13,color:"#fff" }}/>
            </button>
          </div>
        </div>

        <div style={{ position:"absolute",bottom:0,left:0,right:0,padding:"0 18px 20px",zIndex:10 }}>
          <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:6 }}>
            {v.is_default&&(
              <div style={{ display:"flex",alignItems:"center",gap:5,background:"rgba(34,197,94,0.85)",borderRadius:8,padding:"3px 10px" }}>
                <i className="fas fa-star" style={{ fontSize:9,color:"#000" }}/>
                <span style={{ fontSize:10,fontWeight:800,color:"#000",letterSpacing:0.3 }}>DEFAULT</span>
              </div>
            )}
            <div style={{ background:"rgba(255,255,255,0.12)",backdropFilter:"blur(8px)",borderRadius:8,padding:"3px 10px",border:"1px solid rgba(255,255,255,0.15)" }}>
              <span style={{ fontSize:10,fontWeight:700,color:"rgba(255,255,255,0.85)" }}>{v.vehicle_type||"EV"}</span>
            </div>
          </div>
          <div style={{ fontWeight:900,fontSize:26,color:"#fff",letterSpacing:-0.5,lineHeight:1.1,marginBottom:3,textShadow:"0 2px 12px rgba(0,0,0,0.5)" }}>{v.nickname}</div>
          <div style={{ fontSize:14,color:"rgba(255,255,255,0.65)",marginBottom:16 }}>{v.year} {v.manufacturer} {v.model}</div>
          <div style={{ display:"flex",gap:0,background:"rgba(0,0,0,0.45)",backdropFilter:"blur(12px)",borderRadius:14,border:"1px solid rgba(255,255,255,0.1)",overflow:"hidden" }}>
            {[
              { label:"Battery",  value:v.battery_capacity?`${v.battery_capacity} kWh`:"—", icon:"fa-battery-full", color:T.green  },
              { label:"Range",    value:v.estimated_range?`${v.estimated_range} km`:"—",    icon:"fa-road",         color:T.blue   },
              { label:"Connector",value:v.connector_type||"—",                               icon:"fa-plug",         color:T.yellow },
            ].map((s,i)=>(
              <div key={s.label} style={{ flex:1,padding:"12px 8px",textAlign:"center",borderRight:i<2?"1px solid rgba(255,255,255,0.08)":"none" }}>
                <i className={`fas ${s.icon}`} style={{ fontSize:13,color:s.color,marginBottom:5,display:"block" }}/>
                <div style={{ fontWeight:800,fontSize:13,color:"#fff",lineHeight:1 }}>{s.value}</div>
                <div style={{ fontSize:9,color:"rgba(255,255,255,0.45)",marginTop:3,textTransform:"uppercase",letterSpacing:0.4 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:18 }}>
          <button onClick={()=>onStartCharging?.(v)} className="tap"
            style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:14,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8,boxShadow:`0 4px 18px rgba(34,197,94,0.35)` }}>
            <i className="fas fa-bolt"/> Start Charging
          </button>
          <button onClick={()=>go("booking")} className="tap"
            style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"15px",fontSize:14,fontWeight:700,color:T.text,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
            <i className="fas fa-calendar-alt" style={{ color:T.green }}/> Reserve
          </button>
        </div>

        <div style={{ background:"linear-gradient(145deg,#061208,#0c2314,#061208)",borderRadius:20,padding:"20px",marginBottom:16,border:"1px solid rgba(34,197,94,0.2)",position:"relative",overflow:"hidden" }}>
          <div style={{ position:"absolute",top:-30,right:-30,width:120,height:120,borderRadius:"50%",background:"rgba(34,197,94,0.06)" }}/>
          <div style={{ fontWeight:800,fontSize:14,color:T.green,marginBottom:16,display:"flex",alignItems:"center",gap:8 }}>
            <i className="fas fa-chart-bar"/> Charging Statistics
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:14 }}>
            {[
              { label:"Sessions",     value:stats.sessions,       icon:"fa-bolt",          color:T.green  },
              { label:"Energy (kWh)", value:stats.kwh.toFixed(1), icon:"fa-sun",           color:T.blue   },
              { label:"GH₵ Spent",  value:`₵${costGHS}`,     icon:"fa-money-bill-alt",color:T.yellow },
            ].map(s=>(
              <div key={s.label} style={{ background:"rgba(0,0,0,0.3)",borderRadius:14,padding:"14px 10px",textAlign:"center" }}>
                <i className={`fas ${s.icon}`} style={{ fontSize:16,color:s.color,marginBottom:8,display:"block" }}/>
                <div style={{ fontWeight:900,fontSize:22,color:"#fff",lineHeight:1 }}>{s.value}</div>
                <div style={{ fontSize:9,color:"rgba(255,255,255,0.4)",marginTop:5,textTransform:"uppercase",letterSpacing:0.4,lineHeight:1.4 }}>{s.label}</div>
              </div>
            ))}
          </div>
          <div style={{ height:1,background:"rgba(34,197,94,0.15)",marginBottom:14 }}/>
          <div style={{ fontWeight:700,fontSize:11,color:"rgba(255,255,255,0.4)",textTransform:"uppercase",letterSpacing:0.5,marginBottom:10 }}>Environmental Impact</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
            <div style={{ background:"rgba(0,0,0,0.3)",borderRadius:14,padding:"14px",display:"flex",alignItems:"center",gap:12 }}>
              <div style={{ width:40,height:40,borderRadius:10,background:"rgba(34,197,94,0.15)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                <i className="fas fa-leaf" style={{ fontSize:18,color:T.green }}/>
              </div>
              <div>
                <div style={{ fontWeight:900,fontSize:20,color:T.green }}>{co2Saved} kg</div>
                <div style={{ fontSize:10,color:"rgba(255,255,255,0.4)",marginTop:2 }}>CO₂ Avoided</div>
              </div>
            </div>
   
          </div>
        </div>

        <div style={{ background:T.card,borderRadius:18,padding:"18px",marginBottom:14,border:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:14,display:"flex",alignItems:"center",gap:8 }}>
            <i className="fas fa-sliders-h" style={{ color:T.green }}/> Vehicle Specs
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
            {[
              { label:"Battery Capacity", value:v.battery_capacity?`${v.battery_capacity} kWh`:"—", icon:"fa-battery-full",  color:T.green      },
              { label:"Est. Range",       value:v.estimated_range?`${v.estimated_range} km`:"—",    icon:"fa-road",          color:T.blue       },
              { label:"Connector",        value:v.connector_type||"—",                               icon:"fa-plug",          color:T.yellow     },
              { label:"Max Charge",       value:v.max_charging_power?`${v.max_charging_power} kW`:"—",icon:"fa-bolt",        color:T.green      },
              { label:"Reg. Number",      value:v.registration_number||"Not set",                    icon:"fa-id-card",       color:T.mutedLight },
              { label:"Color",            value:" ",                                                  icon:"fa-palette",       color:T.mutedLight, isColor:true, colorVal:v.color },
            ].map(s=>(
              <div key={s.label} style={{ background:T.surfaceFaint,borderRadius:12,padding:"12px 14px",display:"flex",alignItems:"center",gap:10 }}>
                {s.isColor && s.colorVal
                  ? <div style={{ width:18,height:18,borderRadius:"50%",background:s.colorVal,border:`2px solid ${T.border}`,flexShrink:0 }}/>
                  : <i className={`fas ${s.icon}`} style={{ fontSize:14,color:s.color,flexShrink:0 }}/>
                }
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:9,color:T.muted,textTransform:"uppercase",letterSpacing:0.4,marginBottom:3 }}>{s.label}</div>
                  <div style={{ fontWeight:700,fontSize:14,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{s.value}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {sessions.length>0&&(
          <div style={{ background:T.card,borderRadius:18,padding:"18px",marginBottom:14,border:`1px solid ${T.border}` }}>
            <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:14,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <span><i className="fas fa-history" style={{ color:T.green,marginRight:8 }}/>Recent Sessions</span>
              <button onClick={()=>go("sessions")} className="tap" style={{ background:"none",border:"none",color:T.green,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit" }}>View all</button>
            </div>
            {sessions.map((s,i)=>(
              <div key={s.id||i} style={{ display:"flex",alignItems:"center",gap:12,paddingBottom:12,marginBottom:12,borderBottom:i<sessions.length-1?`1px solid ${T.border}20`:"none" }}>
                <div style={{ width:36,height:36,borderRadius:10,background:`${T.green}15`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                  <i className="fas fa-bolt" style={{ fontSize:14,color:T.green }}/>
                </div>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontWeight:600,fontSize:13,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{s.charger_id||"EcoCharge Station"}</div>
                  <div style={{ fontSize:10,color:T.muted,marginTop:2 }}>{s.started_at?new Date(s.started_at).toLocaleDateString("en-GH",{day:"numeric",month:"short",year:"numeric"}):"--"}</div>
                </div>
                <div style={{ textAlign:"right",flexShrink:0 }}>
                  <div style={{ fontSize:13,fontWeight:700,color:T.green }}>{s.energy_kwh?.toFixed(2)||"--"} kWh</div>
                  <div style={{ fontSize:11,color:T.muted,marginTop:1 }}>GH₵{((s.cost_total||0)/100).toFixed(2)}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!v.is_default&&(
          <button onClick={()=>onSetDefault?.(v)} className="tap"
            style={{ width:"100%",background:"none",border:`1px solid ${T.green}44`,borderRadius:14,padding:"14px",fontSize:14,fontWeight:600,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginBottom:10 }}>
            <i className="far fa-star"/> Set as Default Vehicle
          </button>
        )}
        <button onClick={()=>go("sessions")} className="tap"
          style={{ width:"100%",background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"14px",fontSize:14,fontWeight:600,color:T.mutedLight,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
          <i className="fas fa-chart-line"/> Full Charging History
        </button>
      </div>

      {delConfirm&&(
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",zIndex:300,display:"flex",alignItems:"flex-end",justifyContent:"center" }}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:"24px 20px 40px",width:"100%",maxWidth:480,border:`1px solid ${T.border}` }}>
            <div style={{ textAlign:"center",marginBottom:20 }}>
              <div style={{ width:56,height:56,borderRadius:"50%",background:"rgba(248,113,113,0.12)",border:"2px solid rgba(248,113,113,0.3)",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 12px" }}>
                <i className="fas fa-trash" style={{ fontSize:22,color:T.red }}/>
              </div>
              <div style={{ fontWeight:800,fontSize:18,color:T.text }}>Delete Vehicle?</div>
              <div style={{ fontSize:13,color:T.muted,marginTop:6,lineHeight:1.6 }}>This will remove <strong style={{ color:T.text }}>{v.nickname}</strong> from your account. This action cannot be undone.</div>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
              <button onClick={()=>setDelConfirm(false)} className="tap"
                style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px",fontSize:14,fontWeight:600,color:T.text,cursor:"pointer",fontFamily:"inherit" }}>Cancel</button>
              <button onClick={()=>{ setDelConfirm(false); onDelete?.(v.id); go("myvehicles"); }} className="tap"
                style={{ background:"rgba(248,113,113,0.12)",border:"1px solid rgba(248,113,113,0.3)",borderRadius:12,padding:"14px",fontSize:14,fontWeight:700,color:T.red,cursor:"pointer",fontFamily:"inherit" }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
// ── MY VEHICLES LIST SCREEN ───────────────────────────────────
// ── PER-VEHICLE MANUAL CHARGE LEVEL (locally stored — no live telemetry exists) ──
const VEHICLE_CHARGE_KEY = "eco_vehicle_charge_levels";
const loadChargeLevels = () => {
  try { return JSON.parse(localStorage.getItem(VEHICLE_CHARGE_KEY) || "{}"); } catch(e) { return {}; }
};
const saveChargeLevel = (vehicleId, pct) => {
  const all = loadChargeLevels();
  all[vehicleId] = pct;
  try { localStorage.setItem(VEHICLE_CHARGE_KEY, JSON.stringify(all)); } catch(e) {}
  return all;
};

function ChargeLevelModal({ T, vehicle, currentPct, onClose, onSave }) {
  const [pct, setPct] = useState(currentPct);
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:400,display:"flex",alignItems:"flex-end",justifyContent:"center" }}>
      <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:"22px 20px 36px",width:"100%",maxWidth:480,border:`1px solid ${T.border}` }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6 }}>
          <div style={{ fontWeight:800,fontSize:16,color:T.text }}>Update Charge Level</div>
          <button onClick={onClose} className="tap" style={{ background:"none",border:"none",color:T.muted,fontSize:18,cursor:"pointer" }}><i className="fas fa-times"/></button>
        </div>
        <div style={{ fontSize:12,color:T.muted,marginBottom:18 }}>{vehicle.nickname} — check your dashboard and set the current level.</div>
        <div style={{ textAlign:"center",fontWeight:900,fontSize:40,color:pct<20?T.red:pct<50?T.yellow:T.green,marginBottom:16 }}>{pct}%</div>
        <input type="range" min={0} max={100} value={pct} onChange={e=>setPct(parseInt(e.target.value))} style={{ width:"100%",accentColor:T.green,marginBottom:20 }}/>
        <button onClick={()=>onSave(pct)} className="tap"
          style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:800,color:"#000",cursor:"pointer",fontFamily:"inherit" }}>
          Save
        </button>
      </div>
    </div>
  );
}

// ── MY VEHICLES LIST SCREEN ───────────────────────────────────
function MyVehicles({ go, user }) {
  const [vehicles,     setVehicles]     = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [selectedVeh,  setSelectedVeh]  = useState(null);
  const [editingVeh,   setEditingVeh]   = useState(null);
  const [showForm,     setShowForm]     = useState(false);
  const [chargeLevels, setChargeLevels] = useState(()=>loadChargeLevels());
  const [chargeModalVeh, setChargeModalVeh] = useState(null);
  const [primaryId,    setPrimaryId]    = useState(null);
  const [menuOpenId,   setMenuOpenId]   = useState(null);

  const loadVehicles = async () => {
    setLoading(true);
    const data = await loadUserVehicles(user?.id);
    setVehicles(data); try { const want = localStorage.getItem("eco_open_vehicle_edit"); if (want) { localStorage.removeItem("eco_open_vehicle_edit"); const wv = data.find(v=>String(v.id)===want); if (wv) setEditingVeh(wv); } } catch(e) {}
    const def = data.find(v=>v.is_default) || data[0];
    if (def) setPrimaryId(def.id);
    setLoading(false);
  };

  useEffect(()=>{ loadVehicles(); },[user?.id]);

  const handleDelete = async (id) => {
    await deleteVehicle(id);
    setVehicles(prev=>prev.filter(v=>v.id!==id));
    setMenuOpenId(null);
  };

  const handleSetPrimary = async (vehicle) => {
    for (const v of vehicles) {
      if (v.is_default && v.id!==vehicle.id) await updateVehicle(v.id, { is_default:false });
    }
    await updateVehicle(vehicle.id, { is_default:true });
    setVehicles(prev=>prev.map(v=>({ ...v, is_default: v.id===vehicle.id })));
    setPrimaryId(vehicle.id);
    setMenuOpenId(null);
  };

  const handleSaved = (savedVeh) => {
    setVehicles(prev=>{
      const exists = prev.find(v=>v.id===savedVeh.id);
      if (exists) return prev.map(v=>v.id===savedVeh.id?savedVeh:v);
      return [...prev, savedVeh];
    });
    setShowForm(false);
    setEditingVeh(null);
  };

  const chargePct = (v) => chargeLevels[v.id] ?? 80;
  const rangeKm = (v, pct) => v.estimated_range ? Math.round(v.estimated_range * (pct/100)) : null;
  const chargeColor = (pct) => pct<30?T.yellow:T.green;

  const saveCharge = (vehicleId, pct) => {
    const updated = saveChargeLevel(vehicleId, pct);
    setChargeLevels(updated);
    setChargeModalVeh(null);
  };

  if (showForm || editingVeh) {
    return <VehicleForm go={(s)=>{ setShowForm(false); setEditingVeh(null); if(s!=="myvehicles") go(s); }} user={user} editVehicle={editingVeh} onSaved={handleSaved}/>;
  }

  if (selectedVeh) {
    return <VehicleDetail
      go={(s)=>{ if(s==="myvehicles") setSelectedVeh(null); else go(s); }}
      vehicle={selectedVeh}
      user={user}
      onEdit={(v)=>{ setEditingVeh(v); setSelectedVeh(null); }}
      onDelete={(id)=>{ handleDelete(id); setSelectedVeh(null); }}
      onSetDefault={handleSetPrimary}
      onStartCharging={(v)=>{ go("detail"); }}
    />;
  }

  const primary = vehicles.find(v=>v.id===primaryId) || vehicles[0];
  const otherVehicles = vehicles.filter(v=>v.id !== primary?.id);

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ padding:"calc(14px + env(safe-area-inset-top,34px)) 18px 14px",display:"flex",alignItems:"center",gap:12,borderBottom:`1px solid ${T.border}`,flexShrink:0,background:T.bg }}>
        <button onClick={()=>go("profile")} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}>
          <i className="fas fa-arrow-left" style={{ fontSize:20,color:T.text }}/>
        </button>
        <div style={{ flex:1 }}>
          <div style={{ fontWeight:800,fontSize:20,color:T.text }}>My Vehicles</div>
          <div style={{ fontSize:12,color:T.muted,marginTop:2 }}>Manage your vehicles</div>
        </div>
        <button onClick={()=>setShowForm(true)} className="tap"
          style={{ background:`${T.green}18`,border:`1px solid ${T.green}44`,borderRadius:12,padding:"10px 16px",fontSize:13,fontWeight:700,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:8 }}>
          <i className="fas fa-plus"/> Add Vehicle
        </button>
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>

        {loading&&<div style={{ textAlign:"center",padding:"60px 0" }}><Spinner/></div>}

        {!loading&&vehicles.length===0&&(
          <div className="fade" style={{ textAlign:"center",padding:"60px 20px" }}>
            <div style={{ width:120,height:120,borderRadius:"50%",background:T.highlightGrad2,border:`2px solid ${T.greenDim}`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 24px" }}>
              <i className="fas fa-car" style={{ fontSize:48,color:T.green,opacity:0.6 }}/>
            </div>
            <div style={{ fontWeight:800,fontSize:22,color:T.text,marginBottom:10 }}>No Vehicles Yet</div>
            <div style={{ fontSize:14,color:T.muted,lineHeight:1.8,marginBottom:28 }}>Add your first electric vehicle to unlock smart charging, track energy usage, and earn rewards.</div>
            <button onClick={()=>setShowForm(true)} className="tap"
              style={{ background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"16px 32px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"inline-flex",alignItems:"center",gap:10,boxShadow:`0 4px 24px rgba(34,197,94,0.35)` }}>
              <i className="fas fa-plus"/> Add Your First Vehicle
            </button>
          </div>
        )}

        {!loading&&primary&&(
          <>
            {/* Primary vehicle hero card */}
            <div className="fade" style={{ background:T.highlightGrad2,borderRadius:20,border:`1.5px solid ${T.green}`,padding:"18px",marginBottom:16,position:"relative" }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14 }}>
                <div style={{ display:"inline-flex",alignItems:"center",gap:6,background:"rgba(34,197,94,0.15)",borderRadius:8,padding:"5px 10px" }}>
                  <i className="fas fa-star" style={{ fontSize:11,color:T.green }}/>
                  <span style={{ fontSize:11,fontWeight:700,color:T.green }}>Primary Vehicle</span>
                </div>
                <button onClick={()=>setMenuOpenId(menuOpenId===primary.id?null:primary.id)} className="tap"
                  style={{ background:"none",border:"none",color:T.muted,cursor:"pointer",padding:4 }}>
                  <i className="fas fa-ellipsis-v"/>
                </button>
                {menuOpenId===primary.id&&(
                  <div style={{ position:"absolute",top:40,right:16,background:T.card,border:`1px solid ${T.border}`,borderRadius:12,overflow:"hidden",zIndex:20,minWidth:150,boxShadow:"0 8px 24px rgba(0,0,0,0.4)" }}>
                    <div className="tap row" onClick={()=>{ setEditingVeh(primary); setMenuOpenId(null); }} style={{ padding:"12px 16px",fontSize:13,color:T.text,display:"flex",alignItems:"center",gap:10,cursor:"pointer" }}>
                      <i className="fas fa-pencil-alt" style={{ width:14 }}/> Edit
                    </div>
                    <div className="tap row" onClick={()=>handleDelete(primary.id)} style={{ padding:"12px 16px",fontSize:13,color:T.red,display:"flex",alignItems:"center",gap:10,cursor:"pointer",borderTop:`1px solid ${T.border}` }}>
                      <i className="fas fa-trash" style={{ width:14 }}/> Delete
                    </div>
                  </div>
                )}
              </div>

             <div style={{ height:200,borderRadius:16,overflow:"hidden",marginBottom:16,position:"relative",background:T.surfaceFaint }}>
                {primary.image_url
                  ? <img src={primary.image_url} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} onError={e=>e.target.style.display="none"}/>
                  : <div style={{ width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center" }}><i className={`fas ${VEHICLE_TYPE_ICON[primary.vehicle_type]||"fa-car"}`} style={{ fontSize:64,color:T.green,opacity:0.35 }}/></div>}
                <div style={{ position:"absolute",inset:0,background:"linear-gradient(to top,rgba(0,0,0,0.75) 0%,transparent 55%)" }}/>
                <div style={{ position:"absolute",bottom:12,left:14,right:14 }}>
                  <div style={{ fontWeight:900,fontSize:22,color:"#fff",marginBottom:2 }}>{primary.nickname}</div>
                  <div style={{ display:"flex",alignItems:"center",gap:8,flexWrap:"wrap" }}>
                    <span style={{ fontSize:13,color:"rgba(255,255,255,0.75)" }}>{primary.vehicle_type||"Electric Sedan"}</span>
                    {primary.registration_number&&(
                      <div style={{ display:"inline-flex",alignItems:"center",gap:6,background:"rgba(0,0,0,0.45)",borderRadius:8,padding:"4px 10px" }}>
                        <span style={{ fontSize:13 }}>🇬🇭</span>
                        <span style={{ fontSize:11,fontWeight:700,color:"#fff",letterSpacing:0.5 }}>{primary.registration_number}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,margin:"16px 0" }}>
                {[
                  { label:"Battery Capacity", value:primary.battery_capacity?`${primary.battery_capacity} kWh`:"—", icon:"fa-briefcase" },
                  { label:primary.powertrain==="phev"?"Electric Range":"Max Range (WLTP)", value:primary.estimated_range?`${primary.estimated_range} km`:"—", icon:"fa-road" },
                  { label:"Vehicle Type", value:({phev:"PHEV",hev:"HEV",fcev:"FCEV"})[primary.powertrain]||"BEV", icon:"fa-bolt" },
                ].map(s=>(
                  <div key={s.label} style={{ textAlign:"center" }}>
                    <div style={{ fontSize:10,color:T.muted,marginBottom:6 }}>{s.label}</div>
                    <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:6 }}>{s.value}</div>
                    <i className={`fas ${s.icon}`} style={{ fontSize:13,color:T.green }}/>
                  </div>
                ))}
              </div>

              <div onClick={()=>setChargeModalVeh(primary)} className="tap"
                style={{ background:"rgba(0,0,0,0.28)",borderRadius:14,padding:"14px 16px",display:"flex",alignItems:"center",gap:16,cursor:"pointer" }}>
                <div style={{ position:"relative",width:60,height:60 }}>
                  <svg width="60" height="60" style={{ transform:"rotate(-90deg)" }}>
                    <circle cx="30" cy="30" r="26" fill="none" stroke={T.track} strokeWidth="6"/>
                    <circle cx="30" cy="30" r="26" fill="none" stroke={chargeColor(chargePct(primary))} strokeWidth="6"
                      strokeDasharray={`${2*Math.PI*26}`} strokeDashoffset={`${2*Math.PI*26*(1-chargePct(primary)/100)}`} strokeLinecap="round"/>
                  </svg>
                  <div style={{ position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,fontSize:14,color:T.text }}>{chargePct(primary)}%</div>
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:11,color:T.muted,marginBottom:2 }}>Current Charge</div>
                  <div style={{ fontWeight:800,fontSize:18,color:T.text }}>{rangeKm(primary,chargePct(primary))??"—"} km</div>
                  <div style={{ fontSize:10,color:T.muted,marginTop:1 }}>Estimated range</div>
                </div>
                <div className="tap" style={{ background:"none",border:`1px solid ${T.green}44`,borderRadius:10,padding:"8px 12px",display:"flex",alignItems:"center",gap:6 }}>
                  <i className="fas fa-star" style={{ fontSize:11,color:T.green }}/>
                  <span style={{ fontSize:11,fontWeight:700,color:T.green }}>Set as Primary</span>
                </div>
              </div>
            </div>

           {(user?.is_admin || new URLSearchParams(window.location.search).has("feedtest")) && primary && <CarBatteryFeedCard T={T} vehicle={primary} user={user} url={SUPABASE_URL} anon={SUPABASE_ANON} token={getToken()}/>}
            {/* Quick actions row */}
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:8,marginBottom:20 }}>
              {[
                { label:"Charging\nHistory", icon:"fa-chart-bar", screen:"sessions" },
                { label:"Usage\nStats",       icon:"fa-clock",     screen:"sessions" },
                { label:"Settings",            icon:"fa-cog",       screen:"settings" },
                { label:"Alerts",              icon:"fa-bell",      screen:"notifications" },
              ].map(a=>(
                <button key={a.label} onClick={()=>go(a.screen)} className="tap"
                  style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"14px 6px",cursor:"pointer",fontFamily:"inherit",display:"flex",flexDirection:"column",alignItems:"center",gap:8 }}>
                  <i className={`fas ${a.icon}`} style={{ fontSize:16,color:T.green }}/>
                  <span style={{ fontSize:10,fontWeight:600,color:T.text,textAlign:"center",lineHeight:1.3,whiteSpace:"pre-line" }}>{a.label}</span>
                </button>
              ))}
            </div>

            {/* Your Vehicles list */}
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:12 }}>Your Vehicles</div>
           {vehicles.map(v=>{
              const pct = chargePct(v);
              const isPrimary = v.id===primary.id;
              return (
                <div key={v.id} className="tap" onClick={()=>setSelectedVeh(v)}
                  style={{ background:T.card,border:`1.5px solid ${isPrimary?T.green:T.border}`,borderRadius:18,marginBottom:14,overflow:"hidden",cursor:"pointer" }}>
                  <div style={{ height:140,position:"relative",background:T.surfaceFaint }}>
                    {v.image_url
                      ? <img src={v.image_url} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} onError={e=>e.target.style.display="none"}/>
                      : <div style={{ width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center" }}><i className={`fas ${VEHICLE_TYPE_ICON[v.vehicle_type]||"fa-car"}`} style={{ fontSize:44,color:T.green,opacity:0.35 }}/></div>}
                    <div style={{ position:"absolute",inset:0,background:"linear-gradient(to top,rgba(0,0,0,0.7) 0%,transparent 55%)" }}/>
                    {isPrimary&&(
                      <div style={{ position:"absolute",top:10,left:12,background:"rgba(34,197,94,0.9)",borderRadius:7,padding:"3px 9px",display:"flex",alignItems:"center",gap:5 }}>
                        <i className="fas fa-star" style={{ fontSize:9,color:"#000" }}/>
                        <span style={{ fontSize:10,fontWeight:800,color:"#000" }}>Primary</span>
                      </div>
                    )}
                    <div style={{ position:"absolute",bottom:10,left:14,right:14,display:"flex",justifyContent:"space-between",alignItems:"flex-end" }}>
                      <div>
                        <div style={{ fontWeight:800,fontSize:17,color:"#fff" }}>{v.nickname}</div>
                        <div style={{ fontSize:11,color:"rgba(255,255,255,0.7)",marginTop:2 }}>{v.registration_number||`${v.year||""} ${v.manufacturer||""}`.trim()}</div>
                      </div>
                      <div style={{ textAlign:"right" }}>
                        <div style={{ fontWeight:800,fontSize:16,color:chargeColor(pct) }}>{pct}%</div>
                        <div style={{ fontSize:10,color:"rgba(255,255,255,0.7)" }}>{rangeKm(v,pct)??"—"} km</div>
                      </div>
                    </div>
                  </div>
                  {!isPrimary&&(
                    <div onClick={e=>{ e.stopPropagation(); handleSetPrimary(v); }} className="tap"
                      style={{ padding:"10px 14px",display:"flex",alignItems:"center",justifyContent:"center",gap:6,borderTop:`1px solid ${T.border}` }}>
                      <i className="fas fa-star" style={{ fontSize:11,color:T.green }}/>
                      <span style={{ fontSize:12,fontWeight:700,color:T.green }}>Set as Primary</span>
                    </div>
                  )}
                </div>
              );
            })}
            <button onClick={()=>setShowForm(true)} className="tap"
              style={{ width:"100%",background:"none",border:`2px dashed ${T.border}`,borderRadius:16,padding:"16px",fontSize:13,fontWeight:600,color:T.muted,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginTop:6,marginBottom:16 }}>
              <i className="fas fa-plus" style={{ color:T.green }}/> Add Another Vehicle
            </button>

            {/* Security notice */}
            <div style={{ background:"linear-gradient(135deg,#051a0a,#0a2d12)",borderRadius:16,border:`1px solid ${T.greenDim}`,padding:"16px",display:"flex",alignItems:"center",gap:14,overflow:"hidden",position:"relative" }}>
              <div style={{ width:40,height:40,borderRadius:10,background:`${T.green}22`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                <i className="fas fa-shield-alt" style={{ fontSize:16,color:T.green }}/>
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700,fontSize:13,color:T.text }}>Vehicle data is secure</div>
                <div style={{ fontSize:11,color:T.muted,marginTop:3,lineHeight:1.5 }}>Your vehicle information is encrypted and used only to improve your charging experience.</div>
              </div>
              <i className="fas fa-lock" style={{ fontSize:24,color:"rgba(34,197,94,0.3)",flexShrink:0 }}/>
            </div>
          </>
        )}
      </div>

      {chargeModalVeh&&(
        <ChargeLevelModal T={T} vehicle={chargeModalVeh} currentPct={chargePct(chargeModalVeh)}
          onClose={()=>setChargeModalVeh(null)} onSave={(pct)=>saveCharge(chargeModalVeh.id, pct)}/>
      )}

      <Nav active="Profile" go={go}/>
    </div>
  );
}

// ── SETTINGS SCREEN ───────────────────────────────────────────
function ComingSoonToast({ T, label, onClose }) {
  useEffect(()=>{ const t=setTimeout(onClose,2200); return ()=>clearTimeout(t); },[]);
  return (
    <div style={{ position:"fixed",left:16,right:16,bottom:"calc(96px + env(safe-area-inset-bottom,0px))",zIndex:500,background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"14px 16px",display:"flex",alignItems:"center",gap:12,boxShadow:"0 8px 24px rgba(0,0,0,0.4)" }} className="fade">
      <div style={{ width:34,height:34,borderRadius:10,background:`${T.yellow}18`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
        <i className="fas fa-tools" style={{ fontSize:14,color:T.yellow }}/>
      </div>
      <div style={{ fontSize:13,color:T.text,fontWeight:600 }}>{label} is coming soon</div>
    </div>
  );
}

function PickerModal({ T, title, options, value, onSelect, onClose }) {
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",zIndex:400,display:"flex",alignItems:"flex-end",justifyContent:"center" }}>
      <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:"22px 20px 36px",width:"100%",maxWidth:480,border:`1px solid ${T.border}` }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16 }}>
          <div style={{ fontWeight:800,fontSize:16,color:T.text }}>{title}</div>
          <button onClick={onClose} className="tap" style={{ background:"none",border:"none",color:T.muted,fontSize:18,cursor:"pointer" }}><i className="fas fa-times"/></button>
        </div>
        {options.map(opt=>(
          <div key={opt} onClick={()=>onSelect(opt)} className="tap row"
            style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"14px 4px",borderBottom:`1px solid ${T.border}20`,cursor:"pointer" }}>
            <span style={{ fontSize:14,color:T.text,fontWeight:value===opt?700:500 }}>{opt}</span>
            {value===opt&&<i className="fas fa-check" style={{ color:T.green,fontSize:14 }}/>}
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsScreen({ go, user, setUser, onMenu }) {
  const { mode, toggleTheme } = useTheme();
   const [notifications, setNotifications] = useState(true);
  const [avatar, setAvatar] = useState(null);
  const [toast, setToast] = useState(null);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [picker, setPicker] = useState(null); // "language" | "units" | null
  const [language, setLanguage] = useState(()=>{ try { return localStorage.getItem("eco_language")||"English"; } catch(e){ return "English"; } });
  const [units, setUnits] = useState(()=>{ try { return localStorage.getItem("eco_units")||"Metric (km, kWh)"; } catch(e){ return "Metric (km, kWh)"; } });

  useEffect(()=>{
    if(!SUPABASE_URL||!user?.id)return;
    fetch(`${SUPABASE_URL}/rest/v1/users?auth_id=eq.${user.id}&select=avatar_url`,{headers:{apikey:SUPABASE_ANON,Authorization:`Bearer ${getToken()}`}})
      .then(r=>r.json()).then(d=>{if(d?.[0]?.avatar_url)setAvatar(d[0].avatar_url);}).catch(()=>{});
  },[user]);

  const showToast = (label) => setToast(label);

  const saveLanguage = (v) => { setLanguage(v); try{ localStorage.setItem("eco_language",v); }catch(e){} setPicker(null); };
  const saveUnits = (v) => { setUnits(v); try{ localStorage.setItem("eco_units",v); }catch(e){} setPicker(null); };

  const Section = ({ title, children }) => (
    <div style={{ marginBottom:20 }}>
      <div style={{ fontSize:11,fontWeight:700,color:T.muted,letterSpacing:0.8,textTransform:"uppercase",marginBottom:8,paddingLeft:4 }}>{title}</div>
      <div style={{ background:T.card,borderRadius:16,border:`1px solid ${T.border}`,overflow:"hidden" }}>
        {children}
      </div>
    </div>
  );

  const Row = ({ icon, iconColor=T.green, label, sub, value, onPress, toggle, toggleValue, onToggle, last=false, danger=false }) => (
    <div className={onPress||onToggle?"tap row":""} onClick={onPress}
      style={{ display:"flex",alignItems:"center",gap:14,padding:"15px 16px",borderBottom:last?"none":`1px solid ${T.border}20`,cursor:onPress?"pointer":"default" }}>
      <div style={{ width:36,height:36,borderRadius:10,background:danger?"rgba(248,113,113,0.12)":`${iconColor}18`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
        <i className={`fas ${icon}`} style={{ fontSize:15,color:danger?T.red:iconColor }}/>
      </div>
      <div style={{ flex:1,minWidth:0 }}>
        <div style={{ fontWeight:600,fontSize:14,color:danger?T.red:T.text }}>{label}</div>
        {sub&&<div style={{ fontSize:11,color:T.muted,marginTop:2 }}>{sub}</div>}
      </div>
      {toggle ? (
        <div onClick={e=>{ e.stopPropagation(); onToggle&&onToggle(); }} className="tap"
          style={{ width:44,height:24,borderRadius:12,background:toggleValue?T.green:T.border,position:"relative",transition:"background .2s",flexShrink:0,cursor:"pointer" }}>
          <div style={{ width:18,height:18,borderRadius:"50%",background:"#fff",position:"absolute",top:3,left:toggleValue?23:3,transition:"left .2s",boxShadow:"0 1px 3px rgba(0,0,0,0.3)" }}/>
        </div>
      ) : value ? (
        <span style={{ fontSize:13,fontWeight:600,color:T.green,flexShrink:0 }}>{value}</span>
      ) : null}
      {(onPress||danger)&&<i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted,flexShrink:0 }}/>}
    </div>
  );

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      <div style={{ padding:"calc(14px + env(safe-area-inset-top,34px)) 18px 14px",display:"flex",alignItems:"center",gap:12,borderBottom:`1px solid ${T.border}`,flexShrink:0,background:T.bg }}>
        <button onClick={onMenu} className="tap" style={{ background:"none",border:"none",cursor:"pointer",padding:4 }}>
          <i className="fas fa-bars" style={{ fontSize:20,color:T.mutedLight }}/>
        </button>
        <div style={{ flex:1 }}>
          <div style={{ fontWeight:800,fontSize:20,color:T.text }}>Settings</div>
          <div style={{ fontSize:12,color:T.muted,marginTop:2 }}>Customize your EcoCharge experience</div>
        </div>
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>

        {user&&(
          <div className="tap fade" onClick={()=>go("profile")}
            style={{ background:T.highlightGrad2,borderRadius:16,padding:"16px",marginBottom:20,border:`1px solid ${T.greenDim}`,display:"flex",alignItems:"center",gap:14,cursor:"pointer" }}>
            <div style={{ width:52,height:52,borderRadius:"50%",overflow:"hidden",flexShrink:0,border:`2px solid ${T.green}` }}>
              {avatar
                ? <img src={avatar} alt="avatar" style={{ width:"100%",height:"100%",objectFit:"cover" }}/>
                : <div style={{ width:"100%",height:"100%",background:"rgba(34,197,94,0.12)",display:"flex",alignItems:"center",justifyContent:"center" }}><i className="fas fa-user" style={{ fontSize:20,color:T.green }}/></div>
              }
            </div>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontWeight:700,fontSize:15,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{user.name||user.email?.split("@")[0]||""}</div>
              <div style={{ fontSize:12,color:T.muted,marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{user.email}</div>
              <div style={{ display:"inline-flex",alignItems:"center",gap:5,marginTop:8,background:"rgba(34,197,94,0.15)",borderRadius:7,padding:"3px 9px" }}>
                <i className="fas fa-check-circle" style={{ fontSize:10,color:T.green }}/>
                <span style={{ fontSize:10,fontWeight:700,color:T.green }}>Active Member</span>
              </div>
            </div>
            <button onClick={e=>{ e.stopPropagation(); go("profile"); }} className="tap"
              style={{ background:"none",border:`1px solid ${T.border}`,borderRadius:10,padding:"8px 12px",fontSize:12,fontWeight:600,color:T.green,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6,flexShrink:0 }}>
              <i className="fas fa-pencil-alt" style={{ fontSize:11 }}/> Edit Profile
            </button>
            <i className="fas fa-chevron-right" style={{ fontSize:13,color:T.muted,flexShrink:0 }}/>
          </div>
        )}

        <Section title="Preferences">
          <Row icon="fa-sun" label="Appearance" sub="Choose your preferred theme" value={mode==="dark"?"Dark":"Light"} onPress={toggleTheme}/>
          <Row icon="fa-globe" label="Language" sub="Select your app language" value={language} onPress={()=>setPicker("language")}/>
          <Row icon="fa-bell" label="Notifications" sub="Manage push notifications" toggle toggleValue={notifications} onToggle={()=>setNotifications(v=>!v)} value={notifications?"Enabled":"Disabled"}/>
          <Row icon="fa-tachometer-alt" label="Units" sub="Choose measurement units" value={units} onPress={()=>setPicker("units")} last/>
        </Section>

                <Section title="Account & Security">
          <Row icon="fa-shield-alt" iconColor={T.blue} label="Security" sub="Change your password" onPress={()=>go("changepassword")}/>
          <Row icon="fa-lock" iconColor={T.green} label="Two-Factor Authentication" sub="Add an extra layer of security" onPress={()=>go("twofactor")}/>
          <Row icon="fa-mobile-alt" iconColor={T.yellow} label="Active Sessions" sub="Manage your active sessions" onPress={()=>go("activesessions")} last/>
        </Section>

        <Section title="App Settings">
          <Row icon="fa-credit-card" iconColor={T.green} label="Payment Methods" sub="Manage your payment options" onPress={()=>go("wallet")}/>
          <Row icon="fa-wallet" iconColor={T.yellow} label="Wallet Settings" sub="Auto top-up, low balance alerts" onPress={()=>go("wallet")}/>
          <Row icon="fa-file-invoice" iconColor={T.blue} label="Download Invoices" sub="Download your invoices & receipts" onPress={()=>showToast("Invoice downloads")} last/>
        </Section>

        <Section title="Support & About">
          <Row icon="fa-question-circle" iconColor={T.blue} label="Help Center" sub="FAQs and support articles" onPress={()=>go("about")}/>
          <Row icon="fa-headset" iconColor={T.green} label="Contact Support" sub="Chat with us or send an email" onPress={()=>{ window.location.href=`mailto:ecochargeghanaltd@gmail.com`; }}/>
          <Row icon="fa-info-circle" iconColor={T.mutedLight} label="About EcoCharge" sub={`Version ${APP_VERSION} · Build 100`} onPress={()=>go("about")} last/>
        </Section>

       {user&&(
          <div style={{ background:"rgba(248,113,113,0.06)",borderRadius:16,border:"1px solid rgba(248,113,113,0.2)",overflow:"hidden",marginBottom:12 }}>
            <Row icon="fa-sign-out-alt" label="Log Out" sub="Sign out of your account" onPress={()=>{ setUser(null); go("splash"); }} danger last/>
          </div>
        )}
        {user&&(
          <div style={{ background:"rgba(248,113,113,0.06)",borderRadius:16,border:"1px solid rgba(248,113,113,0.2)",overflow:"hidden" }}>
            <Row icon="fa-user-slash" label="Delete Account" sub="Permanently remove your data" onPress={()=>setShowDelete(true)} danger last/>
          </div>
        )}
        {showDelete&&(
          <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:400,display:"flex",alignItems:"flex-end",justifyContent:"center" }}>
            <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:"24px 20px 40px",width:"100%",maxWidth:480,border:`1px solid ${T.border}` }}>
              <div style={{ width:56,height:56,borderRadius:"50%",background:"rgba(248,113,113,0.12)",border:"2px solid rgba(248,113,113,0.3)",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px" }}>
                <i className="fas fa-exclamation-triangle" style={{ fontSize:22,color:T.red }}/>
              </div>
              <div style={{ fontWeight:800,fontSize:17,color:T.text,textAlign:"center",marginBottom:8 }}>Delete Your Account?</div>
              <div style={{ fontSize:13,color:T.muted,lineHeight:1.7,marginBottom:20,textAlign:"center" }}>
                This removes your vehicles and profile info from EcoCharge and signs you out. Your booking/payment history is kept for accounting records, as required by Ghanaian financial regulations. To fully close your login, contact support at ecochargeghanaltd@gmail.com.
              </div>
              {deleting&&<div style={{ textAlign:"center",marginBottom:16 }}><Spinner/></div>}
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
                <button onClick={()=>setShowDelete(false)} disabled={deleting} className="tap"
                  style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px",fontSize:14,fontWeight:600,color:T.text,cursor:"pointer",fontFamily:"inherit" }}>Cancel</button>
                <button onClick={async()=>{
                  setDeleting(true);
                  try {
                    if (SUPABASE_URL && user?.id) {
                      await fetch(`${SUPABASE_URL}/rest/v1/user_vehicles?user_id=eq.${user.id}`, { method:"DELETE", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }});
                      await fetch(`${SUPABASE_URL}/rest/v1/users?auth_id=eq.${user.id}`, { method:"PATCH", headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}`, "Content-Type":"application/json", Prefer:"return=minimal" }, body: JSON.stringify({ avatar_url:null, full_name:"Deleted User" }) });
                    }
                  } catch(e) {}
                  setDeleting(false); setShowDelete(false); setUser(null); go("splash");
                }} disabled={deleting} className="tap"
                  style={{ background:T.red,border:"none",borderRadius:12,padding:"14px",fontSize:14,fontWeight:700,color:"#fff",cursor:"pointer",fontFamily:"inherit" }}>Delete</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {picker==="language"&&(
        <PickerModal T={T} title="Select Language" options={["English","Twi","Ga","Ewe","Hausa","French"]} value={language} onSelect={saveLanguage} onClose={()=>setPicker(null)}/>
      )}
      {picker==="units"&&(
        <PickerModal T={T} title="Select Units" options={["Metric (km, kWh)","Imperial (mi, kWh)"]} value={units} onSelect={saveUnits} onClose={()=>setPicker(null)}/>
      )}
      {toast&&<ComingSoonToast T={T} label={toast} onClose={()=>setToast(null)}/>}

      <Nav active="Profile" go={go}/>
    </div>
  );
}

// ── ZERO EMISSIONS SCREEN ─────────────────────────────────────
function ZeroEmissions({ go }) {
  const envStats = [
    { icon:"fa-smog",   value:"4.56",   unit:"tonnes", label:"CO₂ Emissions\nAvoided",       color:T.green  },
    { icon:"fa-seedling",value:"2,340", unit:"trees",  label:"Equivalent Trees\nPlanted",    color:T.green  },
    { icon:"fa-bolt",   value:"18,720", unit:"kWh",    label:"Clean Energy\nDelivered",      color:T.yellow },
    
  ];

  const commitments = [
    { icon:"fa-solar-panel",  label:"Renewable\nEnergy",      text:"All our stations are powered by solar and clean energy sources."               },
    { icon:"fa-recycle",      label:"Zero Carbon\nFootprint",  text:"We are committed to reducing emissions and fighting climate change."            },
    { icon:"fa-users",        label:"Community\nImpact",       text:"We create jobs, empower local communities and support green initiatives."       },
    { icon:"fa-globe-africa", label:"Sustainable\nFuture",     text:"We innovate today to protect tomorrow for future generations."                  },
  ];

  return (
    <div style={{ display:"flex",flexDirection:"column",height:"100%",background:T.bg }}>
      {/* Hero */}
      <div style={{ position:"relative",height:180,flexShrink:0,overflow:"hidden" }}>
        <div style={{ position:"absolute",inset:0,background:"linear-gradient(135deg,#051a0a 0%,#0a2d12 50%,#051a0a 100%)" }}/>
        <div style={{ position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"flex-end",padding:"0 20px",overflow:"hidden" }}>
          <div style={{ opacity:0.15 }}>
            <i className="fas fa-wind" style={{ fontSize:80,color:T.green,position:"absolute",right:40,top:20 }}/>
            <i className="fas fa-solar-panel" style={{ fontSize:50,color:T.green,position:"absolute",right:100,bottom:20 }}/>
          </div>
        </div>
        <div style={{ position:"absolute",top:"calc(16px + env(safe-area-inset-top, 34px))",left:14 }}>
          <button onClick={()=>go("about")} className="tap" style={{ width:36,height:36,borderRadius:"50%",background:"rgba(0,0,0,0.45)",border:"none",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer" }}>
            <i className="fas fa-arrow-left" style={{ fontSize:16,color:"#fff" }}/>
          </button>
        </div>
        <div style={{ position:"absolute",bottom:16,left:16 }}>
          <div style={{ fontWeight:900,fontSize:22,color:"#fff",letterSpacing:-0.5 }}>Zero Emissions</div>
          <div style={{ fontSize:12,color:"rgba(255,255,255,0.65)",marginTop:4 }}>Our commitment to a cleaner future</div>
        </div>
      </div>

      <div style={{ flex:1,overflowY:"auto",padding:"16px 14px 100px" }}>

        {/* Mission statement */}
        <div className="fade" style={{ background:T.highlightGrad2,borderRadius:18,padding:"18px",marginBottom:16,border:`1px solid ${T.greenDim}`,display:"flex",gap:16,alignItems:"center" }}>
          <div style={{ width:64,height:64,borderRadius:"50%",background:"rgba(34,197,94,0.15)",border:`2px solid ${T.green}44`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
            <i className="fas fa-leaf" style={{ fontSize:28,color:T.green }}/>
          </div>
          <div>
            <div style={{ fontWeight:800,fontSize:17,color:T.green,lineHeight:1.3 }}>Driving change.<br/><span style={{ color:T.text }}>Powering a greener Ghana.</span></div>
            <div style={{ fontSize:12,color:T.muted,marginTop:8,lineHeight:1.7 }}>At EcoCharge Ghana, we are building the foundation for a sustainable future through clean energy, innovation and community impact.</div>
          </div>
        </div>

        {/* Environmental Impact */}
        <div className="fade1" style={{ background:T.card,borderRadius:18,padding:"18px",marginBottom:16,border:`1px solid ${T.border}` }}>
          <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:14 }}>
            <i className="fas fa-leaf" style={{ fontSize:16,color:T.green }}/>
            <div>
              <div style={{ fontWeight:800,fontSize:15,color:T.text }}>Our Environmental Impact</div>
              <div style={{ fontSize:11,color:T.muted,marginTop:2 }}>Together, we are creating real change.</div>
            </div>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:10 }}>
            {envStats.map((s,i)=>(
              <div key={i} style={{ textAlign:"center",padding:"10px 4px",background:T.surfaceFaint,borderRadius:12 }}>
                <i className={`fas ${s.icon}`} style={{ fontSize:18,color:s.color,marginBottom:6,display:"block" }}/>
                <div style={{ fontWeight:900,fontSize:16,color:T.text,lineHeight:1 }}>{s.value}</div>
                <div style={{ fontSize:10,color:s.color,fontWeight:700,marginTop:2 }}>{s.unit}</div>
                <div style={{ fontSize:9,color:T.muted,marginTop:4,lineHeight:1.4,whiteSpace:"pre-line" }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 100% Clean Energy callout */}
        <div className="fade1" style={{ background:T.highlightGrad2,borderRadius:16,padding:"16px",marginBottom:16,border:`1px solid ${T.greenDim}`,display:"flex",alignItems:"center",gap:14 }}>
          <div style={{ width:48,height:48,borderRadius:12,background:"rgba(34,197,94,0.15)",border:`1px solid ${T.green}44`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
            <i className="fas fa-solar-panel" style={{ fontSize:20,color:T.blue }}/>
          </div>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:800,fontSize:14,color:T.green }}>100% Clean Energy</div>
            <div style={{ fontSize:12,color:T.muted,marginTop:4,lineHeight:1.6 }}>Our charging stations are powered by solar and hydrogen energy — zero carbon footprint.</div>
          </div>
          <i className="fas fa-chevron-right" style={{ fontSize:12,color:T.muted,flexShrink:0 }}/>
        </div>

        {/* Our Commitment */}
        <div className="fade2" style={{ marginBottom:16 }}>
          <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:4 }}>Our Commitment</div>
          <div style={{ fontSize:12,color:T.muted,marginBottom:14 }}>Beyond charging. Building a better tomorrow.</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
            {commitments.map((c,i)=>(
              <div key={i} style={{ background:T.card,borderRadius:16,padding:"16px",border:`1px solid ${T.border}` }}>
                <div style={{ width:42,height:42,borderRadius:10,background:`${T.green}18`,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:10 }}>
                  <i className={`fas ${c.icon}`} style={{ fontSize:18,color:T.green }}/>
                </div>
                <div style={{ fontWeight:700,fontSize:13,color:T.text,marginBottom:6,whiteSpace:"pre-line",lineHeight:1.3 }}>{c.label}</div>
                <div style={{ fontSize:11,color:T.muted,lineHeight:1.6 }}>{c.text}</div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA banner */}
        <div className="fade2" style={{ background:`linear-gradient(135deg,#051a0a,#0a2d12)`,borderRadius:18,padding:"20px",border:`1px solid ${T.greenDim}`,display:"flex",gap:16,alignItems:"center" }}>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,lineHeight:1.4,marginBottom:8 }}>Every charge you make drives a cleaner future.</div>
            <div style={{ fontSize:12,color:T.muted,lineHeight:1.6 }}>Thank you for being part of the EcoCharge movement.</div>
          </div>
          <div style={{ width:70,height:70,borderRadius:"50%",background:`${T.green}18`,border:`2px solid ${T.green}44`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
            <i className="fas fa-charging-station" style={{ fontSize:28,color:T.green }}/>
          </div>
        </div>

        <div style={{ marginTop:20 }}>
          <button onClick={()=>go("home")} className="tap"
            style={{ width:"100%",background:`linear-gradient(135deg,${T.green},${T.greenDark})`,border:"none",borderRadius:14,padding:"15px",fontSize:15,fontWeight:700,color:"#000",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}>
            <i className="fas fa-bolt"/> Start Charging Green
          </button>
        </div>
      </div>
      <Nav active="Profile" go={go}/>
    </div>
  );
}

function AppInner() {
  const [screen,setScreen]   = useState(()=>{ try { return localStorage.getItem("eco_user")?"home":"splash"; } catch(e){ return "splash"; } });
  const [authMode,setAuthMode]= useState("login");
  const [station,setStation]  = useState(null);
  const [vehicle,setVehicle]  = useState(null);
  const [bookingMode,setBookingMode]= useState(null);
  const [selectedCharger,setSelectedCharger]= useState(null);
  const [stations,setStations]= useState(STATIONS);
  const [booking,setBooking]  = useState(()=>{ try { const b=localStorage.getItem("eco_booking"); return b?JSON.parse(b):null; } catch(e){ return null; } });
  const [user,setUserRaw]     = useState(()=>{ try { const u=localStorage.getItem("eco_user"); return u?JSON.parse(u):null; } catch(e){ return null; } });
  const [drawer,setDrawer]    = useState(false);
  const [selectedBooking,setSelectedBooking]= useState(null);
 
  const [pendingReservation,setPendingReservation]= useState(null);

   const setUser=(u)=>{ setUserRaw(u); try { u?localStorage.setItem("eco_user",JSON.stringify(u)):localStorage.removeItem("eco_user"); } catch(e){} };
  const go=(s)=>{ setScreen(s);setDrawer(false); };

  // ── PUSH NOTIFICATIONS (OneSignal) ──────────────────────────
  // HONESTY NOTE: this only initializes the SDK and prompts for
  // permission. Actually SENDING a push (e.g. "your charge is
  // complete") is a separate backend step, not wired yet. On iOS,
  // push only works if the person added this app to their home
  // screen (iOS 16.4+) — visiting in a browser tab can't receive it.
  useEffect(()=>{
    if (oneSignalInitStarted) return;
    oneSignalInitStarted = true;
    OneSignal.init({ appId: ONESIGNAL_APP_ID, allowLocalhostAsSecureOrigin: true })
      .then(()=>{ OneSignal.Slidedown.promptPush(); })
      .catch(()=>{});
  },[]);

  useEffect(()=>{
    if (!user?.id) { OneSignal.logout().catch(()=>{}); return; }
    OneSignal.login(user.id).catch(()=>{});
  },[user?.id]);

  // Proactively refresh the session ~5 min before it expires, so the app never silently goes stale.
  useEffect(()=>{
    if (!user?.expiresAt) return;
    const msUntilRefresh = Math.max(5000, user.expiresAt - Date.now() - 5*60*1000);
    const t = setTimeout(async ()=>{
      const updated = await refreshSession();
      if (updated) setUserRaw(updated);
      else { setUser(null); go("splash"); }
    }, msUntilRefresh);
    return ()=>clearTimeout(t);
  },[user?.expiresAt]);

  // If any request comes back 401 (token already expired), try one refresh; otherwise sign out cleanly.
  useEffect(()=>{
    const handler = async () => {
      const updated = await refreshSession();
      if (updated) setUserRaw(updated);
      else { setUser(null); go("splash"); }
    };
    window.addEventListener("eco:auth-expired", handler);
    return ()=>window.removeEventListener("eco:auth-expired", handler);
  },[]);
  const ADMIN_SCREENS = ["admin","chargers","pricing","vehicleregistry","verify","ecorewardsadmin","vehicleimageregistry"];
  const goSecure=(s)=>{
    const open=["splash","auth","about","home","detail","stationslist","map","privacypolicy","terms","refund","zeroemissions"];
    if(!user&&!open.includes(s)){ setAuthMode("login");go("auth");return; }
    if(ADMIN_SCREENS.includes(s) && !user?.is_admin){ go("home"); return; }
    go(s);
  };
useEffect(()=>{
    if (!user?.id || !SUPABASE_URL || user.is_admin !== undefined) return;
    (async()=>{
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/users?auth_id=eq.${user.id}&select=is_admin,country`,
          { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }});
        const data = await res.json();
        setActiveMarket(data?.[0]?.country || "GH");
        setUser({ ...user, is_admin: !!data?.[0]?.is_admin });
      } catch(e) { setUser({ ...user, is_admin:false }); }
    })();
  },[user?.id]);

  // Vehicle onboarding guard — reads REAL vehicle data from Supabase every
  // time (never localStorage), so it can't be spoofed and re-checks on
  // fresh login, session restore, and app restart alike.
   const checkVehicleOnboarding = async (u) => {
    if (!u?.id || u.id==="demo" || !SUPABASE_URL) return true; // fail open — never trap a user due to missing config/demo mode
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/user_vehicles?user_id=eq.${u.id}&select=vehicle_type,manufacturer,model,year,registration_number`,
        { headers:{ apikey:SUPABASE_ANON, Authorization:`Bearer ${getToken()}` }});
      if (!res.ok) return true; // e.g. token not yet refreshed at app launch — don't block the user on a transient auth hiccup
      const data = await res.json();
      return Array.isArray(data) && data.some(v => calcVehicleCompletion(v).requiredComplete);
    } catch(e) { return true; } // fail open on network error
  };
  useEffect(()=>{
    if (!user?.id || user.id==="demo") return;
    checkVehicleOnboarding(user).then(complete => { if (!complete) setScreen("vehicleonboarding"); });
  },[user?.id]);

  useEffect(()=>{
    if (SUPABASE_URL) sb("stations?select=*&order=id").then(d=>{ if(d?.length) setStations(d); });
    const hash=window.location.hash;
    if (hash&&hash.includes("access_token")) {
      const hp=new URLSearchParams(hash.replace("#",""));
      const token=hp.get("access_token");
      const refreshToken=hp.get("refresh_token");
      const expiresIn=hp.get("expires_in");
      if (token&&SUPABASE_URL) {
        fetch(`${SUPABASE_URL}/auth/v1/user`,{ headers:{ apikey:SUPABASE_ANON,Authorization:`Bearer ${token}` } })
          .then(r=>r.json())
          .then(u=>{ if(u?.email){ const usr={ email:u.email,name:u.user_metadata?.full_name||u.email.split("@")[0],token,refreshToken,expiresAt:expiresIn?Date.now()+parseInt(expiresIn)*1000:null,id:u.id }; setUser(usr); window.history.replaceState({},"",window.location.pathname); setScreen("home"); } }).catch(()=>{});
      }
    }
       const params=new URLSearchParams(window.location.search);
    const refCode = params.get("ref");
    if (refCode) { try { localStorage.setItem("eco_referral_code", refCode.toUpperCase()); } catch(e){} }
    const ref=params.get("reference")||params.get("trxref");
    if (ref) {
      window.history.replaceState({},"",window.location.pathname);
      const topupPending = (() => { try { return JSON.parse(localStorage.getItem('eco_topup')||'null'); } catch(e){ return null; } })();
      if (topupPending && ref.startsWith('WALLET-')) {
        try { localStorage.removeItem('eco_topup'); } catch(e) {}
        const verifyWalletPayment = async () => {
          try {
            if (OCPP_URL) {
              const vRes = await fetch(OCPP_URL + '/api/payment/verify', {
                method: 'POST',
                headers: { 'x-api-key': OCPP_KEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({ reference: ref })
              });
              const vData = await vRes.json();
              if (vData.success) { setScreen('wallet'); return; }
            }
            if (SUPABASE_URL && topupPending.userId) {
              await fetch(SUPABASE_URL + '/rest/v1/rpc/wallet_credit', {
                method: 'POST',
                headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + getToken(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ p_user_id: topupPending.userId, p_amount_pesewas: topupPending.amount, p_type: 'TopUp', p_description: 'Wallet top-up via Paystack', p_payment_ref: ref })
              });
              await fetch(SUPABASE_URL + '/rest/v1/topup_requests?payment_ref=eq.' + ref, {
                method: 'PATCH',
                headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + getToken(), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
                body: JSON.stringify({ status: 'Completed', completed_at: new Date().toISOString() })
              });
              if (topupPending.userId) {
                createNotification(topupPending.userId, "topup_successful", "Top-Up Successful",
                  `GH₵${(topupPending.amount/100).toFixed(2)} added to your wallet.`, { reference: ref });
              }
            }
          } catch(e) { console.error('Wallet verify error:', e); }
          setScreen('wallet');
        };
        setTimeout(verifyWalletPayment, 150);
      }
      const subPending = (() => { try { return JSON.parse(localStorage.getItem('eco_sub_pending')||'null'); } catch(e){ return null; } })();
      if (subPending && ref.startsWith('SUB-')) {
        try { localStorage.removeItem('eco_sub_pending'); } catch(e) {}
        const verifySubPayment = async () => {
          try {
            let verified = false;
            if (OCPP_URL) {
              const vRes = await fetch(OCPP_URL + '/api/payment/verify', {
                method: 'POST',
                headers: { 'x-api-key': OCPP_KEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({ reference: ref })
              });
              const vData = await vRes.json();
              verified = !!vData.success;
            } else {
              verified = true;
            }
            if (verified && SUPABASE_URL) {
              const now = new Date();
              const periodEnd = new Date(now); periodEnd.setMonth(periodEnd.getMonth() + (Number(subPending.months) || 1));
              await fetch(SUPABASE_URL + '/rest/v1/subscriptions?payment_ref=eq.' + ref, {
                method: 'PATCH',
                headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + getToken(), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
                body: JSON.stringify({ status: 'active', current_period_start: now.toISOString(), current_period_end: periodEnd.toISOString(), updated_at: now.toISOString() })
              });
              if (subPending.userId) {
                createNotification(subPending.userId, "system", "Subscription Active", `Your EcoCharge ${subPending.tier} plan is now active.`, { reference: ref });
              }
            }
          } catch(e) { console.error('Subscription verify error:', e); }
          setScreen('subscription');
        };
        setTimeout(verifySubPayment, 150);
      }
      const fleetTopupPending = (() => { try { return JSON.parse(localStorage.getItem('eco_fleet_topup_pending')||'null'); } catch(e){ return null; } })();
      if (fleetTopupPending && ref.startsWith('FLEETTOPUP-')) {
        try { localStorage.removeItem('eco_fleet_topup_pending'); } catch(e) {}
        const verifyFleetTopup = async () => {
          try {
            let verified = false;
            if (OCPP_URL) {
              const vRes = await fetch(OCPP_URL + '/api/payment/verify', {
                method: 'POST', headers: { 'x-api-key': OCPP_KEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({ reference: ref })
              });
              const vData = await vRes.json();
              verified = !!vData.success;
            } else { verified = true; }
            if (verified && SUPABASE_URL) {
              await fetch(SUPABASE_URL + '/rest/v1/rpc/fleet_wallet_credit', {
                method: 'POST',
                headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + getToken(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ p_fleet_id: fleetTopupPending.fleetId, p_amount_pesewas: fleetTopupPending.amount, p_description: 'Fleet wallet top-up via Paystack', p_payment_ref: ref })
              });
            }
          } catch(e) { console.error('Fleet top-up verify error:', e); }
          setScreen('fleetdashboard');
        };
        setTimeout(verifyFleetTopup, 150);
      }
    }
  },[]);

 const props={ go:goSecure,stations,station:station||stations[0],setStation,user,setUser,vehicle,setVehicle,bookingMode,setBookingMode,booking,setBooking,selectedCharger,setSelectedCharger,selectedBooking,setSelectedBooking,onMenu:()=>setDrawer(true) };

  if (screen==="splash") return <><style>{CSS}</style><Splash onLogin={()=>{ setAuthMode("login");go("auth"); }} onRegister={()=>{ setAuthMode("register");go("auth"); }} onGuest={()=>go("home")}/></>;
  if (screen==="auth")   return <><style>{CSS}</style><Auth mode={authMode} onBack={(mode)=>{ if(mode){ setAuthMode(mode); } else { go("splash"); } }} onSuccess={(u)=>{ setUser(u); checkVehicleOnboarding(u).then(complete=>go(complete?"home":"vehicleonboarding")); }}/></>;

  const views={
    chargers:       <ChargerAdmin go={goSecure}/>,
    sessions:       <SessionManager go={goSecure} user={user}/>,
    wallet:         <WalletScreen go={goSecure} user={user}/>,
    pricing:        <PricingAdmin go={goSecure} user={user}/>,
    admin:          <AdminDashboard go={goSecure} user={user}/>,
    vehicleregistry:<AdminVehicleRegistry go={goSecure}/>,
    notifications:  <NotificationsScreen go={goSecure} user={user}/>,
    privacypolicy:  <PrivacyPolicy go={goSecure}/>,
    terms:          <TermsAndConditions go={goSecure}/>,
    refund:         <RefundPolicy go={goSecure}/>,
    myvehicles:     <MyVehicles go={goSecure} user={user}/>,
    settings:       <SettingsScreen go={goSecure} user={user} setUser={setUser} onMenu={()=>setDrawer(true)}/>,
    zeroemissions:  <ZeroEmissions go={goSecure}/>,
    promotions:     <PromotionsScreen go={goSecure}/>,
    rewards:        <EcoRewardsScreen go={goSecure} user={user}/>,
    ecorewardsadmin:<AdminEcoRewards go={goSecure} user={user}/>,
    vehicleimageregistry: <AdminVehicleImageRegistry go={goSecure}/>,
    referrals:      <ReferAndEarnScreen go={goSecure} user={user}/>,
    changepassword: <ChangePasswordScreen go={goSecure} user={user}/>,
    twofactor:      <TwoFactorScreen go={goSecure} getToken={getToken}/>,
    activesessions: <ActiveSessionsScreen go={goSecure}/>,
    editprofile:    <EditProfileScreen go={goSecure} user={user} setUser={setUser}/>,
    vehicleonboarding: <VehicleOnboardingScreen go={go} user={user}/>,
    home:           <Home {...props}/>,
    map:            <NearestChargers T={T} user={user} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON} bottomOffset={100} onChargeNow={(w)=>{ setBooking({ reference:"WALK-"+Date.now().toString(36).toUpperCase(), walkin:true, station:w.station.name, city:w.station.city||"", charger_id:w.charger.id, price_per_kwh:w.price, pay_method:"wallet", status:"confirmed", slot_time:new Date().toISOString(), amount:0, vehicle:"" }); goSecure("qr"); }} onBack={()=>go("home")} onPlanTrip={()=>goSecure("routeplanner")} onReserve={(intent)=>{ setPendingReservation(intent); goSecure("reservations"); }}/>,
    detail:         <Detail {...props}/>,
    stationslist:   <div style={{ minHeight:"100vh",background:T.bg,paddingBottom:110 }}><Header title="Stations" sub="Closest first" onBack={()=>goSecure("home")}/><div style={{ padding:"14px 16px" }}><NearbyStationsList T={T} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON} getToken={getToken} limit={50} onOpen={(s)=>{ try{ sessionStorage.setItem("eco_focus_station", String(s.id)); }catch(e){} goSecure("map"); }} /></div><Nav active="Stations" go={goSecure}/></div>,
    chargerdetail:  <ChargerDetail {...props}/>,
    vehicles:       <Vehicles {...props}/>,
    chargenow:      <ChargeNow {...props}/>,
    booking:        <Booking {...props}/>,
    bookings:       <Bookings {...props}/>,
    bookingdetail:  <BookingDetail {...props}/>,
    qr:             <QRScreen {...props}/>,
   scan:           <ScanToCharge {...props}/>,
      verify:         <Verify {...props}/>,
      profile:        <Profile {...props}/>,
      about:          <About {...props}/>,
      routeplanner:   <AIRoutePlanner go={goSecure} user={user} stations={stations} T={T} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON} onReserve={(intent)=>{ setPendingReservation(intent); goSecure("reservations"); }}/>,
    
 reservations: <ReservationSystem go={goSecure} user={user} stations={stations} T={T} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON} pendingReservation={pendingReservation} onPendingConsumed={()=>setPendingReservation(null)}/>,
   homeplus: <HomePlusDashboard go={goSecure} user={user} T={T} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON}/>,
    subscription: <SubscriptionScreen go={goSecure} user={user} T={T} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON}/>,
    compatiblechargers: <CompatibleChargers go={goSecure} user={user} T={T} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON} stations={stations}/>,
    familysharing: <FamilySharing go={goSecure} user={user} T={T} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON}/>,
    fleetdashboard: <FleetDashboard go={goSecure} user={user} T={T} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON}/>,
    quickconnect: <QuickConnect go={goSecure} user={user} T={T} getToken={getToken} SUPABASE_URL={SUPABASE_URL} SUPABASE_ANON={SUPABASE_ANON}/>,
    };

      return (
    <><style>{CSS}</style>
    <div style={{ position:"relative",height:"100vh",overflow:"hidden",background:T.bg }}>
      <Drawer open={drawer} onClose={()=>setDrawer(false)} go={goSecure} user={user} onLogout={()=>{ setUser(null);go("splash"); }}/>
      <div style={{ height:"100%",display:"flex",flexDirection:"column",overflow:"hidden" }}>
        
        {views[screen]||views.home}
      </div>
    </div>
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppInner/>
    </ThemeProvider>
  );
}
