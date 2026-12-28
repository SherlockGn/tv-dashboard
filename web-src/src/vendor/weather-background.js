/* @cos-design/weather-background 4.3.0 (MIT) https://github.com/jiaxiantao/cos-design
 * 由 esbuild 预编译为 chrome66 单文件 bundle（电视 WebView 是 Chrome 66，不支持 ?. / ??）。
 * 不要手改；升级时重新跑 esbuild --bundle --format=esm --target=chrome66。
 */
// node_modules/@cos-design/shared/dist/index.js
var n = (e) => {
  let t = () => e(document.hidden);
  return document.addEventListener("visibilitychange", t), () => document.removeEventListener("visibilitychange", t);
};
var r = () => typeof window > "u" || typeof window.matchMedia != "function" ? false : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var i = (e) => {
  if (typeof window > "u" || typeof window.matchMedia != "function") return e(false), () => void 0;
  let t = window.matchMedia("(prefers-reduced-motion: reduce)"), n2 = () => e(t.matches);
  return n2(), typeof t.addEventListener == "function" ? (t.addEventListener("change", n2), () => t.removeEventListener("change", n2)) : (t.addListener(n2), () => t.removeListener(n2));
};
var a = (e, t, n2) => {
  let r2 = () => {
    if (e instanceof HTMLElement) {
      t({
        width: e.clientWidth,
        height: e.clientHeight
      });
      return;
    }
    let n3 = e.getBoundingClientRect();
    t({
      width: Math.round(n3.width),
      height: Math.round(n3.height)
    });
  };
  if (r2(), typeof ResizeObserver > "u") return typeof window > "u" ? () => void 0 : (window.addEventListener("resize", r2), () => window.removeEventListener("resize", r2));
  let i2 = new ResizeObserver((e2) => {
    let n3 = e2[0];
    n3 && t({
      width: Math.round(n3.contentRect.width),
      height: Math.round(n3.contentRect.height)
    });
  });
  return i2.observe(e, n2), () => i2.disconnect();
};
var l = ({ fill: e = false, width: t, height: n2, defaultWidth: r2, defaultHeight: i2, measured: a2 }) => {
  if (e) {
    let e2 = Math.max(0, a2.width), t2 = Math.max(0, a2.height);
    return e2 < 1 || t2 < 1 ? {
      width: r2,
      height: i2,
      pending: true
    } : {
      width: e2,
      height: t2,
      pending: false
    };
  }
  return {
    width: t != null ? t : r2,
    height: n2 != null ? n2 : i2,
    pending: false
  };
};
function u(e, t, n2) {
  e.style.display = "block", e.style.boxSizing = "border-box", e.style.maxWidth = "100%", n2.fill ? (e.style.width = "100%", e.style.height = "100%", e.style.marginInline = "0") : (e.style.width = `${n2.width}px`, e.style.height = `${n2.height}px`, e.style.marginInline = "auto"), t.style.width = "100%", t.style.height = "100%", t.style.boxSizing = "border-box";
}

// node_modules/@cos-design/weather-background/dist/cos-style-runtime.js
var injected = /* @__PURE__ */ new Set();
function injectCosStyle(id, css) {
  if (typeof document === "undefined" || injected.has(id)) return;
  injected.add(id);
  if (document.querySelector('style[data-cos-style="' + id + '"]')) return;
  const style = document.createElement("style");
  style.dataset.cosStyle = id;
  style.textContent = css;
  document.head.appendChild(style);
}

// node_modules/@cos-design/weather-background/dist/core/index.js
injectCosStyle("core/core.css", ".cos-weather-background{border-radius:12px;position:relative;overflow:hidden}.cos-weather-background__canvas{display:block}.cos-weather-background__loading-overlay{-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);color:#ffffffe0;pointer-events:none;background:#0c121c52;flex-direction:column;justify-content:center;align-items:center;gap:10px;font-size:13px;display:flex;position:absolute;inset:0}.cos-weather-background__loading-overlay[hidden]{display:none!important}.cos-weather-background__loading-spinner{border:3px solid #ffffff40;border-top-color:#ffffffeb;border-radius:50%;width:28px;height:28px;animation:.8s linear infinite weather-loading-spin}@keyframes weather-loading-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.cos-weather-background__loading-spinner{animation:none}}\n");
var o = (e) => Math.min(1, Math.max(0, e));
var s = (e) => {
  let t = e.replace("#", "").trim(), n2 = t.length === 3 ? t.split("").map((e2) => e2 + e2).join("") : t;
  if (n2.length !== 6) return [
    80,
    140,
    200
  ];
  let r2 = Number.parseInt(n2, 16);
  return Number.isNaN(r2) ? [
    80,
    140,
    200
  ] : [
    r2 >> 16 & 255,
    r2 >> 8 & 255,
    r2 & 255
  ];
};
var c = ([e, t, n2]) => {
  let r2 = (e2) => Math.min(255, Math.max(0, Math.round(e2))).toString(16).padStart(2, "0");
  return `#${r2(e)}${r2(t)}${r2(n2)}`;
};
var l2 = (e, t, n2) => e + (t - e) * n2;
var u2 = (e, t, n2) => [
  l2(e[0], t[0], n2),
  l2(e[1], t[1], n2),
  l2(e[2], t[2], n2)
];
var d = (e, t, n2) => c(u2(s(e), s(t), o(n2)));
var f = (e) => {
  let t = o(e);
  return t * t * (3 - 2 * t);
};
var p = (e = Date.now()) => {
  let t = new Date(e), n2 = new Date(t);
  n2.setHours(6, 0, 0, 0);
  let r2 = new Date(t);
  return r2.setHours(18, 0, 0, 0), {
    sunrise: n2.getTime(),
    sunset: r2.getTime()
  };
};
var m = (e, t = /* @__PURE__ */ new Date()) => {
  let n2 = e.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!n2) return null;
  let r2 = Number(n2[1]), i2 = Number(n2[2]);
  if (r2 < 0 || r2 > 23 || i2 < 0 || i2 > 59) return null;
  let a2 = new Date(t);
  return a2.setHours(r2, i2, 0, 0), a2.getTime();
};
var h = (e, t = /* @__PURE__ */ new Date()) => {
  var _a;
  return (_a = m(e != null ? e : "14:00", t)) != null ? _a : m("14:00", t);
};
var g = (e, t) => {
  let { sunrise: n2, sunset: r2 } = t;
  if (!(r2 > n2)) {
    let t2 = p(e);
    n2 = t2.sunrise, r2 = t2.sunset;
  }
  let i2 = Math.max(1, r2 - n2), a2 = n2 + 1440 * 60 * 1e3, s2 = r2 - 1440 * 60 * 1e3, c2 = e >= n2 && e < r2, l3;
  if (c2) l3 = o((e - n2) / i2);
  else if (e >= r2) {
    let t2 = Math.max(1, a2 - r2);
    l3 = o((e - r2) / t2);
  } else {
    let t2 = Math.max(1, n2 - s2);
    l3 = o((e - s2) / t2);
  }
  let u3 = c2 ? Math.sin(Math.PI * l3) : 0, d2 = Math.abs(e - n2), f2 = Math.abs(e - r2), m2 = o(1 - Math.min(d2, f2) / 45e5);
  return {
    isDay: c2,
    arcProgress: l3,
    elevation: u3,
    twilight: m2
  };
};
var _ = (e, t, n2) => {
  let r2 = o(n2), i2 = Math.sin(Math.PI * r2);
  return {
    x: e * (0.1 + 0.8 * r2),
    y: t * (0.58 - 0.4 * i2)
  };
};
var v = "#e8895c";
var y = "#f3c98a";
var b = "#2a1f4a";
var x = "#c4784a";
var S = (e, t, n2) => {
  if (n2.isDay) {
    let t2 = f(n2.elevation), r3 = (1 - t2) * 0.72;
    return [d(d(e[0], v, r3), "#1a2438", (1 - t2) * 0.12), d(d(e[1], y, r3 * 0.85), "#3a4558", (1 - t2) * 0.08)];
  }
  let r2 = n2.twilight;
  return [d(t[0], d(b, v, 0.35), r2 * 0.55), d(t[1], d(x, y, 0.4), r2 * 0.7)];
};
var C = (e, t, n2) => {
  let r2 = e.createLinearGradient(0, 0, 0, t);
  return r2.addColorStop(0, n2[0]), r2.addColorStop(1, n2[1]), r2;
};
var w = (e) => {
  if (!e.isDay) return {
    scale: 0.92 + e.twilight * 0.06,
    alpha: 0.75 + e.twilight * 0.2
  };
  let t = e.elevation;
  return {
    scale: 0.82 + t * 0.22,
    alpha: 0.65 + t * 0.35
  };
};
var T = 2;
var E = [
  "",
  "\u8584\u96FE",
  "\u4E2D\u96FE",
  "\u6D53\u96FE"
];
var D = (e) => Math.min(3, Math.max(1, Math.round(e)));
var O = (e) => {
  let t = D(e);
  return `${t} \xB7 ${E[t]}`;
};
var ee = (e) => e === "fog";
var te = (e, t) => {
  let n2 = D(t);
  return n2 === 1 ? {
    ...e,
    fogBanks: 3,
    haze: 0.06,
    cloudAlpha: Math.min(e.cloudAlpha, 0.28),
    sun: "soft"
  } : n2 === 3 ? {
    ...e,
    fogBanks: 12,
    haze: 0.3,
    cloudAlpha: 0.42,
    sun: "dim"
  } : {
    ...e,
    fogBanks: 5,
    haze: 0.11,
    cloudAlpha: 0.32,
    sun: "dim"
  };
};
var ne = (e) => {
  let t = D(e);
  return t === 1 ? 0.45 : t === 3 ? 0.95 : 0.65;
};
var k = (e) => e === 45 ? 2 : e === 48 ? 3 : null;
var A = (e) => e == null || !Number.isFinite(e) ? null : e >= 5e3 ? 1 : e >= 1e3 ? 2 : 3;
var j = 2;
var M = [
  "",
  "\u7EC6\u96F9",
  "\u5BC6\u96F9",
  "\u5DE8\u96F9"
];
var N = (e) => Math.min(3, Math.max(1, Math.round(e)));
var re = (e) => {
  let t = N(e);
  return `${t} \xB7 ${M[t]}`;
};
var ie = (e) => e === "hail";
var ae = (e) => {
  let t = N(e);
  return t === 1 ? {
    count: 75,
    sizeMin: 0.85,
    sizeMax: 2.1,
    speedMul: 0.88
  } : t === 3 ? {
    count: 210,
    sizeMin: 2.4,
    sizeMax: 5.6,
    speedMul: 1.22
  } : {
    count: 145,
    sizeMin: 1.4,
    sizeMax: 3.8,
    speedMul: 1
  };
};
var P = (e) => e === 96 ? 2 : e === 99 ? 3 : null;
var oe = 1;
var se = 10;
var ce = 5;
var le = 5;
var F = (e) => Math.min(10, Math.max(1, Math.round(e)));
var I = (e, t, n2) => e + (t - e) * n2;
var L = (e) => {
  let t = F(e);
  return t <= 2 ? 1 : t <= 4 ? 2 : t <= 6 ? 3 : t <= 8 ? 4 : 5;
};
var R = [
  "\u6BDB\u6BDB\u96E8",
  "\u5C0F\u96E8",
  "\u4E2D\u96E8",
  "\u66B4\u96E8",
  "\u7279\u5927\u66B4\u96E8"
];
var z = [
  "\u6BDB\u6BDB\u96EA",
  "\u5C0F\u96EA",
  "\u4E2D\u96EA",
  "\u66B4\u96EA",
  "\u7279\u5927\u66B4\u96EA"
];
var B = (e, t) => {
  let n2 = L(e);
  return (t === "rain" ? R : z)[n2 - 1];
};
var ue = (e, t) => `${F(e)} \xB7 ${B(e, t)}`;
var de = ["", ...R];
var fe = ["", ...z];
var V = (e) => e === "lightRain" || e === "moderateRain" || e === "heavyRain" ? "rain" : e === "lightSnow" || e === "moderateSnow" || e === "heavySnow" ? "snow" : e;
var pe = (e) => e === "rain" || e === "lightRain" || e === "moderateRain" || e === "heavyRain";
var me = (e) => e === "snow" || e === "lightSnow" || e === "moderateSnow" || e === "heavySnow";
var he = (e) => pe(e) || e === "thunderstorm" || e === "sleet";
var ge = (e) => me(e) || e === "sleet";
var _e = (e, t = 5) => e === "lightRain" ? 3 : e === "moderateRain" ? 5 : e === "heavyRain" ? 8 : F(t);
var ve = (e, t = 5) => e === "lightSnow" ? 3 : e === "moderateSnow" ? 5 : e === "heavySnow" ? 8 : F(t);
var H = (e, t) => t === "rain" ? e <= 2 ? "lightRain" : e === 3 ? "moderateRain" : "heavyRain" : e <= 2 ? "lightSnow" : e === 3 ? "moderateSnow" : "heavySnow";
var ye = (e, t = 5, n2 = 5) => e === "rain" ? H(L(t), "rain") : e === "lightRain" || e === "moderateRain" || e === "heavyRain" ? H(L(_e(e)), "rain") : e === "snow" ? H(L(n2), "snow") : e === "lightSnow" || e === "moderateSnow" || e === "heavySnow" ? H(L(ve(e)), "snow") : e;
var be = (e, t) => {
  let n2 = (F(t) - 1) / 9;
  return {
    count: Math.round(I(35, 340, n2)),
    speed: I(5.5, 16, n2),
    wind: I(-0.4, -3.2, n2),
    alpha: I(0.28, 0.62, n2),
    splash: F(t) >= 5
  };
};
var xe = (e) => {
  let t = (F(e) - 1) / 9;
  return Math.round(I(30, 360, t));
};
var Se = (e) => [51, 56].includes(e) ? 2 : [
  61,
  66,
  80
].includes(e) ? 3 : [
  53,
  55,
  57,
  63,
  81
].includes(e) ? 5 : [65, 67].includes(e) ? 8 : [82].includes(e) ? 10 : [95].includes(e) ? 7 : null;
var Ce = (e) => [77].includes(e) ? 2 : [71, 85].includes(e) ? 3 : [73].includes(e) ? 5 : [75].includes(e) ? 8 : [86].includes(e) ? 10 : null;
var we = 2;
var Te = [
  "",
  "\u8F7B\u973E",
  "\u4E2D\u973E",
  "\u91CD\u973E"
];
var U = (e) => Math.min(3, Math.max(1, Math.round(e)));
var Ee = (e) => {
  let t = U(e);
  return `${t} \xB7 ${Te[t]}`;
};
var W = (e) => e === "smog";
var De = (e, t) => {
  let n2 = U(t);
  return n2 === 1 ? {
    ...e,
    fogBanks: 5,
    haze: 0.16,
    cloudAlpha: Math.min(e.cloudAlpha, 0.28),
    sun: "soft"
  } : n2 === 3 ? {
    ...e,
    fogBanks: 16,
    haze: 0.48,
    cloudAlpha: 0.42,
    sun: "dim"
  } : {
    ...e,
    fogBanks: 12,
    haze: 0.34,
    cloudAlpha: 0.35,
    sun: "dim"
  };
};
var Oe = (e) => {
  let t = U(e);
  return t === 1 ? 0.55 : t === 3 ? 1.05 : 0.85;
};
var ke = (e) => e == null || !Number.isFinite(e) ? null : e >= 5e3 ? 1 : e >= 1e3 ? 2 : 3;
var Ae = {
  0: "sunny",
  1: "sunny",
  2: "partlyCloudy",
  3: "overcast",
  45: "fog",
  48: "fog",
  51: "rain",
  53: "rain",
  55: "rain",
  56: "rain",
  57: "rain",
  61: "rain",
  63: "rain",
  65: "rain",
  66: "rain",
  67: "rain",
  80: "rain",
  81: "rain",
  82: "rain",
  71: "snow",
  73: "snow",
  75: "snow",
  77: "snow",
  85: "snow",
  86: "snow",
  95: "thunderstorm",
  96: "hail",
  99: "hail"
};
var je = (e) => {
  var _a;
  return V((_a = Ae[e]) != null ? _a : "overcast");
};
var G = {
  weather: null,
  rainLevel: null,
  snowLevel: null,
  fogLevel: null,
  hailLevel: null,
  smogLevel: null,
  status: "idle",
  error: null,
  current: null
};
var Me = {
  ...G,
  status: "locating"
};
var Ne = {
  ...G,
  status: "fetching"
};
var K = (e) => e != null && Number.isFinite(e.latitude) && Number.isFinite(e.longitude);
var q = (e) => {
  if (typeof e != "string" || !e) return null;
  let t = Date.parse(e);
  return Number.isFinite(t) ? t : null;
};
var Pe = (e) => {
  if (typeof e != "string" || !e) return null;
  let t = e.match(/T(\d{2}):(\d{2})/);
  return t ? `${t[1]}:${t[2]}` : null;
};
var Fe = (e, t) => {
  var _a, _b;
  if (e) try {
    let t2 = new Intl.DateTimeFormat("en-GB", {
      timeZone: e,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(/* @__PURE__ */ new Date()), n2 = (_a = t2.find((e2) => e2.type === "hour")) == null ? void 0 : _a.value, r2 = (_b = t2.find((e2) => e2.type === "minute")) == null ? void 0 : _b.value;
    if (n2 != null && r2 != null) return `${n2.padStart(2, "0")}:${r2.padStart(2, "0")}`;
  } catch {
  }
  return t != null ? t : null;
};
var Ie = (e) => !(e == null ? void 0 : e.sunrise) || !(e == null ? void 0 : e.sunset) ? null : {
  sunrise: e.sunrise,
  sunset: e.sunset
};
var J = (e) => ({
  ...G,
  status: "error",
  error: e
});
var Le = async (e, t, n2) => {
  var _a, _b, _c, _d, _e2, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o;
  let r2 = new URLSearchParams({
    latitude: String(e),
    longitude: String(t),
    current: "weather_code,wind_speed_10m,is_day,visibility",
    daily: "sunrise,sunset",
    timezone: "auto",
    forecast_days: "1"
  }), i2 = await fetch(`https://api.open-meteo.com/v1/forecast?${r2}`, { signal: n2 });
  if (!i2.ok) throw Error(`Open-Meteo \u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${i2.status}\uFF09`);
  let a2 = await i2.json(), o2 = Number((_a = a2 == null ? void 0 : a2.current) == null ? void 0 : _a.weather_code);
  if (Number.isNaN(o2)) throw Error("Open-Meteo \u8FD4\u56DE\u6570\u636E\u7F3A\u5C11 weather_code");
  let s2 = Number((_c = (_b = a2 == null ? void 0 : a2.current) == null ? void 0 : _b.wind_speed_10m) != null ? _c : 0), c2 = q((_e2 = (_d = a2 == null ? void 0 : a2.daily) == null ? void 0 : _d.sunrise) == null ? void 0 : _e2[0]), l3 = q((_g = (_f = a2 == null ? void 0 : a2.daily) == null ? void 0 : _f.sunset) == null ? void 0 : _g[0]), u3 = typeof (a2 == null ? void 0 : a2.timezone) == "string" ? a2.timezone : null, d2 = (_i = Pe((_h = a2 == null ? void 0 : a2.current) == null ? void 0 : _h.time)) != null ? _i : Fe(u3), f2 = je(o2), p2 = Se(o2), m2 = Ce(o2), h2 = (_j = a2 == null ? void 0 : a2.current) == null ? void 0 : _j.visibility, g2 = h2 != null && Number.isFinite(Number(h2)) ? Number(h2) : null, _2 = f2 === "fog" ? (_l = (_k = A(g2)) != null ? _k : k(o2)) != null ? _l : 2 : null, v2 = f2 === "hail" ? (_m = P(o2)) != null ? _m : 2 : null, y2 = f2 === "smog" ? (_n = ke(g2)) != null ? _n : 2 : null;
  return {
    weather: f2,
    rainLevel: p2,
    snowLevel: m2,
    fogLevel: _2,
    hailLevel: v2,
    smogLevel: y2,
    status: "success",
    error: null,
    current: {
      weatherCode: o2,
      windSpeed: s2,
      isDay: ((_o = a2 == null ? void 0 : a2.current) == null ? void 0 : _o.is_day) === 1,
      latitude: e,
      longitude: t,
      timezone: u3,
      localTime: d2,
      visibility: g2,
      rainLevel: p2,
      snowLevel: m2,
      fogLevel: _2,
      hailLevel: v2,
      smogLevel: y2,
      sunrise: c2,
      sunset: l3
    }
  };
};
var Re = (e, t, n2) => {
  if (!e) return n2(G), () => {
  };
  let r2 = false, i2 = new AbortController(), a2 = K(t);
  n2(a2 ? Ne : Me);
  let o2 = async (e2, t2) => {
    try {
      let a3 = await Le(e2, t2, i2.signal);
      r2 || n2(a3);
    } catch (e3) {
      if (r2 || e3 instanceof DOMException && e3.name === "AbortError") return;
      n2(J(e3 instanceof Error ? e3.message : "\u5929\u6C14\u83B7\u53D6\u5931\u8D25"));
    }
  };
  return a2 ? (o2(t.latitude, t.longitude), () => {
    r2 = true, i2.abort();
  }) : typeof navigator > "u" || !navigator.geolocation ? (Promise.resolve().then(() => {
    r2 || n2(J("\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u5B9A\u4F4D"));
  }), () => {
    r2 = true;
  }) : (navigator.geolocation.getCurrentPosition(({ coords: e2 }) => {
    r2 || (n2(Ne), o2(e2.latitude, e2.longitude));
  }, (e2) => {
    r2 || n2(J(e2.message || "\u5B9A\u4F4D\u5931\u8D25"));
  }, {
    timeout: 1e4,
    maximumAge: 600 * 1e3
  }), () => {
    r2 = true, i2.abort();
  });
};
var ze = async (e, t, n2) => {
  var _a, _b, _c, _d;
  let r2 = new URLSearchParams({
    latitude: String(e),
    longitude: String(t),
    daily: "sunrise,sunset",
    timezone: "auto",
    forecast_days: "1"
  }), i2 = await fetch(`https://api.open-meteo.com/v1/forecast?${r2}`, { signal: n2 });
  if (!i2.ok) return null;
  let a2 = await i2.json(), o2 = q((_b = (_a = a2 == null ? void 0 : a2.daily) == null ? void 0 : _a.sunrise) == null ? void 0 : _b[0]), s2 = q((_d = (_c = a2 == null ? void 0 : a2.daily) == null ? void 0 : _c.sunset) == null ? void 0 : _d[0]);
  return o2 == null || s2 == null ? null : {
    sunrise: o2,
    sunset: s2
  };
};
var Be = (e, t) => {
  if (!K(e)) return t(null), () => {
  };
  let n2 = false, r2 = new AbortController();
  return ze(e.latitude, e.longitude, r2.signal).then((e2) => {
    n2 || t(e2);
  }).catch(() => {
    n2 || t(null);
  }), () => {
    n2 = true, r2.abort();
  };
};
var Ve = 3;
var Y = (e) => Math.min(12, Math.max(0, Math.round(e)));
var He = (e) => Math.max(0, Y(e) - 2);
var Ue = 0.55;
var We = [
  0,
  3,
  8,
  16,
  24,
  33,
  44,
  55,
  68,
  81,
  95,
  110,
  125
];
var Ge = [
  1,
  5,
  11,
  19,
  28,
  38,
  49,
  61,
  74,
  88,
  102,
  117,
  Infinity
];
var X = (e, t, n2 = 0, r2 = 0) => {
  let i2 = t.gustiness, a2 = t.wander, o2 = n2 * 17e-4 + r2 * 24e-4, s2 = e * Ue, c2 = Math.sin(s2 * 7e-3 + o2), l3 = Math.sin(s2 * 0.021 + 1.37 + o2 * 1.4), u3 = Math.sin(s2 * 0.055 + 2.8 + o2 * 0.6), d2 = 1 + (0.5 * c2 + 0.35 * l3 + 0.15 * u3) * (0.25 + i2 * 0.75), f2 = Math.sin(s2 * 0.012 + o2 * 0.8);
  f2 > 0.72 && (d2 += (f2 - 0.72) * (0.8 + i2 * 2.4)), Math.sin(s2 * 95e-4 + 0.6 + o2) < -0.55 && (d2 *= 0.45 + i2 * 0.2), d2 = Math.max(0.12, Math.min(2.25, d2));
  let p2 = a2 * (0.55 * Math.sin(s2 * 88e-4 + o2) + 0.3 * Math.sin(s2 * 0.026 + 1.9 + o2 * 1.1) + 0.15 * Math.sin(s2 * 0.063 + 0.4));
  return {
    intensity: d2,
    angle: p2,
    ux: Math.cos(p2),
    uy: Math.sin(p2)
  };
};
var Z = (e) => {
  let t = Y(e);
  if (t <= 0) return {
    count: 0,
    alphaMul: 0
  };
  let n2 = Math.min(1, (t / 9) ** 1.15);
  return {
    count: Math.floor(3 + n2 * n2 * 50),
    alphaMul: 0.1 + n2 * 0.9
  };
};
var Q = (e) => {
  var _a;
  return (_a = We[Y(e)]) != null ? _a : 16;
};
var Ke = (e) => {
  let t = Math.max(0, e);
  for (let e2 = 0; e2 < Ge.length; e2++) if (t <= Ge[e2]) return e2;
  return 12;
};
var qe = (e) => {
  let t = Ke(e), n2 = He(t), r2 = Q(n2), i2 = Math.max(0.04, Math.min(r2 / 16, 4.2)), { alphaMul: a2 } = Z(n2), o2 = i2 ** 0.82, s2 = Math.min(1, (n2 / 8) ** 1.1), c2 = (0.04 + s2 * 0.32) * Math.PI;
  return {
    speedKmh: e,
    level: t,
    visualLevel: n2,
    scale: i2,
    cloud: 0.28 + i2 * 0.72,
    rain: o2,
    snowDrift: -(0.04 + o2 * 0.28),
    hail: 0.4 + o2 * 0.85,
    fog: 0.32 + o2 * 0.58,
    streak: 0.55 + o2 * 0.95,
    streakVisibility: a2,
    gustiness: s2,
    wander: c2
  };
};
var Je = (e) => e.live && e.liveWindKmh != null && Number.isFinite(e.liveWindKmh) ? Math.max(0, e.liveWindKmh) : Q(e.windLevel);
function Ye(e) {
  let t = e.windMotion.cloud, { intensity: n2, angle: r2, uy: i2 } = e.windField, a2 = -Math.cos(r2);
  for (let r3 of e.state.clouds) {
    let o2 = Math.abs(r3.speed) * t * n2;
    r3.x += o2 * a2, r3.y += o2 * i2 * 0.12, r3.y < -80 && (r3.y = -80), r3.y > e.height * 0.55 && (r3.y = e.height * 0.55), r3.x - 140 * r3.scale > e.width && (r3.x = -160 * r3.scale), r3.x + 180 * r3.scale < 0 && (r3.x = e.width + 40 * r3.scale), e.ctx.drawImage(r3.sprite, r3.x + r3.ox, r3.y + r3.oy);
  }
}
function Xe(e) {
  let t = e.fogSprite;
  if (!t || e.state.fogBanks.length === 0) return;
  let { canvas: n2, baseR: r2 } = t, i2 = e.windMotion.fog, { intensity: a2, angle: o2, uy: s2 } = e.windField, c2 = -Math.cos(o2);
  for (let t2 of e.state.fogBanks) {
    let o3 = Math.abs(t2.speed) * i2 * a2;
    t2.x += o3 * c2, t2.y += o3 * s2 * 0.1, t2.y < e.height * 0.02 && (t2.y = e.height * 0.02), t2.y > e.height * 0.95 && (t2.y = e.height * 0.95), c2 < 0 && t2.x + t2.rw < 0 && (t2.x = e.width + t2.rw), c2 > 0 && t2.x - t2.rw > e.width && (t2.x = -t2.rw), e.ctx.save(), e.ctx.translate(t2.x, t2.y), e.ctx.scale(t2.rw / r2, t2.rh / r2), e.ctx.globalAlpha = t2.alpha, e.ctx.drawImage(n2, -r2, -r2), e.ctx.restore();
  }
}
function Ze(e) {
  if (e.cfg.haze <= 0) return;
  let t = e.activeWeather === "smog" ? "177, 164, 135" : "220, 226, 232";
  e.activeNight && (t = e.activeWeather === "smog" ? "82, 74, 54" : "116, 128, 145"), e.ctx.fillStyle = `rgba(${t}, ${e.cfg.haze})`, e.ctx.fillRect(0, 0, e.width, e.height);
}
function Qe(e, t, n2, r2, i2, a2) {
  if (a2 <= 0) return [[e, t], [n2, r2]];
  let o2 = (e + n2) / 2 + (Math.random() - 0.5) * i2, s2 = (t + r2) / 2, c2 = Qe(e, t, o2, s2, i2 * 0.55, a2 - 1), l3 = Qe(o2, s2, n2, r2, i2 * 0.55, a2 - 1);
  return [...c2.slice(0, -1), ...l3];
}
function $e(e) {
  if (e.state.windStreaks.length === 0) return;
  let t = e.windMotion.streak, n2 = e.windMotion.streakVisibility;
  if (n2 <= 0.02) return;
  let r2 = e.state.t;
  for (let i2 of e.state.windStreaks) {
    let a2 = X(r2 + i2.phase * 18, e.windMotion, i2.x, i2.y), o2 = a2.intensity * (0.55 + 0.45 * e.windField.intensity), s2 = a2.angle * 0.65 + e.windField.angle * 0.35, c2 = -1 * Math.cos(s2), l3 = Math.sin(s2), u3 = i2.speed * t * o2;
    i2.x += u3 * c2, i2.y += u3 * l3 * 0.45, i2.wave += 0.03 + o2 * 0.025, (i2.x < -i2.length - 40 || i2.x > e.width + i2.length + 40) && (i2.x = c2 < 0 ? e.width + i2.length + Math.random() * e.width * 0.25 : -i2.length - Math.random() * e.width * 0.25, i2.y = Math.random() * e.height), i2.y < -20 && (i2.y = e.height + 10), i2.y > e.height + 20 && (i2.y = -10);
    let d2 = 5 + o2 * 5, f2 = Math.sin(i2.wave) * d2, p2 = i2.length * (0.85 + o2 * 0.2), m2 = i2.x + c2 * p2, h2 = i2.y + l3 * p2 * 0.45, g2 = i2.alpha * n2 * Math.min(1.35, 0.55 + o2 * 0.55);
    if (e.ctx.beginPath(), e.ctx.moveTo(i2.x, i2.y), e.ctx.bezierCurveTo(i2.x + c2 * p2 * 0.3, i2.y + l3 * p2 * 0.3 * 0.45 + f2, i2.x + c2 * p2 * 0.7, i2.y + l3 * p2 * 0.7 * 0.45 - f2, m2, h2), e.ctx.strokeStyle = `rgba(235, 244, 250, ${g2})`, e.ctx.lineWidth = i2.width * (0.85 + o2 * 0.2), e.ctx.lineCap = "round", e.ctx.stroke(), i2.length > 70 && n2 > 0.45 && o2 > 0.7) {
      let t2 = i2.x + c2 * p2 * 0.58, n3 = i2.y + l3 * p2 * 0.58 * 0.45 - f2 * 0.4;
      e.ctx.save(), e.ctx.translate(t2, n3), e.ctx.rotate(s2 + i2.wave * 2), e.ctx.beginPath(), e.ctx.ellipse(0, 0, 4, 1.6, 0, 0, Math.PI * 2), e.ctx.fillStyle = `rgba(91, 76, 52, ${g2 * 1.4})`, e.ctx.fill(), e.ctx.restore();
    }
  }
}
function et(e) {
  if (e.cfg.lightning) {
    if (e.state.t >= e.state.nextStrike) {
      e.state.nextStrike = e.state.t + 150 + Math.random() * 300, e.state.flashAlpha = 0.5, e.state.boltLife = 9;
      let t = e.width * (0.15 + Math.random() * 0.7);
      e.state.boltPoints = Qe(t, e.height * 0.12, t + (Math.random() - 0.5) * e.width * 0.2, e.height * 0.92, 60, 6);
    }
    if (e.state.boltLife > 0) {
      --e.state.boltLife;
      let t = e.state.boltLife / 9;
      e.ctx.beginPath(), e.state.boltPoints.forEach(([t2, n2], r2) => r2 === 0 ? e.ctx.moveTo(t2, n2) : e.ctx.lineTo(t2, n2)), e.ctx.strokeStyle = `rgba(240, 246, 255, ${t})`, e.ctx.lineWidth = 2.4, e.ctx.shadowColor = "#bcd7ff", e.ctx.shadowBlur = 16, e.ctx.stroke(), e.ctx.shadowBlur = 0;
    }
    e.state.flashAlpha > 0.01 && (e.ctx.fillStyle = `rgba(226, 236, 255, ${e.state.flashAlpha})`, e.ctx.fillRect(0, 0, e.width, e.height), e.state.flashAlpha *= 0.82);
  }
}
var tt = 3.2;
var nt = (e) => {
  let t = Math.ceil(e * 2.8 + 4), n2 = document.createElement("canvas");
  n2.width = t, n2.height = t;
  let r2 = n2.getContext("2d"), i2 = t / 2, a2 = t / 2, o2 = 9 + Math.floor(Math.random() * 5), s2 = Array.from({ length: o2 }, (t2, n3) => {
    let r3 = n3 / o2 * Math.PI * 2 + (Math.random() - 0.5) * 0.22, s3 = e * (0.72 + Math.random() * 0.44);
    return {
      x: i2 + Math.cos(r3) * s3,
      y: a2 + Math.sin(r3) * s3
    };
  }), c2 = (e2, t2) => ({
    x: (e2.x + t2.x) / 2,
    y: (e2.y + t2.y) / 2
  });
  r2.beginPath();
  let l3 = c2(s2[s2.length - 1], s2[0]);
  r2.moveTo(l3.x, l3.y);
  for (let e2 = 0; e2 < s2.length; e2++) {
    let t2 = c2(s2[e2], s2[(e2 + 1) % s2.length]);
    r2.quadraticCurveTo(s2[e2].x, s2[e2].y, t2.x, t2.y);
  }
  r2.closePath();
  let u3 = i2 - e * 0.3, d2 = a2 - e * 0.34, f2 = r2.createRadialGradient(u3, d2, e * 0.06, i2, a2, e * 1.2);
  f2.addColorStop(0, "rgba(255, 255, 255, 0.98)"), f2.addColorStop(0.42, "rgba(228, 241, 252, 0.96)"), f2.addColorStop(0.82, "rgba(176, 203, 224, 0.93)"), f2.addColorStop(1, "rgba(130, 162, 188, 0.9)"), r2.fillStyle = f2, r2.fill(), r2.strokeStyle = "rgba(155, 190, 215, 0.62)", r2.lineWidth = Math.max(0.45, e * 0.11), r2.stroke();
  let p2 = 1 + Math.floor(Math.random() * 2);
  for (let t2 = 0; t2 < p2; t2++) {
    let t3 = Math.random() * Math.PI * 2, n3 = i2 + Math.cos(t3) * e * (0.28 + Math.random() * 0.35), o3 = a2 + Math.sin(t3) * e * (0.28 + Math.random() * 0.35);
    r2.beginPath(), r2.ellipse(n3, o3, e * (0.14 + Math.random() * 0.1), e * (0.1 + Math.random() * 0.08), t3, 0, Math.PI * 2), r2.fillStyle = "rgba(105, 135, 165, 0.28)", r2.fill();
  }
  if (Math.random() < 0.75) {
    let t2 = Math.random() * Math.PI * 2, n3 = i2 + Math.cos(t2) * e * (0.38 + Math.random() * 0.28), o3 = a2 + Math.sin(t2) * e * (0.38 + Math.random() * 0.28);
    r2.beginPath(), r2.arc(n3, o3, e * (0.1 + Math.random() * 0.08), 0, Math.PI * 2), r2.fillStyle = "rgba(255, 255, 255, 0.55)", r2.fill();
  }
  return r2.beginPath(), r2.ellipse(i2 - e * 0.34, a2 - e * 0.36, e * 0.24, e * 0.17, -0.35, 0, Math.PI * 2), r2.fillStyle = "rgba(255, 255, 255, 0.78)", r2.fill(), n2;
};
var rt = (e = 16) => Array.from({ length: e }, () => nt(tt));
var it = (e) => e[Math.floor(Math.random() * e.length)];
var at = (e, t, n2, r2, i2 = true, a2, o2 = 1) => {
  var _a, _b;
  let s2 = (_a = a2 == null ? void 0 : a2.min) != null ? _a : 1.4, c2 = (_b = a2 == null ? void 0 : a2.max) != null ? _b : 4.8;
  e.r = s2 + Math.random() ** 1.35 * (c2 - s2), e.x = Math.random() * (t + 260) - 130 + (Math.random() - 0.5) * 40, e.y = i2 ? -e.r - Math.random() * n2 * 0.55 : Math.random() * n2, e.vx = (-1.2 - Math.random() * 4.8 + (Math.random() - 0.5) * 1.2) * o2, e.vy = (5.5 + Math.random() * 11) * o2, e.bounces = 0, e.opacity = 0.45 + Math.random() * 0.55, e.delay = Math.floor(Math.random() * (i2 ? 110 : 45)), e.gravity = (0.11 + Math.random() * 0.14) * (0.9 + o2 * 0.1), e.phase = Math.random() * Math.PI * 2, e.gust = (Math.random() - 0.5) * 1.4, e.maxBounces = +(Math.random() < 0.62), e.sprite = it(r2), e.drawSize = e.r * 2.8 + 4, e.rotation = Math.random() * Math.PI * 2, e.rotationSpeed = (Math.random() - 0.5) * 0.06;
};
var ot = (e, t, n2, r2, i2 = 1) => {
  let a2 = {
    x: 0,
    y: 0,
    r: 2,
    vx: 0,
    vy: 0,
    bounces: 0,
    opacity: 1,
    delay: 0,
    gravity: 0.16,
    phase: 0,
    gust: 0,
    maxBounces: 1,
    sprite: n2[0],
    drawSize: 9.6,
    rotation: 0,
    rotationSpeed: 0
  };
  return at(a2, e, t, n2, Math.random() < 0.72, r2, i2), a2;
};
function st(e) {
  if (!e.cfg.rain) return;
  let { alpha: t, splash: n2 } = e.cfg.rain, r2 = e.cfg.rain.wind * e.windMotion.rain, { intensity: i2, angle: a2, uy: o2 } = e.windField, s2 = r2 * i2 * Math.cos(a2), c2 = Math.abs(r2) * i2 * o2 * 0.35;
  e.ctx.strokeStyle = `rgba(214, 228, 240, ${t})`, e.ctx.lineWidth = 1.2, e.ctx.beginPath();
  for (let t2 of e.state.drops) {
    let r3 = t2.speed + c2, i3 = Math.hypot(s2, r3) || 1, a3 = s2 / i3, o3 = r3 / i3;
    e.ctx.moveTo(t2.x, t2.y), e.ctx.lineTo(t2.x + a3 * t2.len, t2.y + o3 * t2.len), t2.x += s2, t2.y += r3, t2.y > e.height && (n2 && Math.random() < 0.3 && e.state.splashes.length < 60 && e.state.splashes.push({
      x: t2.x,
      r: 1,
      alpha: 0.5
    }), t2.y = -t2.len, t2.x = Math.random() * (e.width + 160) - 80);
  }
  e.ctx.stroke();
  for (let t2 = e.state.splashes.length - 1; t2 >= 0; t2--) {
    let n3 = e.state.splashes[t2];
    if (n3.r += 0.8, n3.alpha -= 0.035, n3.alpha <= 0) {
      e.state.splashes.splice(t2, 1);
      continue;
    }
    e.ctx.beginPath(), e.ctx.ellipse(n3.x, e.height - 3, n3.r, n3.r * 0.35, 0, Math.PI, Math.PI * 2), e.ctx.strokeStyle = `rgba(214, 228, 240, ${n3.alpha})`, e.ctx.lineWidth = 1, e.ctx.stroke();
  }
}
function ct(e) {
  let t = e.windMotion.snowDrift, { intensity: n2, angle: r2, uy: i2 } = e.windField, a2 = t * n2 * Math.cos(r2), o2 = Math.abs(t) * n2 * i2 * 0.4;
  for (let t2 of e.state.flakes) {
    t2.y += t2.speed + o2, t2.x += Math.sin(e.state.t * 0.02 + t2.phase) * (0.3 + t2.size * 0.08) + t2.drift + a2, t2.rotation += t2.rotationSpeed, t2.y - t2.drawSize > e.height && (t2.y = -t2.drawSize, t2.x = Math.random() * e.width, t2.phase = Math.random() * Math.PI * 2, t2.drift = (Math.random() - 0.5) * 0.4, t2.opacity = 0.55 + Math.random() * 0.45), t2.x > e.width + 20 && (t2.x = -20), t2.x < -20 && (t2.x = e.width + 20);
    let n3 = t2.drawSize / 2;
    e.ctx.save(), e.ctx.globalAlpha = t2.opacity, e.ctx.translate(t2.x, t2.y), e.ctx.rotate(t2.rotation), e.ctx.drawImage(t2.sprite, -n3, -n3, t2.drawSize, t2.drawSize), e.ctx.restore();
  }
}
function lt(e) {
  var _a, _b;
  if (e.state.hailstones.length === 0) return;
  let t = e.state.hailPool, n2 = e.windMotion.hail, r2 = e.state.t, i2 = e.windField;
  for (let a2 of e.state.hailstones) {
    if (a2.delay > 0) {
      --a2.delay;
      continue;
    }
    let o2 = X(r2 + a2.phase * 12, e.windMotion, a2.x, a2.y), s2 = o2.intensity * (0.4 + 0.6 * i2.intensity), c2 = o2.angle * 0.5 + i2.angle * 0.5, l3 = e.windMotion.snowDrift * 0.45 * s2 * Math.cos(c2), u3 = Math.abs(e.windMotion.snowDrift) * s2 * Math.sin(c2) * 0.2, d2 = a2.x, f2 = a2.y;
    if (a2.vy += a2.gravity + u3 * 0.02, a2.vx += a2.gust * 4e-3 * n2 * s2 + l3 + (Math.random() - 0.5) * 0.08 * n2 * s2, a2.x += a2.vx + Math.sin(r2 * 0.028 + a2.phase) * 0.35, a2.y += a2.vy, e.ctx.beginPath(), e.ctx.moveTo(d2, f2), e.ctx.lineTo(a2.x, a2.y), e.ctx.strokeStyle = `rgba(225, 239, 250, ${a2.opacity * 0.18})`, e.ctx.lineWidth = a2.r * 0.35, e.ctx.stroke(), a2.y + a2.r >= e.height) if (a2.bounces < a2.maxBounces) a2.y = e.height - a2.r, a2.vy *= -(0.22 + Math.random() * 0.28), a2.vx = a2.vx * (0.55 + Math.random() * 0.25) + (Math.random() - 0.5) * 1.6, a2.bounces += 1;
    else {
      at(a2, e.width, e.height, t, true, e.hailSpec ? {
        min: e.hailSpec.sizeMin,
        max: e.hailSpec.sizeMax
      } : void 0, (_b = (_a = e.hailSpec) == null ? void 0 : _a.speedMul) != null ? _b : 1);
      continue;
    }
    let p2 = a2.drawSize / 2;
    a2.rotation += a2.rotationSpeed, e.ctx.save(), e.ctx.globalAlpha = a2.opacity, e.ctx.translate(a2.x, a2.y), e.ctx.rotate(a2.rotation), e.ctx.drawImage(a2.sprite, -p2, -p2, a2.drawSize, a2.drawSize), e.ctx.restore();
  }
}
function ut(e) {
  e.ctx.fillStyle = e.skyGradient, e.ctx.fillRect(0, 0, e.width, e.height);
}
function dt(e) {
  if (e.state.stars.length === 0) return;
  let t = 1;
  if (e.dayCycle) {
    if (e.dayCycle.isDay) return;
    t = 0.35 + (1 - e.dayCycle.twilight) * 0.65;
  } else if (!e.activeNight) return;
  for (let n2 of e.state.stars) {
    let r2 = 0.35 + (Math.sin(e.state.t * n2.speed + n2.phase) + 1) * 0.325;
    e.ctx.beginPath(), e.ctx.arc(n2.x, n2.y, n2.r, 0, Math.PI * 2), e.ctx.fillStyle = `rgba(226, 235, 255, ${r2 * t})`, e.ctx.fill();
  }
}
function ft(e) {
  let t = e.celestial;
  if (!t) return;
  let { ctx: n2, sunX: r2, sunY: i2, state: a2 } = e, o2 = 1 + Math.sin(a2.t * t.breathSpeed) * t.breathAmp, s2 = e.dayCycle ? w(e.dayCycle) : {
    scale: 1,
    alpha: 1
  }, c2 = t.half * o2 * s2.scale, l3 = c2 * 2;
  n2.save(), n2.globalAlpha = s2.alpha, n2.drawImage(t.canvas, r2 - c2, i2 - c2, l3, l3), n2.restore();
}
function pt(e) {
  if (e.activeNight) {
    dt(e), ft(e);
    return;
  }
  ft(e);
}
var mt = {
  sunny: {
    sky: ["#4a9fe0", "#c8e8fb"],
    sun: "full",
    cloudCount: 1,
    cloudColor: [
      255,
      255,
      255
    ],
    cloudAlpha: 0.5,
    cloudSpread: 0.12,
    rain: null,
    fogBanks: 0,
    haze: 0,
    snowCount: 0,
    lightning: false
  },
  partlyCloudy: {
    sky: ["#5b9bd0", "#cfe6f3"],
    sun: "soft",
    cloudCount: 5,
    cloudColor: [
      255,
      255,
      255
    ],
    cloudAlpha: 0.85,
    cloudSpread: 0.22,
    rain: null,
    fogBanks: 0,
    haze: 0,
    snowCount: 0,
    lightning: false
  },
  overcast: {
    sky: ["#8a97a8", "#c3cbd6"],
    sun: "none",
    cloudCount: 9,
    cloudColor: [
      100,
      116,
      139
    ],
    cloudAlpha: 0.55,
    cloudSpread: 0.3,
    rain: null,
    fogBanks: 0,
    haze: 0.06,
    snowCount: 0,
    lightning: false
  },
  rain: {
    sky: ["#55637a", "#7e8ba0"],
    sun: "none",
    cloudCount: 8,
    cloudColor: [
      51,
      65,
      85
    ],
    cloudAlpha: 0.65,
    cloudSpread: 0.26,
    rain: {
      count: 150,
      speed: 10,
      wind: -1.5,
      alpha: 0.5,
      splash: true
    },
    fogBanks: 0,
    haze: 0.06,
    snowCount: 0,
    lightning: false
  },
  lightRain: {
    sky: ["#6b7a8f", "#9aa7b8"],
    sun: "none",
    cloudCount: 7,
    cloudColor: [
      71,
      85,
      105
    ],
    cloudAlpha: 0.6,
    cloudSpread: 0.24,
    rain: {
      count: 70,
      speed: 7,
      wind: -0.8,
      alpha: 0.4,
      splash: false
    },
    fogBanks: 0,
    haze: 0.04,
    snowCount: 0,
    lightning: false
  },
  moderateRain: {
    sky: ["#55637a", "#7e8ba0"],
    sun: "none",
    cloudCount: 8,
    cloudColor: [
      51,
      65,
      85
    ],
    cloudAlpha: 0.65,
    cloudSpread: 0.26,
    rain: {
      count: 150,
      speed: 10,
      wind: -1.5,
      alpha: 0.5,
      splash: true
    },
    fogBanks: 0,
    haze: 0.06,
    snowCount: 0,
    lightning: false
  },
  heavyRain: {
    sky: ["#3d4a5f", "#5d6a80"],
    sun: "none",
    cloudCount: 9,
    cloudColor: [
      30,
      41,
      59
    ],
    cloudAlpha: 0.7,
    cloudSpread: 0.3,
    rain: {
      count: 280,
      speed: 14,
      wind: -2.8,
      alpha: 0.55,
      splash: true
    },
    fogBanks: 0,
    haze: 0.1,
    snowCount: 0,
    lightning: false
  },
  thunderstorm: {
    sky: ["#252f42", "#43506a"],
    sun: "none",
    cloudCount: 10,
    cloudColor: [
      15,
      23,
      42
    ],
    cloudAlpha: 0.75,
    cloudSpread: 0.32,
    rain: {
      count: 240,
      speed: 13,
      wind: -2.2,
      alpha: 0.55,
      splash: true
    },
    fogBanks: 0,
    haze: 0.08,
    snowCount: 0,
    lightning: true
  },
  fog: {
    sky: ["#aab4bf", "#d5dbe1"],
    sun: "dim",
    cloudCount: 3,
    cloudColor: [
      203,
      213,
      225
    ],
    cloudAlpha: 0.4,
    cloudSpread: 0.2,
    rain: null,
    fogBanks: 10,
    haze: 0.28,
    snowCount: 0,
    lightning: false
  },
  lightSnow: {
    sky: ["#aab8c8", "#e2e8ef"],
    sun: "none",
    cloudCount: 5,
    cloudColor: [
      166,
      180,
      196
    ],
    cloudAlpha: 0.45,
    cloudSpread: 0.22,
    rain: null,
    fogBanks: 0,
    haze: 0.05,
    snowCount: 70,
    lightning: false
  },
  moderateSnow: {
    sky: ["#9fb0c4", "#dde5ee"],
    sun: "none",
    cloudCount: 6,
    cloudColor: [
      148,
      163,
      184
    ],
    cloudAlpha: 0.5,
    cloudSpread: 0.24,
    rain: null,
    fogBanks: 0,
    haze: 0.08,
    snowCount: 160,
    lightning: false
  },
  heavySnow: {
    sky: ["#8495aa", "#c7d1dc"],
    sun: "none",
    cloudCount: 9,
    cloudColor: [
      100,
      116,
      139
    ],
    cloudAlpha: 0.62,
    cloudSpread: 0.3,
    rain: null,
    fogBanks: 3,
    haze: 0.14,
    snowCount: 300,
    lightning: false
  },
  sleet: {
    sky: ["#78899e", "#b8c5d2"],
    sun: "none",
    cloudCount: 8,
    cloudColor: [
      71,
      85,
      105
    ],
    cloudAlpha: 0.6,
    cloudSpread: 0.28,
    rain: {
      count: 100,
      speed: 9,
      wind: -1.4,
      alpha: 0.42,
      splash: true
    },
    fogBanks: 0,
    haze: 0.09,
    snowCount: 100,
    lightning: false
  },
  hail: {
    sky: ["#46566c", "#77889d"],
    sun: "none",
    cloudCount: 9,
    cloudColor: [
      30,
      41,
      59
    ],
    cloudAlpha: 0.68,
    cloudSpread: 0.3,
    rain: {
      count: 80,
      speed: 11,
      wind: -2.5,
      alpha: 0.38,
      splash: true
    },
    fogBanks: 0,
    haze: 0.1,
    snowCount: 0,
    lightning: false
  },
  smog: {
    sky: ["#8f8b7e", "#c5bca8"],
    sun: "dim",
    cloudCount: 3,
    cloudColor: [
      142,
      136,
      119
    ],
    cloudAlpha: 0.35,
    cloudSpread: 0.2,
    rain: null,
    fogBanks: 12,
    haze: 0.34,
    snowCount: 0,
    lightning: false
  },
  gale: {
    sky: ["#587087", "#a6b5c2"],
    sun: "soft",
    cloudCount: 8,
    cloudColor: [
      203,
      213,
      225
    ],
    cloudAlpha: 0.72,
    cloudSpread: 0.3,
    rain: null,
    fogBanks: 0,
    haze: 0.04,
    snowCount: 0,
    lightning: false
  },
  snow: {
    sky: ["#9fb0c4", "#dde5ee"],
    sun: "none",
    cloudCount: 6,
    cloudColor: [
      148,
      163,
      184
    ],
    cloudAlpha: 0.5,
    cloudSpread: 0.24,
    rain: null,
    fogBanks: 0,
    haze: 0.08,
    snowCount: 160,
    lightning: false
  }
};
var ht = {
  sunny: {
    sky: ["#0b1a33", "#27476e"],
    stars: 110
  },
  partlyCloudy: {
    sky: ["#0f1f38", "#2c4666"],
    stars: 60
  },
  overcast: {
    sky: ["#181f2a", "#333e4e"],
    stars: 0
  },
  rain: {
    sky: ["#11161f", "#242c3a"],
    stars: 0
  },
  lightRain: {
    sky: ["#151b26", "#2b3442"],
    stars: 0
  },
  moderateRain: {
    sky: ["#11161f", "#242c3a"],
    stars: 0
  },
  heavyRain: {
    sky: ["#0c1017", "#1c232e"],
    stars: 0
  },
  thunderstorm: {
    sky: ["#0a0e18", "#192132"],
    stars: 0
  },
  fog: {
    sky: ["#1c222b", "#3a434e"],
    stars: 0
  },
  snow: {
    sky: ["#131a26", "#333f4f"],
    stars: 8
  },
  lightSnow: {
    sky: ["#161e2b", "#3a4656"],
    stars: 20
  },
  moderateSnow: {
    sky: ["#131a26", "#333f4f"],
    stars: 8
  },
  heavySnow: {
    sky: ["#101623", "#2a3545"],
    stars: 0
  },
  sleet: {
    sky: ["#121924", "#2c3745"],
    stars: 0
  },
  hail: {
    sky: ["#0e141d", "#26303e"],
    stars: 0
  },
  smog: {
    sky: ["#1a1812", "#38321f"],
    stars: 0
  },
  gale: {
    sky: ["#101a26", "#2e3d4d"],
    stars: 30
  }
};
var gt = ([e, t, n2]) => [
  Math.round(e * 0.3 + 18),
  Math.round(t * 0.3 + 24),
  Math.round(n2 * 0.3 + 42)
];
function _t(e, t, n2, r2) {
  let [i2, a2, o2] = n2, s2 = Infinity, c2 = Infinity, l3 = -Infinity, u3 = -Infinity;
  for (let n3 of t) {
    let t2 = n3.dx * e, r3 = n3.dy * e, i3 = n3.r * e;
    s2 = Math.min(s2, t2 - i3), c2 = Math.min(c2, r3 - i3), l3 = Math.max(l3, t2 + i3), u3 = Math.max(u3, r3 + i3);
  }
  let d2 = Math.floor(s2 - 2), f2 = Math.floor(c2 - 2), p2 = Math.ceil(l3 + 2) - d2, m2 = Math.ceil(u3 + 2) - f2, h2 = document.createElement("canvas");
  h2.width = p2, h2.height = m2;
  let g2 = h2.getContext("2d");
  for (let n3 of t) {
    let t2 = n3.dx * e - d2, s3 = n3.dy * e - f2, c3 = n3.r * e, l4 = g2.createRadialGradient(t2, s3, 0, t2, s3, c3);
    l4.addColorStop(0, `rgba(${i2}, ${a2}, ${o2}, ${r2})`), l4.addColorStop(1, `rgba(${i2}, ${a2}, ${o2}, 0)`), g2.beginPath(), g2.arc(t2, s3, c3, 0, Math.PI * 2), g2.fillStyle = l4, g2.fill();
  }
  return {
    sprite: h2,
    ox: d2,
    oy: f2
  };
}
function vt(e, t, n2, r2, i2) {
  let a2 = 0.7 + Math.random() * 0.9, o2 = 4 + Math.floor(Math.random() * 3), s2 = Array.from({ length: o2 }, (e2, t2) => ({
    dx: (t2 - o2 / 2) * 26 + (Math.random() - 0.5) * 14,
    dy: (Math.random() - 0.5) * 14,
    r: 22 + Math.random() * 20
  })), { sprite: c2, ox: l3, oy: u3 } = _t(a2, s2, r2, i2);
  return {
    x: Math.random() * (e + 240) - 120,
    y: t * 0.06 + Math.random() * t * n2,
    scale: a2,
    speed: 0.12 + Math.random() * 0.22,
    puffs: s2,
    sprite: c2,
    ox: l3,
    oy: u3
  };
}
function yt(e, t = 120) {
  let n2 = t * 2, r2 = document.createElement("canvas");
  r2.width = n2, r2.height = n2;
  let i2 = r2.getContext("2d"), a2 = i2.createRadialGradient(t, t, 0, t, t, t);
  return a2.addColorStop(0, `rgba(${e}, 1)`), a2.addColorStop(1, `rgba(${e}, 0)`), i2.fillStyle = a2, i2.beginPath(), i2.arc(t, t, t, 0, Math.PI * 2), i2.fill(), {
    canvas: r2,
    baseR: t
  };
}
function bt(e, t) {
  let n2 = e.sun;
  if (n2 === "none") return null;
  let r2 = n2 === "full" ? 1 : n2 === "soft" ? 0.62 : 0.32, i2 = t * (n2 === "full" ? 0.72 : n2 === "soft" ? 0.62 : 0.5), a2 = t * (n2 === "full" ? 7.2 : n2 === "soft" ? 5.2 : 3.6), o2 = a2;
  n2 === "full" && (o2 = Math.max(o2, 1.55 * t * 5.5)), o2 = Math.ceil(o2 + 2);
  let s2 = o2 * 2, c2 = document.createElement("canvas");
  c2.width = s2, c2.height = s2;
  let l3 = c2.getContext("2d"), u3 = o2, d2 = o2;
  l3.save(), l3.globalCompositeOperation = "lighter";
  let f2 = l3.createRadialGradient(u3, d2, 0, u3, d2, a2);
  f2.addColorStop(0, `rgba(255, 230, 170, ${0.14 * r2})`), f2.addColorStop(0.22, `rgba(255, 210, 140, ${0.07 * r2})`), f2.addColorStop(0.5, `rgba(255, 195, 120, ${0.03 * r2})`), f2.addColorStop(1, "rgba(255, 200, 130, 0)"), l3.fillStyle = f2, l3.fillRect(0, 0, s2, s2);
  let p2 = t * (n2 === "full" ? 3.4 : 2.6), m2 = l3.createRadialGradient(u3, d2, i2 * 0.15, u3, d2, p2);
  if (m2.addColorStop(0, `rgba(255, 240, 200, ${0.32 * r2})`), m2.addColorStop(0.4, `rgba(255, 220, 150, ${0.16 * r2})`), m2.addColorStop(0.75, `rgba(255, 200, 120, ${0.05 * r2})`), m2.addColorStop(1, "rgba(255, 190, 110, 0)"), l3.fillStyle = m2, l3.beginPath(), l3.arc(u3, d2, p2, 0, Math.PI * 2), l3.fill(), n2 === "full") {
    l3.translate(u3, d2), l3.scale(1.55, 0.55);
    let e2 = l3.createRadialGradient(0, 0, 0, 0, 0, t * 5.5);
    e2.addColorStop(0, "rgba(255, 225, 170, 0.08)"), e2.addColorStop(0.5, "rgba(255, 205, 140, 0.03)"), e2.addColorStop(1, "rgba(255, 195, 130, 0)"), l3.fillStyle = e2, l3.beginPath(), l3.arc(0, 0, t * 5.5, 0, Math.PI * 2), l3.fill();
  }
  l3.restore();
  let h2 = i2 * 2.05, g2 = l3.createRadialGradient(u3, d2, 0, u3, d2, h2);
  g2.addColorStop(0, `rgba(255, 245, 210, ${0.7 * r2})`), g2.addColorStop(0.4, `rgba(255, 230, 170, ${0.35 * r2})`), g2.addColorStop(0.75, `rgba(255, 210, 140, ${0.1 * r2})`), g2.addColorStop(1, "rgba(255, 200, 130, 0)"), l3.fillStyle = g2, l3.beginPath(), l3.arc(u3, d2, h2, 0, Math.PI * 2), l3.fill();
  let _2 = l3.createRadialGradient(u3, d2, 0, u3, d2, i2);
  return n2 === "dim" ? (_2.addColorStop(0, `rgba(255, 240, 210, ${0.5 * r2})`), _2.addColorStop(0.55, `rgba(255, 220, 170, ${0.3 * r2})`), _2.addColorStop(1, "rgba(255, 200, 140, 0)")) : (_2.addColorStop(0, `rgba(255, 250, 230, ${0.98 * r2})`), _2.addColorStop(0.4, `rgba(255, 240, 195, ${0.92 * r2})`), _2.addColorStop(0.75, `rgba(255, 220, 150, ${0.55 * r2})`), _2.addColorStop(1, "rgba(255, 205, 130, 0)")), l3.fillStyle = _2, l3.beginPath(), l3.arc(u3, d2, i2, 0, Math.PI * 2), l3.fill(), {
    canvas: c2,
    half: o2,
    breathSpeed: 0.018,
    breathAmp: 0.018
  };
}
function xt(e, t, n2) {
  if (e.sun === "none") return null;
  let r2 = t * 0.82, i2 = e.sun === "dim", a2 = i2 ? 0.45 : 1, o2 = r2 * (i2 ? 4.2 : 6.2), s2 = Math.ceil(Math.max(o2, r2 * 2.6, r2 * 1.35) + 2), c2 = s2 * 2, l3 = document.createElement("canvas");
  l3.width = c2, l3.height = c2;
  let u3 = l3.getContext("2d"), d2 = s2, f2 = s2;
  u3.save(), u3.globalCompositeOperation = "lighter";
  let p2 = u3.createRadialGradient(d2, f2, 0, d2, f2, o2);
  p2.addColorStop(0, `rgba(200, 215, 240, ${0.16 * a2})`), p2.addColorStop(0.25, `rgba(170, 190, 225, ${0.07 * a2})`), p2.addColorStop(0.55, `rgba(140, 165, 210, ${0.025 * a2})`), p2.addColorStop(1, "rgba(130, 155, 200, 0)"), u3.fillStyle = p2, u3.fillRect(0, 0, c2, c2);
  let m2 = r2 * 2.6, h2 = u3.createRadialGradient(d2, f2, r2 * 0.2, d2, f2, m2);
  h2.addColorStop(0, `rgba(230, 236, 248, ${0.28 * a2})`), h2.addColorStop(0.45, `rgba(190, 205, 230, ${0.12 * a2})`), h2.addColorStop(1, "rgba(160, 180, 220, 0)"), u3.fillStyle = h2, u3.beginPath(), u3.arc(d2, f2, m2, 0, Math.PI * 2), u3.fill(), u3.restore();
  let g2 = u3.createRadialGradient(d2 - r2 * 0.28, f2 - r2 * 0.3, 0, d2, f2, r2);
  g2.addColorStop(0, `rgba(236, 240, 246, ${0.96 * a2})`), g2.addColorStop(0.45, `rgba(214, 220, 230, ${0.94 * a2})`), g2.addColorStop(0.82, `rgba(186, 196, 212, ${0.9 * a2})`), g2.addColorStop(1, `rgba(160, 172, 192, ${0.75 * a2})`), u3.beginPath(), u3.arc(d2, f2, r2, 0, Math.PI * 2), u3.fillStyle = g2, u3.fill(), u3.save(), u3.beginPath(), u3.arc(d2, f2, r2 * 0.98, 0, Math.PI * 2), u3.clip();
  for (let e2 of [
    {
      dx: -0.18,
      dy: 0.12,
      rx: 0.38,
      ry: 0.28,
      a: 0.14
    },
    {
      dx: 0.22,
      dy: -0.08,
      rx: 0.26,
      ry: 0.2,
      a: 0.11
    },
    {
      dx: 0.05,
      dy: 0.32,
      rx: 0.2,
      ry: 0.14,
      a: 0.09
    }
  ]) {
    let t2 = d2 + e2.dx * r2, n3 = f2 + e2.dy * r2, i3 = u3.createRadialGradient(t2, n3, 0, t2, n3, e2.rx * r2);
    i3.addColorStop(0, `rgba(140, 152, 170, ${e2.a * a2})`), i3.addColorStop(0.65, `rgba(150, 162, 178, ${e2.a * 0.45 * a2})`), i3.addColorStop(1, "rgba(160, 170, 185, 0)"), u3.fillStyle = i3, u3.beginPath(), u3.ellipse(t2, n3, e2.rx * r2, e2.ry * r2, 0.35, 0, Math.PI * 2), u3.fill();
  }
  for (let e2 of n2) {
    let t2 = d2 + e2.dx * r2, n3 = f2 + e2.dy * r2, i3 = e2.r * r2, o3 = u3.createRadialGradient(t2 - i3 * 0.25, n3 - i3 * 0.3, 0, t2, n3, i3);
    o3.addColorStop(0, `rgba(155, 168, 186, ${0.22 * a2})`), o3.addColorStop(0.55, `rgba(145, 158, 176, ${0.28 * a2})`), o3.addColorStop(0.85, `rgba(200, 210, 224, ${0.12 * a2})`), o3.addColorStop(1, "rgba(210, 218, 230, 0)"), u3.fillStyle = o3, u3.beginPath(), u3.arc(t2, n3, i3, 0, Math.PI * 2), u3.fill();
  }
  let _2 = u3.createRadialGradient(d2 - r2 * 0.35, f2 - r2 * 0.38, 0, d2 - r2 * 0.1, f2 - r2 * 0.1, r2 * 0.7);
  _2.addColorStop(0, `rgba(255, 255, 255, ${0.28 * a2})`), _2.addColorStop(0.45, `rgba(245, 248, 252, ${0.08 * a2})`), _2.addColorStop(1, "rgba(240, 244, 250, 0)"), u3.fillStyle = _2, u3.beginPath(), u3.arc(d2, f2, r2, 0, Math.PI * 2), u3.fill(), u3.restore();
  let v2 = u3.createRadialGradient(d2, f2, r2 * 0.72, d2, f2, r2 * 1.35);
  return v2.addColorStop(0, "rgba(210, 220, 235, 0)"), v2.addColorStop(0.55, `rgba(200, 212, 232, ${0.1 * a2})`), v2.addColorStop(1, "rgba(180, 195, 220, 0)"), u3.fillStyle = v2, u3.beginPath(), u3.arc(d2, f2, r2 * 1.35, 0, Math.PI * 2), u3.fill(), {
    canvas: l3,
    half: s2,
    breathSpeed: 0.012,
    breathAmp: 0.012
  };
}
var St = (e) => {
  let t = Math.ceil(e * 2 + 4), n2 = document.createElement("canvas");
  n2.width = t, n2.height = t;
  let r2 = n2.getContext("2d"), i2 = r2.createRadialGradient(t / 2, t / 2, 0, t / 2, t / 2, e + 1);
  return i2.addColorStop(0, "rgba(255, 255, 255, 1)"), i2.addColorStop(0.6, "rgba(255, 255, 255, 0.85)"), i2.addColorStop(1, "rgba(255, 255, 255, 0)"), r2.fillStyle = i2, r2.fillRect(0, 0, t, t), n2;
};
var Ct = (e) => {
  let t = Math.ceil(e * 2 + 6), n2 = document.createElement("canvas");
  n2.width = t, n2.height = t;
  let r2 = n2.getContext("2d");
  r2.translate(t / 2, t / 2), r2.strokeStyle = "rgba(255, 255, 255, 0.95)", r2.lineCap = "round", r2.lineWidth = Math.max(e * 0.11, 0.7), r2.shadowColor = "rgba(255, 255, 255, 0.5)", r2.shadowBlur = e * 0.25;
  let i2 = 1 + Math.floor(Math.random() * 3), a2 = Array.from({ length: i2 }, () => ({
    pos: 0.3 + Math.random() * 0.5,
    len: e * (0.22 + Math.random() * 0.34),
    angle: Math.PI / 3 * (0.8 + Math.random() * 0.45)
  })), o2 = Math.random() < 0.55, s2 = e * (0.14 + Math.random() * 0.12), c2 = Math.random() < 0.45, l3 = e * (0.14 + Math.random() * 0.14);
  for (let t2 = 0; t2 < 6; t2++) {
    r2.save(), r2.rotate(t2 * Math.PI / 3), r2.beginPath(), r2.moveTo(0, 0), r2.lineTo(0, -e);
    for (let t3 of a2) {
      let n3 = -e * t3.pos;
      r2.moveTo(0, n3), r2.lineTo(Math.sin(t3.angle) * t3.len, n3 - Math.cos(t3.angle) * t3.len), r2.moveTo(0, n3), r2.lineTo(-Math.sin(t3.angle) * t3.len, n3 - Math.cos(t3.angle) * t3.len);
    }
    o2 && (r2.moveTo(0, -e), r2.lineTo(s2 * 0.7, -e - s2 * 0.5), r2.moveTo(0, -e), r2.lineTo(-s2 * 0.7, -e - s2 * 0.5)), r2.stroke(), r2.restore();
  }
  if (c2) {
    r2.beginPath();
    for (let e2 = 0; e2 < 6; e2++) {
      let t2 = e2 * Math.PI / 3 - Math.PI / 2, n3 = Math.cos(t2) * l3, i3 = Math.sin(t2) * l3;
      e2 === 0 ? r2.moveTo(n3, i3) : r2.lineTo(n3, i3);
    }
    r2.closePath(), r2.stroke();
  }
  return n2;
};
var wt = () => ({
  dots: [
    1.2,
    1.6,
    2,
    2.3
  ].map((e) => St(e)),
  crystals: [
    2.6,
    3.2,
    3.8,
    4.4,
    5
  ].map((e) => Ct(e * 2.4))
});
var Tt = (e) => e[Math.floor(Math.random() * e.length)];
var Et = (e, t, n2, r2) => {
  let i2 = 1 + Math.random() ** 1.6 * 4.2, a2 = i2 >= 2.4, o2 = Tt(a2 ? n2.crystals : n2.dots), s2 = a2 ? i2 * 4.8 + 6 : i2 * 2 + 4;
  return {
    x: Math.random() * e,
    y: r2 != null ? r2 : Math.random() * t,
    size: i2,
    speed: 0.4 + i2 * 0.28 + Math.random() * 0.4,
    phase: Math.random() * Math.PI * 2,
    drift: (Math.random() - 0.5) * 0.4,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 0.025,
    opacity: 0.55 + Math.random() * 0.45,
    sprite: o2,
    drawSize: s2
  };
};
var Dt = (e, t) => t ? e === "smog" ? "96, 88, 66" : "138, 150, 168" : e === "smog" ? "168, 155, 126" : "226, 232, 238";
function Ot(e) {
  let { ctx: t, width: n2, height: r2, activeWeather: i2, dayCycleTimes: a2 = null, sceneTimeMs: o2, liveClock: s2 = false, windMotion: c2, rainLevel: l3 = 5, snowLevel: u3 = 5, hailLevel: d2 = 2, fogLevel: f2 = 2, smogLevel: p2 = 2 } = e, m2 = mt[i2], h2 = (() => {
    let e2 = m2;
    return he(i2) && e2.rain && (e2 = {
      ...e2,
      rain: be(e2.rain, l3)
    }), ge(i2) && (e2 = {
      ...e2,
      snowCount: xe(u3),
      fogBanks: u3 >= 7 ? Math.max(e2.fogBanks, 3) : e2.fogBanks,
      haze: u3 >= 7 ? Math.max(e2.haze, 0.12) : e2.haze
    }), ee(i2) && (e2 = te(e2, f2)), W(i2) && (e2 = De(e2, p2)), e2;
  })(), v2 = ht[i2], y2 = a2 != null ? a2 : null, b2 = y2 ? g(s2 ? Date.now() : o2, y2) : null, x2 = b2 ? !b2.isDay : false, w2 = b2 ? S(h2.sky, v2.sky, b2) : x2 ? v2.sky : h2.sky, T2 = x2 ? gt(h2.cloudColor) : h2.cloudColor, E2 = Math.min(n2, r2) * 0.09, D2 = n2 * 0.72, O2 = r2 * 0.26;
  if (b2) {
    let e2 = _(n2, r2, b2.arcProgress);
    D2 = e2.x, O2 = e2.y;
  }
  let k2 = C(t, r2, w2), A2 = [
    {
      dx: -0.32,
      dy: 0.08,
      r: 0.17
    },
    {
      dx: 0.24,
      dy: -0.22,
      r: 0.12
    },
    {
      dx: 0.04,
      dy: 0.34,
      r: 0.1
    },
    {
      dx: 0.36,
      dy: 0.24,
      r: 0.07
    }
  ], j2 = bt(h2, E2), M2 = xt(h2, E2, A2), N2 = x2 ? M2 : j2, re2 = x2 || y2 != null ? Array.from({ length: v2.stars }, () => ({
    x: Math.random() * n2,
    y: Math.random() * r2 * 0.72,
    r: 0.4 + Math.random() * 1.1,
    phase: Math.random() * Math.PI * 2,
    speed: 0.015 + Math.random() * 0.035
  })) : [], P2 = Array.from({ length: h2.cloudCount }, () => vt(n2, r2, h2.cloudSpread, T2, h2.cloudAlpha)), oe2 = h2.rain ? Array.from({ length: h2.rain.count }, () => ({
    x: Math.random() * (n2 + 160) - 80,
    y: Math.random() * r2,
    len: 8 + Math.random() * 10,
    speed: h2.rain.speed * (0.75 + Math.random() * 0.5)
  })) : [], se2 = [], ce2 = Array.from({ length: h2.fogBanks }, (e2, t2) => ({
    x: Math.random() * n2,
    y: t2 / Math.max(h2.fogBanks - 1, 1) * r2 * 0.9 + r2 * 0.05,
    rw: n2 * (0.25 + Math.random() * 0.3),
    rh: r2 * (0.08 + Math.random() * 0.08),
    speed: (0.1 + Math.random() * 0.25) * (t2 % 2 == 0 ? 1 : -1),
    alpha: (0.1 + Math.random() * 0.1) * (ee(i2) ? ne(f2) : W(i2) ? Oe(p2) : 1)
  })), le2 = h2.fogBanks > 0 ? yt(Dt(i2, x2)) : null, F2 = h2.snowCount > 0 ? wt() : null, I2 = F2 == null ? [] : Array.from({ length: h2.snowCount }, () => Et(n2, r2, F2)), L2 = ie(i2) ? ae(d2) : null, R2 = L2 == null ? null : rt(), z2 = R2 != null && L2 != null ? Array.from({ length: L2.count }, () => ot(n2, r2, R2, {
    min: L2.sizeMin,
    max: L2.sizeMax
  }, L2.speedMul)) : [], B2 = (() => {
    let { count: e2 } = Z(c2.visualLevel);
    return e2 <= 0 ? [] : Array.from({ length: e2 }, () => ({
      x: Math.random() * n2,
      y: Math.random() * r2,
      length: 35 + Math.random() * 120,
      speed: 6 + Math.random() * 10,
      wave: Math.random() * Math.PI * 2,
      alpha: 0.1 + Math.random() * 0.28,
      width: 0.5 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2
    }));
  })(), ue2 = [], de2 = 120 + Math.random() * 240;
  return {
    sky: w2,
    cloudRgb: T2,
    cfg: h2,
    sunX: D2,
    sunY: O2,
    sunR: E2,
    skyGradient: k2,
    celestial: N2,
    sunSprite: j2,
    moonSprite: M2,
    fogSprite: le2,
    dayCycleTimes: y2,
    dayCycle: b2,
    sceneTimeMs: o2,
    liveClock: s2,
    hailSpec: L2,
    state: {
      stars: re2,
      moonCraters: A2,
      clouds: P2,
      drops: oe2,
      splashes: se2,
      fogBanks: ce2,
      flakes: I2,
      hailstones: z2,
      hailPool: R2 != null ? R2 : [],
      windStreaks: B2,
      t: 0,
      flashAlpha: 0,
      boltLife: 0,
      boltPoints: ue2,
      nextStrike: de2
    }
  };
}
function kt(e, t) {
  if (!e.dayCycleTimes) return;
  let n2 = g(e.liveClock ? t != null ? t : Date.now() : e.sceneTimeMs, e.dayCycleTimes), r2 = ht[e.activeWeather], i2 = S(e.cfg.sky, r2.sky, n2), a2 = _(e.width, e.height, n2.arcProgress);
  e.dayCycle = n2, e.activeNight = !n2.isDay, e.sky = i2, e.skyGradient = C(e.ctx, e.height, i2), e.sunX = a2.x, e.sunY = a2.y, e.celestial = n2.isDay ? e.sunSprite : e.moonSprite;
}
function At(e, t) {
  t && (e.state.t += 1), e.windField = X(e.state.t, e.windMotion), e.dayCycleTimes && kt(e, e.liveClock ? Date.now() : e.sceneTimeMs), ut(e), pt(e), Ye(e), Xe(e), Ze(e), st(e), ct(e), lt(e), $e(e), et(e);
}
function jt(e) {
  let { ctx: r2, width: a2, height: o2, activeWeather: s2, activeNight: c2, windMotion: l3 } = e, u3 = Ot(e), d2 = {
    ctx: r2,
    width: a2,
    height: o2,
    activeWeather: s2,
    activeNight: u3.dayCycle ? !u3.dayCycle.isDay : c2,
    windMotion: l3,
    windField: X(0, l3),
    ...u3
  };
  d2.dayCycleTimes && kt(d2, d2.liveClock ? Date.now() : d2.sceneTimeMs);
  let f2 = document.hidden, p2 = r(), m2 = false, h2 = 0, g2 = () => {
    h2 = 0, !(m2 || f2 || p2) && (At(d2, true), h2 = requestAnimationFrame(g2));
  }, _2 = () => {
    !h2 && !m2 && !f2 && !p2 && (h2 = requestAnimationFrame(g2));
  }, v2 = n((e2) => {
    f2 = e2, e2 || _2();
  }), y2 = i((e2) => {
    let t = p2;
    p2 = e2, p2 ? At(d2, false) : t && _2();
  });
  return p2 ? At(d2, false) : _2(), () => {
    m2 = true, cancelAnimationFrame(h2), v2(), y2();
  };
}
var $ = "cos-weather-background";
var Mt = 800;
var Nt = 450;
function Pt(t, n2 = {}) {
  var _a, _b;
  let i2 = {
    fill: false,
    weather: "partlyCloudy",
    time: "14:00",
    live: false,
    windLevel: 3,
    rainLevel: 5,
    snowLevel: 5,
    hailLevel: 2,
    fogLevel: 2,
    smogLevel: 2,
    loading: false,
    loadingText: "\u5929\u6C14\u52A0\u8F7D\u4E2D\u2026",
    ...n2
  }, o2 = false, s2 = (_a = i2.width) != null ? _a : Mt, c2 = (_b = i2.height) != null ? _b : Nt, l3 = null, u3 = null, d2 = null, f2 = G, m2 = { current: i2.onLiveWeather }, _2 = document.createElement("div");
  _2.className = $;
  let v2 = document.createElement("canvas");
  v2.className = `${$}__canvas`, v2.setAttribute("role", "img");
  let y2 = document.createElement("div");
  y2.className = `${$}__loading-overlay`, y2.setAttribute("role", "status"), y2.setAttribute("aria-live", "polite");
  let b2 = document.createElement("div");
  b2.className = `${$}__loading-spinner`, b2.setAttribute("aria-hidden", "true");
  let x2 = document.createElement("span");
  y2.append(b2, x2), _2.append(v2, y2), t.appendChild(_2), y2.hidden = true;
  let S2 = () => {
    u(t, _2, {
      fill: !!i2.fill,
      width: s2,
      height: c2
    }), v2.style.width = `${s2}px`, v2.style.height = `${c2}px`;
  }, C2 = (e, t2, n3) => {
    var _a2, _b2;
    y2.hidden = !(i2.loading || i2.live && (f2.status === "locating" || f2.status === "fetching")), x2.textContent = (_a2 = i2.loadingText) != null ? _a2 : "\u5929\u6C14\u52A0\u8F7D\u4E2D\u2026", v2.setAttribute("aria-label", (_b2 = i2.ariaLabel) != null ? _b2 : `\u5929\u6C14\u80CC\u666F\uFF1A${e}${t2 ? "\uFF08\u591C\u95F4\uFF09" : ""}\uFF0C${n3}\u7EA7\u98CE`);
  }, w2 = () => {
    var _a2, _b2, _c, _d, _e2, _f, _g, _h, _i, _j, _k, _l, _m;
    u3 == null ? void 0 : u3(), u3 = null;
    let e = window.devicePixelRatio || 1;
    v2.width = s2 * e, v2.height = c2 * e;
    let t2 = v2.getContext("2d");
    if (!t2) return;
    t2.setTransform(e, 0, 0, e, 0, 0);
    let n3 = !!i2.live, r2 = V(n3 && f2.weather ? f2.weather : (_a2 = i2.weather) != null ? _a2 : "partlyCloudy"), a2 = n3 && f2.rainLevel != null ? f2.rainLevel : (_b2 = i2.rainLevel) != null ? _b2 : 5, o3 = n3 && f2.snowLevel != null ? f2.snowLevel : (_c = i2.snowLevel) != null ? _c : 5, l4 = n3 && f2.fogLevel != null ? f2.fogLevel : (_d = i2.fogLevel) != null ? _d : 2, d3 = n3 && f2.hailLevel != null ? f2.hailLevel : (_e2 = i2.hailLevel) != null ? _e2 : 2, m3 = n3 && f2.smogLevel != null ? f2.smogLevel : (_f = i2.smogLevel) != null ? _f : 2, _3 = ye(r2, a2, o3), y3 = h(i2.time), b3 = (_h = (_g = f2.current) == null ? void 0 : _g.sunrise) != null ? _h : null, x3 = (_j = (_i = f2.current) == null ? void 0 : _i.sunset) != null ? _j : null, S3 = (_l = (_k = f2.current) == null ? void 0 : _k.windSpeed) != null ? _l : null, w3 = n3 && b3 != null && x3 != null ? {
      sunrise: b3,
      sunset: x3
    } : p(y3), T3 = qe(Je({
      live: n3,
      windLevel: (_m = i2.windLevel) != null ? _m : 3,
      liveWindKmh: S3
    })), E3 = n3 && f2.current ? !f2.current.isDay : !g(y3, w3).isDay;
    C2(r2, E3, T3.level), u3 = jt({
      ctx: t2,
      width: s2,
      height: c2,
      activeWeather: _3,
      activeNight: E3,
      dayCycleTimes: w3,
      sceneTimeMs: y3,
      liveClock: n3,
      windMotion: T3,
      rainLevel: a2,
      snowLevel: o3,
      fogLevel: l4,
      hailLevel: d3,
      smogLevel: m3
    });
  }, T2 = () => {
    if (d2 == null ? void 0 : d2(), d2 = null, !i2.live) {
      f2 = G, w2();
      return;
    }
    d2 = Re(true, i2.latitude != null && i2.longitude != null ? {
      latitude: i2.latitude,
      longitude: i2.longitude
    } : void 0, (e) => {
      var _a2;
      f2 = e, e.weather && ((_a2 = m2.current) == null ? void 0 : _a2.call(m2, V(e.weather))), w2();
    });
  }, E2 = () => {
    var _a2, _b2, _c;
    if (l3 == null ? void 0 : l3(), l3 = null, !((_a2 = i2.fill) != null ? _a2 : false)) {
      s2 = (_b2 = i2.width) != null ? _b2 : Mt, c2 = (_c = i2.height) != null ? _c : Nt, S2(), w2();
      return;
    }
    l3 = a(t, (e) => {
      let t2 = l({
        fill: true,
        width: i2.width,
        height: i2.height,
        defaultWidth: Mt,
        defaultHeight: Nt,
        measured: e
      });
      s2 = t2.width, c2 = t2.height, S2(), w2();
    });
  };
  return E2(), T2(), {
    update(e) {
      let t2 = i2;
      i2 = {
        ...i2,
        ...e
      }, m2.current = i2.onLiveWeather;
      let n3 = t2.live !== i2.live || t2.latitude !== i2.latitude || t2.longitude !== i2.longitude;
      if (t2.fill !== i2.fill || t2.width !== i2.width || t2.height !== i2.height) E2();
      else if (n3) T2();
      else {
        let e2 = (e3) => JSON.stringify(e3, (e4, t3) => typeof t3 == "function" ? void 0 : t3);
        e2(t2) !== e2(i2) && w2();
      }
    },
    destroy() {
      o2 || (o2 = true, u3 == null ? void 0 : u3(), d2 == null ? void 0 : d2(), l3 == null ? void 0 : l3(), _2.remove());
    }
  };
}
export {
  T as DEFAULT_FOG_LEVEL,
  j as DEFAULT_HAIL_LEVEL,
  ce as DEFAULT_RAIN_LEVEL,
  we as DEFAULT_SMOG_LEVEL,
  le as DEFAULT_SNOW_LEVEL,
  Ve as DEFAULT_WIND_LEVEL,
  E as FOG_LEVEL_LABELS,
  M as HAIL_LEVEL_LABELS,
  G as IDLE_LIVE_WEATHER,
  se as MAX_PRECIP_LEVEL,
  oe as MIN_PRECIP_LEVEL,
  de as RAIN_LEVEL_LABELS,
  Te as SMOG_LEVEL_LABELS,
  fe as SNOW_LEVEL_LABELS,
  qe as buildWindMotion,
  D as clampFogLevel,
  N as clampHailLevel,
  F as clampPrecipLevel,
  U as clampSmogLevel,
  Pt as createWeatherBackground,
  Le as fetchLiveWeather,
  ze as fetchSunTimes,
  ne as fogBankAlphaScale,
  A as fogLevelFromVisibility,
  k as fogLevelFromWmo,
  O as formatFogLevel,
  re as formatHailLevel,
  Fe as formatLocalHm,
  ue as formatPrecipLevel,
  Ee as formatSmogLevel,
  Ie as getDayCycleTimesFromLive,
  P as hailLevelFromWmo,
  ae as hailSpec,
  te as intensifyFogConfig,
  be as intensifyRainConfig,
  De as intensifySmogConfig,
  xe as intensifySnowCount,
  pe as isRainWeather,
  me as isSnowWeather,
  K as isValidCoords,
  Ke as kmhToWindLevel,
  je as mapWmoCodeToWeatherType,
  V as normalizeWeatherType,
  L as precipBand,
  B as precipLabel,
  _e as rainLevelFromWeather,
  Se as rainLevelFromWmo,
  ye as resolveSceneWeather,
  X as sampleWindField,
  Oe as smogBankAlphaScale,
  ke as smogLevelFromVisibility,
  ve as snowLevelFromWeather,
  Ce as snowLevelFromWmo,
  Re as subscribeLiveWeather,
  Be as subscribeSunTimes,
  ee as supportsFogLevel,
  ie as supportsHailLevel,
  he as supportsRainLevel,
  W as supportsSmogLevel,
  ge as supportsSnowLevel,
  He as visualWindLevel,
  Q as windLevelToKmh,
  Z as windStreakSpec
};
