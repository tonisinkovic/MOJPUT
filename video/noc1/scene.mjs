// Noć 1 — svi kadrovi kao SVG, jedan okvir po pozivu frame(t)
import fs from "node:fs";
import path from "node:path";
import { HERE, TL, ON, SPEECH, CAPS, DIE1, FLICK0, DIE2, DRV_OFF, FPS } from "./timeline.mjs";

export const W = 1080, H = 1920;

// ---------- pomoćno ----------
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
const pr = (t, a, b) => cl((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (x) => 1 - Math.pow(1 - cl(x), 3);
const back = (x) => { x = cl(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const hs = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const f1 = (n) => n.toFixed(1);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixc = (a, b, k) => { const A = rgb(a), B = rgb(b); k = cl(k); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join(""); };
const DARK = "#030409";
const shade = (c, b) => mixc(DARK, c, b);

const FB = "Segoe UI", FK = "Segoe UI Black";
function T(x, y, str, size, o = {}) {
  const { w = 700, fill = "#fff", anchor = "middle", op = 1, ls = 0, stroke = null, sw = 0, fam = FB } = o;
  const st = stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" paint-order="stroke"` : "";
  return `<text x="${f1(x)}" y="${f1(y)}" font-family="${fam}" font-weight="${w}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" opacity="${op.toFixed(3)}" letter-spacing="${ls}"${st}>${esc(str)}</text>`;
}
const b64 = (f) => "data:image/png;base64," + fs.readFileSync(path.join(HERE, "build/assets", f)).toString("base64");
const LOGO_FULL = b64("logo_full.png");
const LOGO_ICON = b64("logo_icon.png");

// ---------- definicije ----------
const rad = (id, c, a0 = 1, a1 = 0, extra = "") => `<radialGradient id="${id}" ${extra}><stop offset="0" stop-color="${c}" stop-opacity="${a0}"/><stop offset="1" stop-color="${c}" stop-opacity="${a1}"/></radialGradient>`;
export const DEFS = [
  `<linearGradient id="gWinOut" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#132c55"/><stop offset="1" stop-color="#040b19"/></linearGradient>`,
  rad("gStreet", "#ffb35a", 0.95),
  rad("gWarmTop", "#ffcf88", 0.55),
  rad("gPhoneLight", "#cfe2ff", 0.85),
  rad("gBokehW", "#ffbd6e", 0.8),
  rad("gBokehB", "#3d6db0", 0.7),
  rad("gGlowWarm", "#ffd59a", 0.75),
  rad("gGlowHarsh", "#e9fff1", 0.8),
  rad("gWhite", "#ffffff", 0.9),
  rad("gRed", "#ff2e3a", 0.85),
  rad("gBlue", "#3d8bff", 0.85),
  rad("gIndigo", "#6a73f4", 0.55),
  rad("gFuchsia", "#d55ced", 0.35),
  rad("gCyan", "#08c8f7", 0.3),
  rad("gGreenDash", "#7dffb0", 0.5),
  `<radialGradient id="gVig" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.85"/></radialGradient>`,
  `<linearGradient id="gHot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#08c8f7"/><stop offset="0.5" stop-color="#6a73f4"/><stop offset="1" stop-color="#d55ced"/></linearGradient>`,
  `<linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fcc12a"/><stop offset="1" stop-color="#f98e2a"/></linearGradient>`,
  `<linearGradient id="gFog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd9e8" stop-opacity="0"/><stop offset="1" stop-color="#cfd9e8" stop-opacity="0.28"/></linearGradient>`,
  `<linearGradient id="gCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb45a" stop-opacity="0.5"/><stop offset="1" stop-color="#ffb45a" stop-opacity="0"/></linearGradient>`,
  `<linearGradient id="gSnowGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb0c8"/><stop offset="1" stop-color="#3b4a62"/></linearGradient>`,
  `<linearGradient id="gProfileFace" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1e1614"/><stop offset="0.55" stop-color="#5e4a44"/><stop offset="1" stop-color="#c6c3cf"/></linearGradient>`,
  `<linearGradient id="gProfileDark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0a0b"/><stop offset="0.6" stop-color="#2c2a33"/><stop offset="1" stop-color="#9eb0cf"/></linearGradient>`,
  `<radialGradient id="gBoyFace" cx="0.5" cy="1.05" r="1.0"><stop offset="0" stop-color="#d9e4ff"/><stop offset="0.45" stop-color="#7d7486"/><stop offset="1" stop-color="#151116"/></radialGradient>`,
  `<radialGradient id="gDrvFace" cx="0.45" cy="0.0" r="1.05"><stop offset="0" stop-color="#e3e8dc"/><stop offset="0.5" stop-color="#9a9a8c"/><stop offset="1" stop-color="#2a2a26"/></radialGradient>`,
  `<radialGradient id="gDrvMirror" cx="0.5" cy="1.1" r="1.0"><stop offset="0" stop-color="#a8c9a8"/><stop offset="0.6" stop-color="#4e5a4c"/><stop offset="1" stop-color="#151a15"/></radialGradient>`,
  `<linearGradient id="gSeatW" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#14325e"/><stop offset="1" stop-color="#21508f"/></linearGradient>`,
  `<linearGradient id="gGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.08"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="0.55" stop-color="#fff" stop-opacity="0.05"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
  `<filter id="fBlur6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>`,
  `<filter id="fBlur12" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12"/></filter>`,
  `<filter id="fBlur24" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="24"/></filter>`,
  `<clipPath id="cScreen"><rect x="-360" y="-790" width="720" height="1580" rx="86"/></clipPath>`,
  `<clipPath id="cMirror"><rect x="-430" y="-150" width="860" height="300" rx="46"/></clipPath>`,
  `<clipPath id="cGlass"><rect x="200" y="470" width="310" height="560" rx="14"/><rect x="570" y="470" width="310" height="560" rx="14"/><rect x="200" y="1080" width="310" height="470" rx="14"/><rect x="570" y="1080" width="310" height="470" rx="14"/></clipPath>`,
  `<clipPath id="cWin"><rect x="0" y="250" width="1080" height="820"/></clipPath>`,
  `<clipPath id="cDrvPhone"><rect x="-70" y="-135" width="140" height="270" rx="18"/></clipPath>`,
].join("");

// ---------- snijeg / dah ----------
function snowFlat(t, n, x0, y0, w, h, vx, vy, seed, rmin = 2, rmax = 5, op = 0.8) {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = hs(seed + i * 3.1), b = hs(seed + i * 5.7), c = hs(seed + i * 9.3);
    const sp = 0.6 + c * 0.8;
    const x = x0 + ((((a * w + t * vx * sp) % w) + w) % w);
    const y = y0 + ((((b * h + t * vy * sp) % h) + h) % h);
    const r = rmin + (rmax - rmin) * c;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="#e8f0ff" opacity="${(op * (0.45 + 0.55 * c)).toFixed(2)}"/>`;
  }
  return s;
}
function breath(t, x, y, period, phase, dx = 90, dy = -50, size = 1) {
  let s = "";
  for (let j = 0; j < 2; j++) {
    const lt = ((t - phase - j * period) % (period * 2) + period * 2) % (period * 2);
    if (lt > 1.8) continue;
    const k = lt / 1.8;
    const op = Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.32 * (1 - k);
    s += `<ellipse cx="${f1(x + dx * k)}" cy="${f1(y + dy * k)}" rx="${f1((14 + 60 * k) * size)}" ry="${f1((9 + 34 * k) * size)}" fill="#e6eeff" opacity="${op.toFixed(3)}" filter="url(#fBlur12)"/>`;
  }
  return s;
}

// ---------- dečko u profilu (gleda desno) ----------
function boyProfile(t, dark, lightK) {
  const skin = dark ? "url(#gProfileDark)" : "url(#gProfileFace)";
  const jacket = dark ? "#0b0d13" : "#171c28";
  const head = "M -62 110 C -92 60 -100 -10 -90 -60 C -76 -118 -22 -142 30 -134 C 78 -126 104 -92 106 -48 C 107 -30 108 -18 112 -8 C 116 2 112 10 114 18 C 120 30 128 40 132 50 C 134 58 126 62 116 62 C 118 68 120 72 116 76 C 120 80 118 86 112 88 C 114 96 110 106 100 110 C 86 118 64 120 48 116 L 40 160 L -56 170 Z";
  return `
  <path d="M -60 150 C -130 170 -170 240 -175 330 L -185 760 L 230 760 L 200 420 C 190 300 150 210 60 160 Z" fill="${jacket}"/>
  <path d="M -70 130 C -125 120 -148 185 -112 226 C -92 192 -62 172 -40 166 Z" fill="${dark ? "#101219" : "#222a3b"}"/>
  <rect x="40" y="470" width="270" height="170" rx="34" fill="${dark ? "#0e1016" : "#2a2f3c"}"/>
  <rect x="70" y="490" width="210" height="10" rx="5" fill="${dark ? "#14161c" : "#3a4050"}"/>
  <path d="${head}" fill="${skin}"/>
  <path d="M 40 150 C 72 160 92 192 98 222 L 62 232 C 52 202 44 182 28 166 Z" fill="${dark ? "#14161e" : "#262d40"}"/>
  <ellipse cx="-16" cy="6" rx="15" ry="24" fill="${dark ? "#120e0e" : "#3a2b27"}"/>
  <path d="M -94 -6 C -112 -84 -60 -150 22 -146 C 84 -142 120 -104 112 -52 C 100 -66 70 -76 42 -72 C 20 -70 6 -56 -4 -40 C -18 -50 -40 -40 -48 -12 C -62 -14 -80 -6 -94 -6 Z" fill="#0d0a09"/>
  <path d="M 78 -22 Q 94 -28 108 -19" stroke="#0e0a0a" stroke-width="6" fill="none" stroke-linecap="round"/>
  <path d="M 84 -2 L 99 -6 L 101 1 Z" fill="${dark ? "#8a98b4" : "#e9ecf2"}"/>
  <circle cx="97" cy="-2" r="3.2" fill="#0a0808"/>
  <path d="M 112 81 L 103 82" stroke="#2a1a18" stroke-width="3" stroke-linecap="round"/>
  <path d="M 0 230 C 40 330 70 430 120 450 C 170 440 210 380 240 330 L 272 352 C 240 420 190 492 120 502 C 50 502 -10 400 -40 260 Z" fill="${dark ? "#0d0f15" : "#141925"}"/>
  <g transform="rotate(-34 248 312)">
    <rect x="222" y="252" width="54" height="116" rx="10" fill="#0a0a0d"/>
    <rect x="274" y="258" width="3" height="104" fill="#a9c7ff" opacity="${(0.5 + 0.5 * lightK).toFixed(2)}"/>
  </g>
  <ellipse cx="254" cy="336" rx="34" ry="25" fill="${dark ? "#3c3a44" : "#7f6a66"}" transform="rotate(-30 254 336)"/>
  <polygon points="270,300 150,-20 60,40 120,140" fill="url(#gPhoneLight)" opacity="${(0.22 * lightK).toFixed(3)}"/>`;
}

// ---------- kadar 1 i "sam": dečko uz prozor ----------
function windowScene(t, mode) {
  const ride = mode === "ride";
  const lt = ride ? t : t - TL.alone;
  const dur = ride ? TL.phone : TL.slam - TL.alone;
  const k = sm(lt / dur);
  const sc = ride ? 1 + 0.12 * k : 1.06 + 0.05 * k;
  const bob = Math.sin(t * 1.6) * (ride ? 14 : 5);
  let s = `<rect width="${W}" height="${H}" fill="#060910"/>`;
  s += `<g transform="translate(0 ${bob.toFixed(1)}) translate(620 1000) scale(${sc.toFixed(4)}) translate(-620 -1000)">`;
  // vani
  s += `<g clip-path="url(#cWin)"><rect x="0" y="250" width="1080" height="820" fill="url(#gWinOut)"/>`;
  if (ride) {
    for (let i = 0; i < 12; i++) {
      const x = 1200 - (((t * 110 + i * 120) % 1440) + 1440) % 1440;
      s += `<circle cx="${f1(x)}" cy="${f1(820 + hs(i) * 60)}" r="${f1(3 + hs(i + 9) * 4)}" fill="#ffd08a" opacity="0.55"/>`;
    }
    for (let i = 0; i < 5; i++) {
      const x = 1500 - (((t * 760 + i * 470) % 2100) + 2100) % 2100;
      const y = 470 + hs(i + 2) * 220;
      if (x < -300 || x > 1380) continue;
      s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(140 + hs(i) * 60)}" ry="${f1(90 + hs(i) * 40)}" fill="url(#gStreet)" opacity="0.55"/>`;
    }
    s += snowFlat(t, 70, -40, 240, 1180, 860, -620, 170, 11, 2, 5.5, 0.75);
  } else {
    s += `<rect x="236" y="430" width="14" height="660" fill="#05070c"/>`;
    s += `<ellipse cx="243" cy="440" rx="230" ry="200" fill="url(#gStreet)" opacity="0.55"/>`;
    s += `<polygon points="210,440 280,440 470,1070 40,1070" fill="url(#gCone)" opacity="0.6"/>`;
    s += snowFlat(t, 60, -40, 240, 1180, 860, -40, 120, 23, 2, 5, 0.65);
  }
  s += `<rect x="0" y="860" width="1080" height="210" fill="url(#gFog)"/></g>`;
  // okvir prozora
  s += `<rect x="0" y="226" width="1080" height="34" fill="#141924"/><rect x="0" y="1060" width="1080" height="56" fill="#141a26"/>`;
  s += `<rect x="70" y="250" width="44" height="820" fill="#10141d"/><rect x="890" y="250" width="44" height="820" fill="#10141d"/>`;
  s += `<rect x="0" y="1116" width="1080" height="804" fill="#090c14"/>`;
  // ljudi iza, mutno
  if (ride) {
    s += `<g filter="url(#fBlur12)" opacity="0.9">
      <path d="M -20 1150 L -20 760 C 30 730 120 730 170 770 L 190 1150 Z" fill="#0f1a2e"/>
      <ellipse cx="80" cy="760" rx="58" ry="70" fill="#1a1412"/><path d="M 0 900 C 20 830 140 830 170 900 L 180 1150 L 0 1150 Z" fill="#241c18"/>
      <ellipse cx="88" cy="742" rx="62" ry="50" fill="#5a4a3a"/>
    </g>`;
  }
  // sjedala
  s += `<path d="M 200 1720 L 190 960 C 190 900 230 870 300 870 C 380 870 430 900 432 960 L 440 1720 Z" fill="${ride ? "url(#gSeatW)" : "#0a1220"}"/>`;
  s += `<path d="M 830 1920 L 820 1080 C 820 1030 860 1010 940 1010 C 1030 1010 1090 1030 1100 1080 L 1100 1920 Z" fill="${ride ? "#1c4378" : "#0b1424"}"/>`;
  // dečko
  s += `<g transform="translate(560 860) scale(1.25)">${boyProfile(t, !ride, ride ? 1 : 1.3)}</g>`;
  s += breath(t, 560 + 118 * 1.25, 860 + 80 * 1.25, 2.6, 0.8, 110, -40, 1.2);
  // svjetlo stropa
  if (ride) s += `<ellipse cx="600" cy="-40" rx="760" ry="620" fill="url(#gWarmTop)" opacity="0.75"/>`;
  s += `<ellipse cx="${f1(560 + 210 * 1.25)}" cy="${f1(860 + 250 * 1.25)}" rx="300" ry="260" fill="url(#gPhoneLight)" opacity="${ride ? 0.12 : 0.18}"/>`;
  s += `</g>`;
  return s;
}

// ---------- telefon izbliza ----------
function checkIcon(x, y, c) { return `<path d="M ${x} ${y} l 9 9 l 17 -19" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`; }
function mojputHome(scroll) {
  let s = `<rect x="-360" y="-790" width="720" height="1580" fill="#090c1b"/>`;
  s += `<ellipse cx="300" cy="-600" rx="560" ry="560" fill="url(#gIndigo)"/>`;
  s += `<ellipse cx="-380" cy="150" rx="460" ry="460" fill="url(#gFuchsia)"/>`;
  s += `<ellipse cx="250" cy="800" rx="420" ry="420" fill="url(#gCyan)"/>`;
  s += `<g transform="translate(0 ${f1(-scroll)})">`;
  s += `<rect x="-320" y="-680" width="86" height="86" rx="20" fill="#fff"/><image href="${LOGO_ICON}" x="-316" y="-664" width="78" height="50"/>`;
  s += T(-216, -620, "MojPut", 46, { anchor: "start", w: 700 });
  for (let i = 0; i < 3; i++) s += `<rect x="252" y="${-654 + i * 18}" width="46" height="6" rx="3" fill="#fff" opacity="0.8"/>`;
  s += `<rect x="-320" y="-528" width="56" height="6" rx="3" fill="#fcc12a"/>`;
  s += T(-250, -518, "ZA MATURANTE I STUDENTE", 26, { anchor: "start", w: 700, fill: "#fcc12a", ls: 3 });
  s += `<rect x="-320" y="-478" width="610" height="62" rx="31" fill="#fff" fill-opacity="0.07" stroke="#fff" stroke-opacity="0.15" stroke-width="2"/>`;
  s += `<circle cx="-288" cy="-447" r="8" fill="#08c8f7"/>`;
  s += T(-266, -438, "Kalendar upisa, pragovi i domovi", 25, { anchor: "start", w: 700, fill: "#e8ebf5" });
  s += T(-320, -300, "Pronađi svoj put", 84, { anchor: "start", w: 800, fam: FK });
  s += T(-320, -200, "do savršenog", 84, { anchor: "start", w: 800, fam: FK });
  s += T(-320, -100, "fakulteta", 84, { anchor: "start", w: 800, fam: FK, fill: "url(#gHot)" });
  s += `<path d="M -318 -72 H 20 M 20 -72 L 62 -86 M 20 -72 L 62 -58" stroke="#fcc12a" stroke-width="7" stroke-linecap="round" fill="none"/>`;
  s += T(-320, 0, "Upitnik pokaže što ti leži.", 31, { anchor: "start", w: 400, fill: "#c3c7d6" });
  s += T(-320, 44, "Karta otkrije učilišta.", 31, { anchor: "start", w: 400, fill: "#c3c7d6" });
  s += `<rect x="-320" y="120" width="640" height="112" rx="22" fill="url(#gGold)"/>`;
  s += T(-30, 190, "Otkrij svoj smjer", 40, { w: 800, fill: "#090c1b" });
  s += `<path d="M 200 176 H 236 M 222 162 L 238 176 L 222 190" stroke="#090c1b" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<rect x="-320" y="256" width="640" height="112" rx="22" fill="#fff" fill-opacity="0.07" stroke="#fff" stroke-opacity="0.22" stroke-width="2"/>`;
  s += T(0, 326, "Karta fakulteta", 40, { w: 800 });
  const chips = [["Besplatno", -320, 420, 230], ["Pragovi iz prošlih godina", -320, 500, 470]];
  for (const [c, x, y, w] of chips) {
    s += `<rect x="${x}" y="${y}" width="${w}" height="62" rx="14" fill="#fff" fill-opacity="0.05" stroke="#fff" stroke-opacity="0.12" stroke-width="2"/>`;
    s += checkIcon(x + 22, y + 32, "#22b383");
    s += T(x + 66, y + 42, c, 27, { anchor: "start", w: 700, fill: "#d8dbe6" });
  }
  s += `<circle cx="0" cy="760" r="110" fill="#fcc12a" opacity="0.9"/>`;
  s += T(0, 776, "TI", 44, { w: 900, fam: FK, fill: "#090c1b" });
  s += `</g>`;
  s += `<rect x="-360" y="-790" width="720" height="96" fill="#090c1b" opacity="0.94"/>`;
  s += T(-300, -722, "22:47", 30, { anchor: "start", w: 700 });
  s += `<rect x="236" y="-746" width="52" height="26" rx="6" fill="none" stroke="#fff" stroke-width="3"/><rect x="241" y="-741" width="30" height="16" rx="3" fill="#fff"/>`;
  return s;
}
function warningScreen(t) {
  const lt = t - TL.warn;
  let s = `<rect x="-360" y="-790" width="720" height="1580" fill="#000"/>`;
  s += `<ellipse cx="0" cy="-120" rx="420" ry="420" fill="url(#gRed)" opacity="${(0.12 + 0.05 * Math.sin(t * 5)).toFixed(3)}"/>`;
  const a = easeOut(lt / 0.25);
  s += `<g opacity="${a.toFixed(3)}"><path d="M 0 -520 L 56 -420 L -56 -420 Z" fill="none" stroke="#ff3b3b" stroke-width="9" stroke-linejoin="round"/>`;
  s += `<rect x="-4" y="-494" width="8" height="40" rx="4" fill="#ff3b3b"/><circle cx="0" cy="-440" r="5" fill="#ff3b3b"/>`;
  s += T(0, -360, "MojPut · upozorenje · sada", 26, { w: 400, fill: "#9aa0ad" });
  s += `</g>`;
  const k = back(lt / 0.22);
  s += `<g transform="translate(0 -170) scale(${(1.25 - 0.25 * k).toFixed(4)})" opacity="${cl(lt / 0.08).toFixed(3)}">${T(0, 0, "NE IZLAZI", 118, { w: 900, fam: FK })}</g>`;
  const b = easeOut((lt - 0.25) / 0.35);
  s += `<g opacity="${b.toFixed(3)}">${T(0, -40, "IZ AUTOBUSA NA", 60, { w: 800, fam: FK })}${T(0, 36, "SLJEDEĆOJ STANICI", 60, { w: 800, fam: FK })}`;
  s += `<rect x="-140" y="86" width="280" height="8" rx="4" fill="#ff3b3b"/></g>`;
  const s2 = ON[4] + SPEECH[4].len * 0.58;
  const c = easeOut((t - s2) / 0.5);
  s += `<g opacity="${c.toFixed(3)}">${T(0, 190, "Budi oprezan i", 44, { w: 400, fill: "#d9dce4" })}${T(0, 246, "slušaj upozorenja.", 44, { w: 400, fill: "#d9dce4" })}</g>`;
  return s;
}
function phoneScene(t) {
  const lt = t - TL.phone;
  const warned = t >= TL.warn;
  const wk = warned ? easeOut((t - TL.warn) / 0.25) : 0;
  const push = 1 + 0.035 * sm(lt / 10) + 0.04 * wk;
  const sway = Math.sin(lt * 0.9) * 1.2 * (1 - wk * 0.8);
  const scroll = Math.min(lt, TL.warn - TL.phone) * 36;
  const bk = warned ? 0.35 : 1;
  let s = `<rect width="${W}" height="${H}" fill="#04060b"/>`;
  s += `<ellipse cx="180" cy="260" rx="300" ry="300" fill="url(#gBokehW)" opacity="${(0.35 * bk).toFixed(3)}"/>`;
  s += `<ellipse cx="930" cy="520" rx="200" ry="200" fill="url(#gBokehW)" opacity="${(0.25 * bk).toFixed(3)}"/>`;
  s += `<ellipse cx="880" cy="1600" rx="360" ry="360" fill="url(#gBokehB)" opacity="${(0.4 * bk).toFixed(3)}"/>`;
  s += `<ellipse cx="120" cy="1500" rx="240" ry="240" fill="url(#gBokehB)" opacity="${(0.3 * bk).toFixed(3)}"/>`;
  s += snowFlat(t, 16, 0, 0, 1080, 700, -90, 50, 41, 6, 14, 0.12);
  const glow = warned ? "#ff4646" : "#cdd8ff";
  s += `<ellipse cx="540" cy="1000" rx="${warned ? 640 : 700}" ry="${warned ? 980 : 1050}" fill="${warned ? "url(#gRed)" : "url(#gPhoneLight)"}" opacity="${warned ? 0.16 : 0.22}"/>`;
  s += `<g transform="translate(540 1010) scale(${push.toFixed(4)}) rotate(${(-3 + sway).toFixed(3)})">`;
  // prsti lijevo
  const skinA = warned ? "#4a3a3a" : "#9a7c70";
  for (const [y, r] of [[-120, 0], [40, 0], [200, 0]]) s += `<ellipse cx="-408" cy="${y}" rx="44" ry="72" fill="${skinA}" transform="rotate(${r} -408 ${y})"/>`;
  s += `<rect x="-392" y="-822" width="784" height="1644" rx="112" fill="#0b0c10" stroke="#2c2f38" stroke-width="6"/>`;
  s += `<g clip-path="url(#cScreen)">`;
  const g0 = TL.warn, g1 = TL.warn + 0.16;
  if (t < g0) s += mojputHome(scroll);
  else if (t < g1) {
    const fr = Math.round(t * FPS);
    s += mojputHome(scroll);
    for (let i = 0; i < 9; i++) {
      const y = -790 + hs(fr * 13 + i) * 1580, h = 30 + hs(fr * 7 + i) * 140, dx = (hs(fr * 3 + i) - 0.5) * 260;
      s += `<rect x="${f1(-360 + dx)}" y="${f1(y)}" width="720" height="${f1(h)}" fill="${i % 2 ? "#ff2e3a" : "#000"}" opacity="${i % 2 ? 0.55 : 0.9}"/>`;
    }
  } else s += warningScreen(t);
  s += `</g>`;
  s += `<rect x="-100" y="-768" width="200" height="54" rx="27" fill="#000"/>`;
  s += `<rect x="-392" y="-822" width="784" height="1644" rx="112" fill="url(#gGlass)"/>`;
  // palac
  const thumbY = warned ? 0 : -40 * Math.max(0, Math.sin(lt * 2.6));
  const skinB = warned ? "#5a4646" : "#b58f80";
  s += `<g transform="translate(0 ${f1(thumbY)})"><path d="M 470 1000 C 360 860 260 700 210 560 C 186 492 230 452 282 470 C 330 488 380 600 470 760 Z" fill="${skinB}"/>`;
  s += `<ellipse cx="236" cy="512" rx="30" ry="40" fill="${warned ? "#7a6262" : "#d7b4a6"}" transform="rotate(-30 236 512)"/></g>`;
  s += `</g>`;
  return s;
}

// ---------- prolaz autobusa (pogled unatrag) ----------
const F = 1100, VX = 540, VY = 760;
const ZR = [2.1, 3.4, 4.7, 6.0, 7.3, 8.6, 9.5];
const ZE = [0.4, 2.75, 4.05, 5.35, 6.65, 7.95, 9.15, 10.0];
const PAL = {
  warm: { lamp: "#ffe2a8", glow: "gGlowWarm", seat: "#2a5ea8", seatTop: "#3a70ba", wall: "#a59e8e", wallUp: "#8f8878", floor: "#3c3a3e", ceil: "#cfc6b0", pole: "#c9c9c9", skinT: 0, amb: 0.07 },
  harsh: { lamp: "#f4fff8", glow: "gGlowHarsh", seat: "#3a7a92", seatTop: "#4b8ea6", wall: "#bcd2c6", wallUp: "#a8c0b2", floor: "#4b5652", ceil: "#e2f2e8", pole: "#e1ece6", skinT: 1, amb: 0.07 },
};
const HAIR = ["#161110", "#3a2a1c", "#5a4630", "#272727", "#8c8070", "#1d1a19"];
const COAT = ["#2a3442", "#4a2a2a", "#2e3b2e", "#3b3b46", "#5a4a3a", "#1f2a3a", "#42302a"];
const SKIN = ["#e0b9a0", "#d2a68a", "#c89478", "#e6c4ae"];

function lampLevel(t, tDie) {
  if (tDie == null) return 1;
  const left = tDie - t;
  if (left > 0.95) return 1;
  if (left <= 0) return 0;
  const k = 1 - left / 0.95;
  if (k < 0.7) {
    const fr = Math.floor(t * FPS);
    const blink = (fr + Math.floor(tDie * 10)) % 4;
    return blink === 0 ? 0.04 : blink === 1 ? 0.45 : 1;
  }
  return Math.max(0, (1 - (k - 0.7) / 0.3) * 0.3);
}

function aisleScene(t, phase) {
  // phase: 1 = gase se prvi put, 2 = upaljeno (svi sjede), 3 = gase se drugi put
  const pal = phase === 1 ? PAL.warm : PAL.harsh;
  let camZ = 0, lamp = [], stare = phase !== 1, moving = phase === 1;
  if (phase === 1) {
    camZ = 0.35 * sm(pr(t, TL.aisle1, TL.doors));
    for (let i = 0; i < 7; i++) lamp[i] = lampLevel(t, DIE1[i]);
  } else if (phase === 2) {
    camZ = 1.1 * sm(pr(t, TL.slam, TL.drvBack));
    const d = t - TL.slam;
    const st = d < 0.07 ? 1.1 : d < 0.16 ? 0.0 : d < 0.22 ? 0.7 : d < 0.28 ? 0.15 : 1;
    for (let i = 0; i < 7; i++) lamp[i] = st;
  } else {
    camZ = 1.1 + 0.15 * sm(pr(t, TL.aisle2, TL.drvGone));
    for (let i = 0; i < 7; i++) lamp[i] = lampLevel(t, DIE2[i]);
  }
  const B = (i) => cl(pal.amb + 0.75 * (lamp[i] ?? 0) + 0.18 * ((lamp[i - 1] ?? 0) + (lamp[i + 1] ?? 0)) * 0.5, 0, 1.08);
  const P = (X, Y, Z) => { const z = Math.max(0.35, Z - camZ); return [VX + (X * F) / z, VY + (Y * F) / z]; };
  const S = (Z) => F / Math.max(0.35, Z - camZ);
  const poly = (pts, fill, ex = "") => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (xs.some((v) => !Number.isFinite(v)) || ys.some((v) => !Number.isFinite(v))) return "";
    if (Math.max(...xs) - Math.min(...xs) < 1 || Math.max(...ys) - Math.min(...ys) < 1) return "";
    return `<polygon points="${pts.map((p) => f1(p[0]) + "," + f1(p[1])).join(" ")}" fill="${fill}"${ex}/>`;
  };
  const zn = (z) => Math.max(z, camZ + 0.4);
  const XW = 1.35, YF = 1.15, YC = -1.25, YWt = -0.82, YWb = 0.1;

  let s = `<rect width="${W}" height="${H}" fill="${DARK}"/>`;
  // vanjski svijet ispod svega; zidovi ga pokriju osim na prozorima
  s += `<g><rect width="${W}" height="${H}" fill="#06101f"/>`;
  const mt = moving ? (t - TL.aisle1) * 7 : 0;
  for (let i = 0; i < 90; i++) {
    const sg = i % 2 ? 1 : -1, lightP = i % 9 === 0;
    const X = sg * (1.7 + hs(i) * 3.2);
    let Y = lightP ? -1.6 + hs(i + 4) * 0.5 : -1.6 + hs(i + 1) * 3.2;
    if (!lightP) Y = -1.6 + ((((Y + 1.6) + t * 0.45 * (0.6 + hs(i + 2))) % 3.2) + 3.2) % 3.2;
    const Z = 1.0 + ((((hs(i + 7) * 16 + mt) % 16) + 16) % 16);
    const [x, y] = P(X, Y, Z + camZ);
    const sz = S(Z + camZ);
    const rr = lightP ? 0.22 * sz : 2;
    if (x + rr < 0 || x - rr > W || y + rr < 0 || y - rr > H) continue;
    if (lightP) s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(Math.min(80, 0.22 * sz))}" fill="#ffb35a" opacity="0.45"/>`;
    else s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(Math.max(1.3, 0.016 * sz))}" fill="#dfe8ff" opacity="0.6"/>`;
  }
  s += `</g>`;
  // stražnji zid
  const bw = B(6);
  const bwl = [P(-XW, YC, 10), P(XW, YC, 10), P(XW, YF, 10), P(-XW, YF, 10)];
  s += `<path d="M ${bwl.map((p) => f1(p[0]) + " " + f1(p[1])).join(" L ")} Z M ${[P(-1.15, YWt, 10), P(-1.15, YWb, 10), P(1.15, YWb, 10), P(1.15, YWt, 10)].map((p) => f1(p[0]) + " " + f1(p[1])).join(" L ")} Z" fill="${shade(pal.wall, bw * 0.8)}" fill-rule="evenodd"/>`;

  const drawRow = (k) => {
    const za = zn(ZE[k]), zb = ZE[k + 1];
    if (zb <= za) return "";
    const b = B(k);
    let r = "";
    r += poly([P(-XW, YC, za), P(XW, YC, za), P(XW, YC, zb), P(-XW, YC, zb)], shade(pal.ceil, b * 0.85));
    r += poly([P(-XW, YF, za), P(XW, YF, za), P(XW, YF, zb), P(-XW, YF, zb)], shade(pal.floor, b * 0.9));
    r += poly([P(-0.3, YF, za), P(0.3, YF, za), P(0.3, YF, zb), P(-0.3, YF, zb)], shade("#2c2b2e", b));
    for (const sg of [-1, 1]) {
      r += poly([P(sg * XW, YC, za), P(sg * XW, YC, zb), P(sg * XW, YWt, zb), P(sg * XW, YWt, za)], shade(pal.wallUp, b * 0.8));
      r += poly([P(sg * XW, YWb, za), P(sg * XW, YWb, zb), P(sg * XW, YF, zb), P(sg * XW, YF, za)], shade(pal.wall, b * 0.75));
      const zp = zn(ZE[k] - 0.14), zq = ZE[k] + 0.14;
      if (zq > zp) r += poly([P(sg * XW, YWt, zp), P(sg * XW, YWt, zq), P(sg * XW, YWb, zq), P(sg * XW, YWb, zp)], shade(pal.wallUp, b * 0.55));
      // rukohvat uz strop
      const [x1, y1] = P(sg * 0.5, -1.02, za), [x2, y2] = P(sg * 0.5, -1.02, zb);
      if (Math.hypot(x2 - x1, y2 - y1) > 1) r += `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${shade(pal.pole, b)}" stroke-width="${f1(Math.min(24, 0.03 * S(za)))}" stroke-linecap="round"/>`;
    }
    // lampa: tijelo, stožac i bljesak kad umire
    const lv = lamp[k] ?? 0, zl = ZR[k];
    if (zl - camZ > 0.5) {
      const lp = [P(-0.34, YC + 0.02, zl - 0.42), P(0.34, YC + 0.02, zl - 0.42), P(0.34, YC + 0.02, zl + 0.42), P(-0.34, YC + 0.02, zl + 0.42)];
      r += poly(lp, mixc("#120e0a", pal.lamp, Math.min(1, lv)));
      if (lv > 0.04) {
        const [cx, cy] = P(0, YC, zl), sz = S(zl);
        const gr = Math.min(520, 0.55 * sz * (0.35 + 0.65 * lv)), gy = Math.min(280, 0.28 * sz);
        if (gr > 2 && cx > -200 && cx < W + 200) r += `<ellipse cx="${f1(cx)}" cy="${f1(cy + 0.08 * sz)}" rx="${f1(gr)}" ry="${f1(gy)}" fill="${pal.lamp}" opacity="${(0.22 * lv).toFixed(3)}"/>`;
      }
    }
    // šipke
    if (k % 2 === 0 && k < 6) for (const sg of [-1, 1]) {
      const zz = ZR[k] - 0.45;
      if (zz - camZ < 0.5) continue;
      const [x1, y1] = P(sg * 0.42, YC, zz), [, y2] = P(sg * 0.42, YF, zz);
      if (Math.abs(y2 - y1) > 1) r += `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x1)}" y2="${f1(y2)}" stroke="${shade("#e6c24a", b * 0.9)}" stroke-width="${f1(Math.min(18, 0.035 * S(zz)))}"/>`;
    }
    return r;
  };
  const seatRow = (k) => {
    const zr = ZR[k];
    if (zr - camZ < 0.55) return "";
    const b = B(k);
    let r = "";
    const sides = k === 6 ? [[-1.3, 1.3]] : [[-1.28, -0.4], [0.4, 1.28]];
    for (const [xa, xb] of sides) {
      const zb = zr + 0.32, zc = zr - 0.12;
      r += poly([P(xa, 0.12, zb), P(xb, 0.12, zb), P(xb, YF, zb), P(xa, YF, zb)], shade(pal.seat, b * 0.85));
      r += poly([P(xa, 0.12, zb), P(xb, 0.12, zb), P(xb, 0.2, zb), P(xa, 0.2, zb)], shade(pal.seatTop, b));
    }
    // ljudi nestaju zajedno sa svjetlom: trepere, pa se ugase
    const people = PEOPLE_ALL;
    const gone = phase === 1 && k === 0 && t >= FLICK0;
    const pop = gone ? 0 : cl(((lamp[k] ?? 1) - 0.05) / 0.4);
    if (pop > 0.03) {
      const sink = (1 - pop) * 28;
      r += `<g opacity="${pop.toFixed(3)}" transform="translate(0 ${sink.toFixed(1)})">`;
      for (const p of people) if (p.k === k) r += person(p, zr + 0.12, b, pal, stare, P, S);
      r += `</g>`;
    }
    for (const [xa, xb] of sides) {
      const zb = zr + 0.32, zc = zr - 0.16;
      if (zc - camZ < 0.45) continue;
      r += poly([P(xa, 0.62, zb), P(xb, 0.62, zb), P(xb, 0.62, zc), P(xa, 0.62, zc)], shade(pal.seatTop, b * 0.95));
      r += poly([P(xa, 0.62, zc), P(xb, 0.62, zc), P(xb, 0.76, zc), P(xa, 0.76, zc)], shade(pal.seat, b * 0.7));
      r += poly([P(xa + 0.1, 0.76, zc + 0.1), P(xb - 0.1, 0.76, zc + 0.1), P(xb - 0.1, YF, zc + 0.15), P(xa + 0.1, YF, zc + 0.15)], shade("#111317", b));
    }
    return r;
  };
  for (let k = 6; k >= 0; k--) { s += drawRow(k); s += seatRow(k); }
  // pregrada ispred prvog reda
  for (const sg of [-1, 1]) {
    const z = 1.45;
    if (z - camZ > 0.4) s += poly([P(sg * 0.42, 0.18, z), P(sg * 1.32, 0.18, z), P(sg * 1.32, YF, z), P(sg * 0.42, YF, z)], shade(pal.wall, B(0) * 0.6));
  }
  // zadnje svjetlo iznad njega
  if (phase === 1 && t > DIE1[1]) s += `<ellipse cx="540" cy="-60" rx="700" ry="420" fill="url(#gGlowWarm)" opacity="${(0.15 + 0.4 * (lamp[0] ?? 0)).toFixed(3)}"/>`;
  if (phase !== 1) s += `<ellipse cx="540" cy="-80" rx="800" ry="460" fill="url(#gGlowHarsh)" opacity="${(0.3 * (lamp[0] ?? 0)).toFixed(3)}"/>`;
  // niz žarulja u prvom planu: na telefonu se vidi kako se gase jedna po jedna
  s += `<rect x="0" y="0" width="1080" height="188" fill="#100e0c"/>`;
  for (let i = 0; i < 6; i++) {
    const idx = 6 - i;
    const lv = Math.min(1, lamp[idx] ?? 0);
    const x = 110 + i * 155;
    const col = mixc("#1a120c", pal.lamp, lv);
    s += `<rect x="${x - 34}" y="28" width="68" height="16" rx="4" fill="#2a241c"/>`;
    s += `<rect x="${x - 52}" y="44" width="104" height="42" rx="10" fill="${col}"/>`;
    if (lv > 0.05) {
      s += `<ellipse cx="${x}" cy="150" rx="${f1(46 + 70 * lv)}" ry="${f1(120 * lv)}" fill="${pal.lamp}" opacity="${(0.28 * lv).toFixed(3)}"/>`;
      s += `<rect x="${x - 36}" y="52" width="72" height="22" rx="6" fill="#fff" opacity="${(0.35 + 0.5 * lv).toFixed(3)}"/>`;
    } else {
      s += `<rect x="${x - 52}" y="44" width="104" height="42" rx="10" fill="#ff3b3b" opacity="0.18"/>`;
    }
  }
  let dead = 0;
  for (let i = 1; i <= 6; i++) if ((lamp[i] ?? 1) < 0.12) dead++;
  if (phase !== 2 && dead) {
    s += `<ellipse cx="540" cy="780" rx="${f1(280 + dead * 160)}" ry="${f1(180 + dead * 130)}" fill="#000" opacity="${(0.18 + dead * 0.07).toFixed(3)}"/>`;
  }
  let sx = 0, sy = 0;
  const deaths = phase === 1 ? DIE1 : phase === 3 ? DIE2 : [];
  for (const d of deaths) {
    if (d == null) continue;
    const age = t - d;
    if (age >= 0 && age < 0.14) {
      const kk = 1 - age / 0.14;
      sx += Math.sin(d * 17) * 16 * kk;
      sy += 7 * kk;
    }
  }
  return `<g transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)})">${s}</g>`;
}

function makePeople(all) {
  const out = [];
  const xs = [-1.06, -0.62, 0.62, 1.06];
  for (let k = 0; k < 7; k++) {
    const row = k === 6 ? [-0.95, -0.32, 0.32, 0.95] : xs;
    row.forEach((X, j) => {
      const id = k * 10 + j;
      const keep = all || hs(id * 2.3) > 0.62;
      if (!keep) return;
      out.push({ k, X, hair: HAIR[Math.floor(hs(id + 1) * HAIR.length)], coat: COAT[Math.floor(hs(id + 2) * COAT.length)], skin: SKIN[Math.floor(hs(id + 3) * SKIN.length)], hat: hs(id + 4) > 0.75, tilt: (hs(id + 5) - 0.5) * 0.06, id });
    });
  }
  return out;
}
const PEOPLE1 = makePeople(false);
const PEOPLE_ALL = makePeople(true);

function person(p, Z, b, pal, stare, P, S) {
  const [hx, hy0] = P(p.X, -0.1, Z);
  const s = S(Z);
  const hy = hy0 + (stare ? 0 : 0.03 * s);
  // resvg panics on an ellipse that sits entirely outside the frame
  const vis = (cx, cy, rx, ry) => cx + rx > 0 && cx - rx < W && cy + ry > 0 && cy - ry < H;
  if (hx + 0.3 * s < 0 || hx - 0.3 * s > W || hy + 0.9 * s < 0 || hy - 0.2 * s > H) return "";
  const hr = 0.105 * s, hry = 0.13 * s;
  const skin = shade(pal.skinT ? mixc(p.skin, "#c9d8cc", 0.55) : p.skin, b);
  const coat = shade(p.coat, b * 0.9), hair = shade(p.hair, b);
  let r = "";
  r += `<path d="M ${f1(hx - 0.06 * s)} ${f1(hy + 0.08 * s)} L ${f1(hx - 0.06 * s)} ${f1(hy + 0.17 * s)} C ${f1(hx - 0.2 * s)} ${f1(hy + 0.18 * s)} ${f1(hx - 0.25 * s)} ${f1(hy + 0.24 * s)} ${f1(hx - 0.26 * s)} ${f1(hy + 0.36 * s)} L ${f1(hx - 0.27 * s)} ${f1(hy + 0.9 * s)} L ${f1(hx + 0.27 * s)} ${f1(hy + 0.9 * s)} L ${f1(hx + 0.26 * s)} ${f1(hy + 0.36 * s)} C ${f1(hx + 0.25 * s)} ${f1(hy + 0.24 * s)} ${f1(hx + 0.2 * s)} ${f1(hy + 0.18 * s)} ${f1(hx + 0.06 * s)} ${f1(hy + 0.17 * s)} L ${f1(hx + 0.06 * s)} ${f1(hy + 0.08 * s)} Z" fill="${coat}"/>`;
  r += `<path d="M ${f1(hx - 0.07 * s)} ${f1(hy + 0.17 * s)} L ${f1(hx)} ${f1(hy + 0.27 * s)} L ${f1(hx + 0.07 * s)} ${f1(hy + 0.17 * s)} Z" fill="${shade("#101014", b)}"/>`;
  r += `<ellipse cx="${f1(hx)}" cy="${f1(hy)}" rx="${f1(hr)}" ry="${f1(hry)}" fill="${skin}"/>`;
  r += `<ellipse cx="${f1(hx)}" cy="${f1(hy + 0.06 * s)}" rx="${f1(hr * 0.9)}" ry="${f1(hry * 0.5)}" fill="#000" opacity="0.14"/>`;
  if (p.hat) {
    r += `<path d="M ${f1(hx - hr * 1.08)} ${f1(hy - hry * 0.25)} C ${f1(hx - hr * 1.1)} ${f1(hy - hry * 1.5)} ${f1(hx + hr * 1.1)} ${f1(hy - hry * 1.5)} ${f1(hx + hr * 1.08)} ${f1(hy - hry * 0.25)} Z" fill="${coat}"/>`;
    r += `<rect x="${f1(hx - hr * 1.1)}" y="${f1(hy - hry * 0.42)}" width="${f1(hr * 2.2)}" height="${f1(hry * 0.24)}" rx="${f1(hry * 0.1)}" fill="${shade("#1a1a1f", b)}"/>`;
  } else {
    r += `<path d="M ${f1(hx - hr * 1.06)} ${f1(hy + hry * 0.05)} C ${f1(hx - hr * 1.12)} ${f1(hy - hry * 1.3)} ${f1(hx + hr * 1.12)} ${f1(hy - hry * 1.3)} ${f1(hx + hr * 1.06)} ${f1(hy + hry * 0.05)} C ${f1(hx + hr * 0.8)} ${f1(hy - hry * 0.5)} ${f1(hx - hr * 0.8)} ${f1(hy - hry * 0.5)} ${f1(hx - hr * 1.06)} ${f1(hy + hry * 0.05)} Z" fill="${hair}"/>`;
  }
  if (stare) {
    for (const sg of [-1, 1]) {
      const ex = hx + sg * 0.38 * hr, ey = hy - 0.05 * hry;
      r += `<ellipse cx="${f1(ex)}" cy="${f1(ey - 0.04 * hr)}" rx="${f1(0.3 * hr)}" ry="${f1(0.2 * hr)}" fill="#000" opacity="0.35"/>`;
      r += `<ellipse cx="${f1(ex)}" cy="${f1(ey)}" rx="${f1(0.2 * hr)}" ry="${f1(0.12 * hr)}" fill="#f2f6f1"/>`;
      r += `<circle cx="${f1(ex)}" cy="${f1(ey)}" r="${f1(Math.max(0.6, 0.075 * hr))}" fill="#050505"/>`;
    }
    r += `<rect x="${f1(hx - 0.14 * hr)}" y="${f1(hy + 0.5 * hry)}" width="${f1(0.28 * hr)}" height="${f1(Math.max(0.8, 0.03 * hr))}" fill="#3a2a2a"/>`;
    // mobitel, ekranom prema tebi
    const pw = 0.13 * s, ph = 0.22 * s, px = hx - pw / 2, py = hy + 0.33 * s;
    if (vis(hx, py + ph / 2, pw * 1.6, ph * 1.1)) r += `<ellipse cx="${f1(hx)}" cy="${f1(py + ph / 2)}" rx="${f1(pw * 1.6)}" ry="${f1(ph * 1.1)}" fill="#ffffff" opacity="0.16"/>`;
    r += `<rect x="${f1(px - 0.02 * s)}" y="${f1(py + ph * 0.75)}" width="${f1(pw + 0.04 * s)}" height="${f1(0.07 * s)}" rx="${f1(0.03 * s)}" fill="${skin}"/>`;
    r += `<rect x="${f1(px)}" y="${f1(py)}" width="${f1(pw)}" height="${f1(ph)}" rx="${f1(0.016 * s)}" fill="#0a0a0c" stroke="#26282e" stroke-width="${f1(Math.max(0.6, 0.006 * s))}"/>`;
    if (s > 230) {
      r += T(hx, py + ph * 0.42, "NE", 0.034 * s, { w: 900, fam: FK });
      r += T(hx, py + ph * 0.58, "IZLAZI", 0.026 * s, { w: 900, fam: FK });
      r += `<rect x="${f1(hx - 0.02 * s)}" y="${f1(py + ph * 0.66)}" width="${f1(0.04 * s)}" height="${f1(0.004 * s)}" fill="#ff3b3b"/>`;
    } else {
      r += `<rect x="${f1(hx - pw * 0.3)}" y="${f1(py + ph * 0.36)}" width="${f1(pw * 0.6)}" height="${f1(ph * 0.08)}" fill="#fff"/>`;
      r += `<rect x="${f1(hx - pw * 0.36)}" y="${f1(py + ph * 0.52)}" width="${f1(pw * 0.72)}" height="${f1(ph * 0.06)}" fill="#fff" opacity="0.85"/>`;
    }
  } else {
    for (const sg of [-1, 1]) r += `<rect x="${f1(hx + sg * 0.38 * hr - 0.15 * hr)}" y="${f1(hy + 0.05 * hry)}" width="${f1(0.3 * hr)}" height="${f1(Math.max(0.8, 0.05 * hr))}" fill="#1a1212"/>`;
    r += `<ellipse cx="${f1(hx)}" cy="${f1(hy + 0.6 * hry)}" rx="${f1(hr * 0.8)}" ry="${f1(hry * 0.5)}" fill="#bcd2ff" opacity="0.12"/>`;
  }
  return r;
}

// ---------- vrata na stanici ----------
function doorsScene(t) {
  const lt = t - TL.doors;
  const stop = easeOut(lt / 1.4);
  const ox = (1 - stop) * 520;
  const jolt = t > TL.doorJolt && t < TL.doorJolt + 0.22 ? Math.sin(((t - TL.doorJolt) / 0.22) * Math.PI) * 12 : 0;
  let s = `<rect width="${W}" height="${H}" fill="#05070c"/>`;
  s += `<g clip-path="url(#cGlass)"><rect width="${W}" height="${H}" fill="url(#gWinOut)"/>`;
  s += `<g transform="translate(${f1(ox)} 0)">`;
  s += `<rect x="-600" y="1310" width="2400" height="700" fill="url(#gSnowGround)"/>`;
  s += `<rect x="200" y="880" width="400" height="16" fill="#0c1220"/><rect x="214" y="896" width="10" height="440" fill="#0c1220"/><rect x="576" y="896" width="10" height="440" fill="#0c1220"/>`;
  s += `<rect x="236" y="1180" width="330" height="22" rx="6" fill="#0c1220"/>`;
  s += `<rect x="300" y="700" width="8" height="640" fill="#0a0f1a"/><rect x="262" y="660" width="84" height="84" rx="12" fill="#1f5fa8"/>`;
  s += `<rect x="281" y="680" width="46" height="30" rx="6" fill="none" stroke="#fff" stroke-width="5"/><circle cx="290" cy="720" r="5" fill="#fff"/><circle cx="318" cy="720" r="5" fill="#fff"/>`;
  s += `<rect x="740" y="440" width="16" height="920" fill="#080c14"/><rect x="700" y="430" width="110" height="26" rx="10" fill="#0c111b"/>`;
  s += `<polygon points="712,452 800,452 1060,1340 460,1340" fill="url(#gCone)" opacity="0.75"/>`;
  s += `<ellipse cx="756" cy="456" rx="220" ry="160" fill="url(#gStreet)" opacity="0.85"/>`;
  s += `<ellipse cx="760" cy="1340" rx="330" ry="60" fill="#ffcf8a" opacity="0.22"/>`;
  s += `</g>`;
  s += snowFlat(t, 110, 150, 400, 800, 1200, -30 * (1 - stop) - 30, 210, 77, 2, 6, 0.85);
  s += `</g>`;
  // krila vrata
  const leaf = (x, dx) => `<g transform="translate(${f1(dx)} 0)"><rect x="${x}" y="440" width="370" height="1140" rx="20" fill="none" stroke="#1d212b" stroke-width="34"/><rect x="${x + 2}" y="1046" width="366" height="26" fill="#1d212b"/></g>`;
  s += leaf(170, -jolt) + leaf(540, jolt);
  s += `<rect x="530" y="430" width="20" height="1160" fill="#06080c"/>`;
  s += `<rect x="170" y="1580" width="740" height="40" fill="#11141b"/><rect x="170" y="1620" width="740" height="12" fill="#c9a531" opacity="0.7"/><rect x="130" y="1632" width="820" height="300" fill="#0a0c11"/>`;
  s += `<rect x="130" y="380" width="820" height="60" fill="#0d1017"/>`;
  const led = t > TL.doorJolt - 0.1 && Math.floor((t - TL.doorJolt) * 4) % 2 === 0;
  s += `<circle cx="540" cy="410" r="12" fill="${led ? "#ff3030" : "#3a0a0a"}"/>`;
  if (led) s += `<ellipse cx="540" cy="410" rx="90" ry="60" fill="url(#gRed)" opacity="0.5"/>`;
  s += `<polygon points="200,1630 880,1630 1080,1920 0,1920" fill="#ffb45a" opacity="0.06"/>`;
  s += `<rect x="0" y="0" width="130" height="1920" fill="#07090e"/><rect x="950" y="0" width="130" height="1920" fill="#07090e"/>`;
  return s;
}

// ---------- retrovizor: šoferove oči ----------
function driverEyes(lt) {
  let s = `<rect x="-430" y="-150" width="860" height="300" fill="#0b0f0b"/>`;
  s += `<ellipse cx="0" cy="40" rx="560" ry="300" fill="url(#gDrvMirror)"/>`;
  for (const [y, w] of [[-120, 300], [-98, 260]]) s += `<path d="M ${-w} ${y} Q 0 ${y - 12} ${w} ${y}" stroke="#2c352b" stroke-width="4" fill="none" opacity="0.7"/>`;
  for (const sg of [-1, 1]) {
    const ex = sg * 175, ey = 10;
    s += `<path d="M ${ex - 120} ${ey - 52} Q ${ex} ${ey - 92} ${ex + 120} ${ey - 50}" stroke="#c7cbc0" stroke-width="20" fill="none" stroke-linecap="round" opacity="0.9"/>`;
    s += `<path d="M ${ex - 120} ${ey - 52} Q ${ex} ${ey - 92} ${ex + 120} ${ey - 50}" stroke="#7d8277" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="6 7"/>`;
    s += `<ellipse cx="${ex}" cy="${ey}" rx="118" ry="58" fill="#0f130e" opacity="0.8"/>`;
    s += `<path d="M ${ex - 92} ${ey} Q ${ex} ${ey - 46} ${ex + 92} ${ey} Q ${ex} ${ey + 34} ${ex - 92} ${ey} Z" fill="#d8dccd"/>`;
    s += `<circle cx="${ex + sg * -6}" cy="${ey - 3}" r="27" fill="#4b5246"/><circle cx="${ex + sg * -6}" cy="${ey - 3}" r="13" fill="#030403"/>`;
    s += `<circle cx="${ex + sg * -6 + 9}" cy="${ey - 12}" r="5" fill="#fff" opacity="0.9"/>`;
    s += `<path d="M ${ex - 92} ${ey} Q ${ex} ${ey - 46} ${ex + 92} ${ey}" stroke="#141812" stroke-width="7" fill="none"/>`;
    s += `<path d="M ${ex - 80} ${ey + 34} Q ${ex} ${ey + 56} ${ex + 80} ${ey + 30}" stroke="#2a3128" stroke-width="5" fill="none" opacity="0.8"/>`;
  }
  s += `<path d="M -20 -30 C -30 40 -40 100 -50 150 L 50 150 C 40 100 30 40 20 -30 Z" fill="#7d8577" opacity="0.6"/>`;
  return s;
}
function mirrorScene(t) {
  const lt = t - TL.mirror;
  const z = 1 + 0.32 * sm(lt / (TL.alone - TL.mirror));
  let s = `<rect width="${W}" height="${H}" fill="#03050a"/>`;
  s += `<ellipse cx="160" cy="1100" rx="420" ry="360" fill="url(#gStreet)" opacity="0.4"/>`;
  s += snowFlat(t, 50, 0, 300, 1080, 1300, 0, 18, 91, 3, 7, 0.35);
  s += `<path d="M 0 1560 C 300 1480 780 1480 1080 1560 L 1080 1920 L 0 1920 Z" fill="#07090d"/>`;
  for (const [x, c] of [[300, "#3dff9a"], [360, "#ffb03b"], [760, "#3dff9a"]]) s += `<circle cx="${x}" cy="1640" r="7" fill="${c}" opacity="0.8"/><ellipse cx="${x}" cy="1640" rx="40" ry="26" fill="url(#gGreenDash)" opacity="0.4"/>`;
  s += `<path d="M 540 1600 L 1000 1180" stroke="#0b0d12" stroke-width="22" stroke-linecap="round"/>`;
  s += `<g transform="translate(540 760) scale(${z.toFixed(4)})">`;
  s += `<rect x="-14" y="-800" width="28" height="660" fill="#0e1015"/>`;
  s += `<rect x="-452" y="-172" width="904" height="344" rx="60" fill="#0c0e13" stroke="#1d2029" stroke-width="4"/>`;
  s += `<g clip-path="url(#cMirror)">${driverEyes(lt)}<rect x="-430" y="-150" width="860" height="300" fill="url(#gGlass)"/></g>`;
  s += `</g>`;
  return s;
}

// ---------- šofer ----------
function drvPhone(op = 1) {
  return `<g opacity="${op}"><ellipse cx="0" cy="0" rx="200" ry="260" fill="url(#gWhite)" opacity="0.22"/>
  <rect x="-80" y="-145" width="160" height="290" rx="26" fill="#0b0b0e" stroke="#2a2c33" stroke-width="5"/>
  <g clip-path="url(#cDrvPhone)"><rect x="-70" y="-135" width="140" height="270" fill="#000"/>
  <path d="M 0 -92 L 12 -72 L -12 -72 Z" fill="none" stroke="#ff3b3b" stroke-width="3"/>
  ${T(0, -16, "NE", 40, { w: 900, fam: FK })}${T(0, 22, "IZLAZI", 30, { w: 900, fam: FK })}
  <rect x="-30" y="36" width="60" height="4" fill="#ff3b3b"/></g></g>`;
}
function driverBackScene(t) {
  const lt = t - TL.drvBack;
  const u = sm(pr(t, TL.drvBack + 0.6, TL.drvFace));
  const z = 1 + 0.05 * sm(lt / 1.5);
  let s = `<rect width="${W}" height="${H}" fill="#020306"/>`;
  s += `<g transform="translate(540 960) scale(${z.toFixed(4)}) translate(-540 -960)">`;
  s += `<rect x="0" y="300" width="1080" height="700" fill="#050a14"/>`;
  s += snowFlat(t, 40, 0, 300, 1080, 700, 0, 30, 61, 2, 5, 0.5);
  s += `<rect x="0" y="260" width="1080" height="50" fill="#a8c0b2"/><rect x="0" y="0" width="1080" height="260" fill="#cfe0d6"/>`;
  s += `<ellipse cx="540" cy="80" rx="900" ry="380" fill="url(#gGlowHarsh)" opacity="0.6"/>`;
  s += `<path d="M 60 1000 L 1020 1000 L 1080 1920 L 0 1920 Z" fill="#1b2422"/>`;
  s += `<ellipse cx="330" cy="1180" rx="260" ry="90" fill="none" stroke="#0c0f10" stroke-width="38"/>`;
  // sjedalo
  s += `<path d="M 330 1920 L 310 900 C 310 820 380 780 560 780 C 740 780 810 820 810 900 L 790 1920 Z" fill="#2e3a3a"/>`;
  // ramena
  s += `<path d="M 300 1020 C 330 900 430 860 560 860 C 690 860 790 900 820 1020 L 840 1200 L 280 1200 Z" fill="#1a2233"/>`;
  s += `<path d="M 500 860 L 560 930 L 620 860 Z" fill="#d6ded8"/>`;
  // glava odostraga, polako se okreće udesno
  const hx = 560 + 14 * u, hy = 700;
  s += `<path d="M ${hx - 60} ${hy + 80} L ${hx - 66} ${hy + 190} L ${hx + 66} ${hy + 190} L ${hx + 60} ${hy + 80} Z" fill="#8a8678"/>`;
  for (const y of [hy + 130, hy + 150]) s += `<path d="M ${hx - 50} ${y} Q ${hx} ${y + 8} ${hx + 50} ${y}" stroke="#6e6a5e" stroke-width="4" fill="none"/>`;
  const earL = hx - 136 + u * 26, earR = hx + 136 - u * 40;
  s += `<ellipse cx="${f1(earL)}" cy="${hy + 20}" rx="${f1(24 - u * 8)}" ry="40" fill="#8f8a7c"/>`;
  s += `<ellipse cx="${f1(earR)}" cy="${hy + 20}" rx="${f1(24 + u * 4)}" ry="40" fill="#8f8a7c"/>`;
  s += `<ellipse cx="${hx}" cy="${hy}" rx="134" ry="164" fill="#a5a192"/>`;
  s += `<ellipse cx="${hx - 30}" cy="${hy - 90}" rx="70" ry="50" fill="#d6d6cc" opacity="0.5"/>`;
  s += `<path d="M ${hx - 136} ${hy - 10} C ${hx - 140} ${hy + 90} ${hx - 70} ${hy + 160} ${hx} ${hy + 164} C ${hx + 70} ${hy + 160} ${hx + 140} ${hy + 90} ${hx + 136} ${hy - 10} C ${hx + 100} ${hy + 40} ${hx - 100} ${hy + 40} ${hx - 136} ${hy - 10} Z" fill="#c9c9c0"/>`;
  for (let i = 0; i < 9; i++) { const x = hx - 110 + i * 27; s += `<path d="M ${x} ${hy + 30 + Math.abs(i - 4) * -6} l 6 40" stroke="#9e9e94" stroke-width="3" opacity="0.7"/>`; }
  if (u > 0.05) s += `<path d="M ${f1(hx + 128)} ${hy - 20} C ${f1(hx + 140 + 34 * u)} ${hy} ${f1(hx + 140 + 40 * u)} ${hy + 30} ${f1(hx + 128)} ${hy + 50}" fill="#a5a192"/>`;
  s += `</g>`;
  return s;
}
function driverFaceScene(t, gone) {
  const lt = t - TL.drvFace;
  const z = gone ? 1.08 : 1 + 0.08 * sm(lt / (TL.aisle2 - TL.drvFace));
  let lv = 1;
  if (gone) {
    const d = t - TL.drvGone;
    if (t >= DRV_OFF) lv = 0;
    else if (d > 0.35) lv = hs(Math.round(t * FPS) * 2.1) > 0.5 ? 0.9 : 0.06;
  }
  let s = `<rect width="${W}" height="${H}" fill="#010203"/>`;
  if (lv <= 0) {
    if (gone && t < DRV_OFF + 0.25) s += `<g transform="translate(830 1060) scale(1.6)">${drvPhone(((DRV_OFF + 0.25 - t) / 0.25).toFixed(2))}</g>`;
    return s;
  }
  const speak = t > ON[13] && t < ON[13] + SPEECH[13].len ? Math.abs(Math.sin((t - ON[13]) * 11)) : 0;
  s += `<g opacity="${lv}"><g transform="translate(540 960) scale(${z.toFixed(4)}) translate(-540 -960)">`;
  s += `<rect x="0" y="0" width="1080" height="420" fill="#c9dbd0"/><rect x="0" y="420" width="1080" height="900" fill="#060b12"/>`;
  s += snowFlat(t, 40, 0, 420, 1080, 900, 0, 26, 133, 2, 5, 0.45);
  s += `<ellipse cx="540" cy="120" rx="900" ry="420" fill="url(#gGlowHarsh)" opacity="0.7"/>`;
  s += `<path d="M 120 1920 L 150 1300 C 180 1160 330 1110 520 1100 C 720 1110 880 1160 920 1300 L 960 1920 Z" fill="#141c2c"/>`;
  s += `<path d="M 400 1110 L 520 1290 L 640 1110 Z" fill="#d4ddd8"/><path d="M 505 1160 L 535 1160 L 560 1420 L 520 1460 L 485 1420 Z" fill="#1d2a3e"/>`;
  s += `<path d="M 330 1130 L 470 1340 L 400 1120 Z M 720 1130 L 580 1340 L 650 1120 Z" fill="#0f1522"/>`;
  s += `<rect x="690" y="1250" width="80" height="44" rx="6" fill="#b7a55a" opacity="0.8"/>`;
  s += `<rect x="455" y="990" width="140" height="150" fill="#7d7b6c"/>`;
  s += `<ellipse cx="520" cy="820" rx="200" ry="250" fill="url(#gDrvFace)"/>`;
  s += `<path d="M 322 760 C 300 600 380 540 430 560 C 400 600 360 680 350 800 Z M 718 760 C 740 600 670 540 620 560 C 650 600 690 680 696 800 Z" fill="#c6c7bf"/>`;
  s += `<ellipse cx="318" cy="830" rx="28" ry="54" fill="#77756a"/><ellipse cx="722" cy="830" rx="22" ry="50" fill="#6a685e"/>`;
  for (const [y, w] of [[640, 120], [668, 140], [696, 110]]) s += `<path d="M ${520 - w} ${y} Q 520 ${y - 16} ${520 + w} ${y}" stroke="#6f6e62" stroke-width="4" fill="none" opacity="0.7"/>`;
  for (const sg of [-1, 1]) {
    const ex = 520 + sg * 88 - 8, ey = 790;
    s += `<ellipse cx="${ex}" cy="${ey}" rx="70" ry="46" fill="#1b1d18" opacity="0.85"/>`;
    s += `<path d="M ${ex - 64} ${ey - 52} Q ${ex} ${ey - 80} ${ex + 64} ${ey - 50}" stroke="#d8d9d0" stroke-width="16" fill="none" stroke-linecap="round"/>`;
    s += `<path d="M ${ex - 44} ${ey} Q ${ex} ${ey - 24} ${ex + 44} ${ey} Q ${ex} ${ey + 16} ${ex - 44} ${ey} Z" fill="#cfd2c4"/>`;
    s += `<circle cx="${ex}" cy="${ey - 2}" r="13" fill="#3f453b"/><circle cx="${ex}" cy="${ey - 2}" r="6" fill="#020202"/>`;
    s += `<circle cx="${ex + 5}" cy="${ey - 7}" r="2.6" fill="#fff"/>`;
  }
  s += `<path d="M 512 800 C 500 860 488 900 478 930 C 500 948 540 948 556 932" stroke="#4d4c42" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M 430 910 C 420 960 430 1000 450 1020 M 610 910 C 624 960 616 1000 598 1020" stroke="#5a594e" stroke-width="5" fill="none" opacity="0.8"/>`;
  s += `<ellipse cx="520" cy="1012" rx="${f1(46 - speak * 6)}" ry="${f1(4 + speak * 10)}" fill="#1d1414"/>`;
  s += `<path d="M 380 1040 C 440 1080 600 1080 660 1040" stroke="#3b3a32" stroke-width="5" fill="none" opacity="0.6"/>`;
  // ruka s mobitelom
  s += `<path d="M 1010 1920 L 960 1380 C 950 1320 900 1300 860 1310 L 790 1400 L 860 1920 Z" fill="#141c2c"/>`;
  s += `<g transform="translate(830 1060) scale(1.6) rotate(4)">${drvPhone()}</g>`;
  s += `<path d="M 742 1250 C 740 1300 760 1350 820 1362 C 880 1370 930 1340 936 1290 L 920 1262 C 880 1290 800 1290 760 1240 Z" fill="#8f8b7c"/>`;
  for (const y of [1180, 1225]) s += `<ellipse cx="948" cy="${y}" rx="22" ry="30" fill="#858173"/>`;
  s += `<ellipse cx="716" cy="1210" rx="20" ry="34" fill="#858173" transform="rotate(10 716 1210)"/>`;
  s += `</g></g>`;
  return s;
}

// ---------- dečko izbliza ----------
function boyFaceScene(t) {
  const lt = t - TL.face;
  const z = 1 + 0.1 * sm(lt / (TL.card - TL.face));
  const off = t > TL.phoneOff ? 0 : 1;
  let s = `<rect width="${W}" height="${H}" fill="#020306"/>`;
  if (!off) return s;
  s += `<g transform="translate(540 1050) scale(${z.toFixed(4)}) translate(-540 -1050)">`;
  s += `<rect x="-100" y="200" width="760" height="900" fill="#06101f"/>`;
  s += `<ellipse cx="120" cy="420" rx="260" ry="200" fill="url(#gStreet)" opacity="0.35"/>`;
  s += snowFlat(t, 50, -100, 200, 760, 900, -10, 60, 151, 2, 6, 0.6);
  s += `<rect x="-100" y="1100" width="1300" height="900" fill="#05070c"/><rect x="660" y="160" width="40" height="960" fill="#0a0d14"/>`;
  s += `<rect x="-100" y="1090" width="800" height="40" fill="#0d111a"/>`;
  // tijelo
  s += `<path d="M 120 1920 L 160 1500 C 200 1380 330 1340 540 1340 C 750 1340 880 1380 920 1500 L 960 1920 Z" fill="#11141c"/>`;
  s += `<path d="M 300 1380 C 320 1300 420 1280 540 1290 C 660 1280 760 1300 780 1380 C 700 1350 380 1350 300 1380 Z" fill="#1a1e2a"/>`;
  s += `<rect x="470" y="1220" width="140" height="150" fill="#3b3640"/>`;
  // glava
  s += `<path d="M 540 760 C 700 760 780 880 780 1030 C 780 1190 680 1300 540 1300 C 400 1300 300 1190 300 1030 C 300 880 380 760 540 760 Z" fill="url(#gBoyFace)"/>`;
  s += `<ellipse cx="300" cy="1050" rx="26" ry="50" fill="#2a2228"/><ellipse cx="780" cy="1050" rx="26" ry="50" fill="#3a3340"/>`;
  s += `<path d="M 290 1010 C 260 840 360 720 540 720 C 720 720 820 840 790 1010 C 770 930 740 880 700 860 C 640 900 560 880 520 850 C 470 880 420 900 380 880 C 340 910 310 950 290 1010 Z" fill="#08070a"/>`;
  // oči gledaju prema vratima (desno)
  const blink = Math.abs(t - 59.0) < 0.07;
  for (const sg of [-1, 1]) {
    const ex = 540 + sg * 105, ey = 1030;
    s += `<path d="M ${ex - 62} ${ey - 46} Q ${ex} ${ey - 64} ${ex + 62} ${ey - 42}" stroke="#0a0809" stroke-width="12" fill="none" stroke-linecap="round"/>`;
    if (blink) s += `<path d="M ${ex - 44} ${ey} Q ${ex} ${ey + 10} ${ex + 44} ${ey}" stroke="#0e0b0d" stroke-width="5" fill="none"/>`;
    else {
      s += `<path d="M ${ex - 46} ${ey} Q ${ex} ${ey - 30} ${ex + 46} ${ey} Q ${ex} ${ey + 22} ${ex - 46} ${ey} Z" fill="#c3cbe0"/>`;
      s += `<circle cx="${ex + 22}" cy="${ey - 2}" r="16" fill="#2a2420"/><circle cx="${ex + 22}" cy="${ey - 2}" r="7" fill="#020202"/>`;
      s += `<circle cx="${ex + 26}" cy="${ey + 4}" r="3" fill="#e8f0ff"/>`;
      s += `<path d="M ${ex - 46} ${ey} Q ${ex} ${ey - 30} ${ex + 46} ${ey}" stroke="#0e0b0d" stroke-width="5" fill="none"/>`;
    }
  }
  s += `<path d="M 548 1050 C 556 1100 566 1130 572 1150 C 556 1166 524 1166 510 1156" stroke="#2a2430" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M 492 1214 Q 540 1206 588 1214" stroke="#2c2028" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  s += `<ellipse cx="540" cy="1260" rx="200" ry="70" fill="url(#gPhoneLight)" opacity="0.25"/>`;
  s += breath(t, 545, 1230, 2.4, 0.4, 60, -90, 1.5);
  s += `</g>`;
  s += `<ellipse cx="540" cy="2050" rx="760" ry="500" fill="url(#gPhoneLight)" opacity="0.3"/>`;
  return s;
}

// ---------- završni ekran ----------
function iconSeat(c) {
  return `<rect x="-38" y="-58" width="26" height="74" rx="10" fill="${c}"/><rect x="-38" y="6" width="80" height="22" rx="9" fill="${c}"/><path d="M -28 28 L -28 56 M 32 28 L 32 56" stroke="${c}" stroke-width="10" stroke-linecap="round"/>`;
}
function iconExit(c) {
  return `<path d="M 6 -54 L -40 -54 L -40 54 L 6 54" stroke="${c}" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M -10 0 L 52 0 M 30 -22 L 52 0 L 30 22" stroke="${c}" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function card(t, tIn, y, label, sub, col, icon, hi) {
  const k = cl((t - tIn) / 0.35);
  if (k <= 0) return "";
  const sc = 0.82 + 0.18 * back(k);
  let s = `<g transform="translate(540 ${y}) scale(${sc.toFixed(4)})" opacity="${cl(k * 2).toFixed(3)}">`;
  s += `<rect x="-420" y="-128" width="840" height="256" rx="44" fill="${col}" opacity="${(0.2 + 0.35 * hi).toFixed(3)}" filter="url(#fBlur24)"/>`;
  s += `<rect x="-410" y="-118" width="820" height="236" rx="40" fill="#0c101b" stroke="${col}" stroke-width="${f1(4 + 3 * hi)}"/>`;
  s += `<circle cx="-280" cy="0" r="82" fill="${col}" opacity="0.18"/><circle cx="-280" cy="0" r="82" fill="none" stroke="${col}" stroke-width="4"/>`;
  s += `<g transform="translate(-280 0)">${icon(col)}</g>`;
  s += T(-160, 18, label, 92, { anchor: "start", w: 900, fam: FK });
  s += T(-158, 70, sub, 34, { anchor: "start", w: 400, fill: "#aab1c2" });
  s += `</g>`;
  return s;
}
function endCard(t) {
  const lt = t - TL.card;
  let s = `<rect width="${W}" height="${H}" fill="#030409"/>`;
  s += `<ellipse cx="540" cy="900" rx="900" ry="900" fill="url(#gIndigo)" opacity="0.25"/>`;
  s += snowFlat(t, 80, 0, 0, 1080, 1920, -20, 70, 201, 2, 5, 0.45);
  const a = cl(lt / 0.4);
  s += `<g opacity="${a.toFixed(3)}">`;
  s += T(540, 400, "NOĆ 1  ·  LINIJA 7", 34, { w: 700, fill: "#ff4d4d", ls: 6 });
  s += T(540, 520, "ŠTO BI TI?", 104, { w: 900, fam: FK });
  s += `</g>`;
  const ph = Math.floor(Math.max(0, t - 68.0) / 0.7) % 2;
  const hiA = t < 68.0 ? 0.6 : ph === 0 ? 1 : 0.15, hiB = t < 68.0 ? 0.6 : ph === 1 ? 1 : 0.15;
  s += card(t, ON[18] - 0.05, 730, "OSTAJEŠ", "poslušaš upozorenje", "#3d8bff", iconSeat, hiA);
  s += card(t, ON[18] + 0.75, 1010, "IZLAZIŠ", "izađeš na stanici", "#ff3b3b", iconExit, hiB);
  const c = cl((t - (ON[18] + 1.5)) / 0.4);
  s += `<g opacity="${c.toFixed(3)}">${T(540, 1222, "Napiši odgovor u komentar", 42, { w: 700, fill: "#e6e9f2" })}`;
  s += `<path d="M 540 1250 L 540 1286 M 524 1272 L 540 1288 L 556 1272" stroke="#e6e9f2" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const d = cl((t - (ON[18] + 1.9)) / 0.4);
  const pulse = t > ON[18] + 3.0 ? 1 + 0.045 * Math.sin((t - ON[18] - 3.0) * 6.5) : 1;
  s += `<g opacity="${d.toFixed(3)}" transform="translate(0 ${f1((1 - easeOut(d)) * 40)})">`;
  s += `<rect x="150" y="1320" width="220" height="220" rx="46" fill="#fff"/><image href="${LOGO_FULL}" x="160" y="1330" width="200" height="200"/>`;
  s += T(400, 1408, "mojput.com", 74, { anchor: "start", w: 900, fam: FK });
  s += `<g transform="translate(626 1484) scale(${pulse.toFixed(4)})"><rect x="-226" y="-44" width="452" height="88" rx="44" fill="#ff2e3a"/>`;
  s += `<rect x="-226" y="-44" width="452" height="88" rx="44" fill="#ff2e3a" opacity="0.5" filter="url(#fBlur12)"/>`;
  s += T(0, 16, "ZAPRATI ZA JOŠ", 44, { w: 900, fam: FK }) + `</g>`;
  s += `</g>`;
  return s;
}

// ---------- natpisi ----------
function wrap(str, n) {
  if (str.length <= n) return [str];
  const words = str.split(" ");
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    const cost = Math.max(a.length, b.length);
    if (!best || cost < best[0]) best = [cost, a, b];
  }
  return [best[1], best[2]];
}
function captions(t) {
  let s = "";
  for (const c of CAPS) {
    if (t < c.t0 || t >= c.t1) continue;
    const k = easeOut((t - c.t0) / 0.12);
    const lines = wrap(c.text, 26);
    const lh = 104;
    const y0 = 1500 - (lines.length - 1) * lh;
    s += `<g transform="translate(540 ${y0}) scale(${(0.92 + 0.08 * k).toFixed(4)})" opacity="${k.toFixed(3)}">`;
    lines.forEach((ln, i) => { s += T(0, i * lh, ln, 60, { w: 900, fam: FK, fill: c.driver ? "#ffe08a" : "#ffffff", stroke: "#000", sw: 10 }); });
    s += `</g>`;
  }
  return s;
}
function overlays(t) {
  let s = "";
  if (t < TL.card) s += `<g opacity="0.85">${T(64, 230, "NOĆ 1", 36, { anchor: "start", w: 900, fam: FK, ls: 4, stroke: "#000", sw: 8 })}<rect x="64" y="246" width="70" height="5" rx="2" fill="#ff3b3b"/></g>`;
  if (t < 3.6) {
    const k = easeOut((t - 0.3) / 0.5) * (1 - pr(t, 3.2, 3.6));
    s += `<g opacity="${k.toFixed(3)}">${T(540, 520, "HLADNA", 120, { w: 900, fam: FK, stroke: "#000", sw: 16, ls: 6 })}${T(540, 650, "ZIMSKA NOĆ", 120, { w: 900, fam: FK, stroke: "#000", sw: 16, ls: 6 })}`;
    s += T(540, 730, "zadnji autobus, linija 7", 44, { w: 400, fill: "#c9d4ea", stroke: "#000", sw: 8 }) + `</g>`;
  }
  if (t >= ON[17] && t < TL.card) {
    const k = easeOut((t - ON[17]) / 0.3);
    s += `<g opacity="${k.toFixed(3)}">${T(540, 400, "Bi li izašao iz autobusa,", 58, { w: 900, fam: FK, stroke: "#000", sw: 10 })}${T(540, 510, "ili bi poslušao", 58, { w: 900, fam: FK, stroke: "#000", sw: 10 })}${T(540, 620, "upozorenje?", 58, { w: 900, fam: FK, fill: "#ff4d4d", stroke: "#000", sw: 10 })}</g>`;
  }
  s += captions(t);
  return s;
}

export function frame(t) {
  let s;
  if (t < TL.phone) s = windowScene(t, "ride");
  else if (t < TL.aisle1) s = phoneScene(t);
  else if (t < TL.doors) s = aisleScene(t, 1);
  else if (t < TL.mirror) s = doorsScene(t);
  else if (t < TL.alone) s = mirrorScene(t);
  else if (t < TL.slam) s = windowScene(t, "alone");
  else if (t < TL.drvBack) s = aisleScene(t, 2);
  else if (t < TL.drvFace) s = driverBackScene(t);
  else if (t < TL.aisle2) s = driverFaceScene(t, false);
  else if (t < TL.drvGone) s = aisleScene(t, 3);
  else if (t < TL.face) s = driverFaceScene(t, true);
  else if (t < TL.card) s = boyFaceScene(t);
  else s = endCard(t);
  if (t < TL.card) s += `<rect width="${W}" height="${H}" fill="url(#gVig)"/>`;
  return s + overlays(t);
}
