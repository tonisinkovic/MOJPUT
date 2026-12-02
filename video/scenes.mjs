import {
  W, H, OUT, LINE, TEAL, TEAL_D, f, clamp, lerp, seg, sm, eio, eout, ein, ease, key,
  A, Ae, Ar, Ln, Th, Fl, rect, ik, groundShadow, nightSky, lamp, personFront, rocket, CHAR, SK, SK2, toLocal,
} from "./art.mjs";
import { personSide, dog, doghouse, fence, villa, cloud, shirtTee, moth, wallet, cup, phoneFrame } from "./props.mjs";

const NAVY = "#0F1B33";
const T = (txt, x, y, size, fill, o = {}) =>
  `<text x="${f(x)}" y="${f(y)}" font-family="Segoe UI" font-weight="${o.w || 700}" font-size="${size}" fill="${fill}" text-anchor="${o.anchor || "middle"}" ${o.op != null ? `opacity="${f(o.op)}"` : ""} ${o.ls ? `letter-spacing="${o.ls}"` : ""}>${txt}</text>`;

// =====================================================================
// S1  ulica  0.0 - 2.0
// =====================================================================
function streetBg() {
  let s = nightSky("s1sky", "#091431", "#1B3166", 1180);
  s += `<g fill="#0F1E44"><rect x="-20" y="960" width="210" height="260"/><rect x="200" y="1030" width="150" height="190"/><rect x="360" y="930" width="180" height="290"/><rect x="560" y="1010" width="140" height="210"/><rect x="710" y="900" width="190" height="320"/><rect x="910" y="990" width="190" height="230"/></g>`;
  s += rect(-20, 1180, W + 40, 90, "#192A53");
  s += rect(-20, 1270, W + 40, 670, "#101F42");
  s += rect(-20, 1266, W + 40, 8, "#22366A");
  s += `<g fill="#1B2D58"><rect x="90" y="1680" width="180" height="14" rx="7"/><rect x="450" y="1680" width="180" height="14" rx="7"/><rect x="810" y="1680" width="180" height="14" rx="7"/></g>`;
  return s;
}
function S1(t) {
  let s = streetBg();
  s += lamp(760, 1262, 800, -210, 1, 520);
  const step = seg(t, 0.0, 0.62);
  const lift = Math.sin(Math.PI * step) * 26;
  const land = Math.sin(Math.PI * seg(t, 0.5, 0.8)) * 5;
  const breathe = t > 0.8 ? Math.sin((t - 0.8) * 2.2) * 1.2 : 0;
  const blink = clamp(seg(t, 1.12, 1.22) - seg(t, 1.3, 1.42));
  s += groundShadow(540, 1456, 150, 30);
  s += personFront(CHAR.marinko, {
    x: 540, y: 1450, s: 1.0, bob: land + breathe, footR: [40, -24 - lift], footL: [-40, -24],
    eyes: { blink }, id: "m1",
  }).svg;
  const zoom = 1 + 0.04 * ease(t, 0, 2.0, (x) => x);
  return `<g transform="translate(540 1000) scale(${f(zoom)}) translate(-540 -1000)">${s}</g>`;
}

// =====================================================================
// S2A  mali Marinko  2.0 - 3.4
// =====================================================================
function heldRocket(hands, lb, s, rot) {
  const h = hands.R, p = LINE / lb;
  return rocket({ x: h[0] + Math.sin((rot * Math.PI) / 180) * 0, y: h[1] + 210 * s, s, rot, ps: p, id: "kidr", plume: 0 });
}
function S2A(t) {
  let s = nightSky("s2sky", "#091431", "#1B3166", 1500);
  s += `<ellipse cx="300" cy="1560" rx="620" ry="170" fill="#0F1E44"/><ellipse cx="860" cy="1600" rx="560" ry="150" fill="#12244E"/>`;
  s += rect(-40, 1580, W + 80, 500, "#0F1E44");
  s += lamp(150, 1500, 520, 70, 0.8, 380);
  const lt = t - 2.0;
  const hand = [lerp(110, 176, ease(lt, 0.1, 1.1, eio)), lerp(-380, -648, ease(lt, 0.1, 1.1, eio)) + Math.sin(lt * 5) * 3];
  const rr = 6 + 4 * Math.sin(lt * 4);
  s += groundShadow(540, 1514, 190, 32);
  s += personFront(CHAR.marinko, {
    x: 540, y: 1500, s: 1.3, kb: 0.62, kh: 0.98, handR: hand, bendR: -1, handL: [-84, -272],
    eyes: { lx: 0.4, ly: -ease(lt, 0.1, 0.8) * 1.4 }, headDy: -2 * ease(lt, 0.1, 0.9), id: "m2a",
    overlay: (hands, lb) => heldRocket(hands, lb, 0.3, rr),
  }).svg;
  const zoom = 1 + 0.03 * seg(t, 2.0, 3.4);
  return `<g transform="translate(540 1100) scale(${f(zoom)}) translate(-540 -1100)">${s}</g>`;
}

// =====================================================================
// S2B  izlog  3.4 - 7.0
// =====================================================================
function S2B(t) {
  let s = nightSky("s2bsky", "#091431", "#16295A", 300);
  s += rect(-20, 250, W + 40, 1400, "#112145");
  s += rect(-20, 250, W + 40, 18, "#1B3166");
  // izlog
  s += Ar(120, 400, 840, 880, 26, "#223B78", LINE);
  s += Ar(150, 430, 780, 820, 14, "#1A2F66", LINE * 0.7);
  s += `<path d="M 190 430 L 360 430 L 190 780 Z" fill="#fff" opacity="0.05"/><path d="M 700 430 L 930 430 L 520 1250 L 400 1250 Z" fill="#fff" opacity="0.035"/>`;
  const ta = ease(t, 3.55, 3.95);
  s += T("preskupo", 540, 835, 168, "#F3F6FF", { op: ta, ls: 2 });
  // ploÄŤnik
  s += rect(-20, 1560, W + 40, 400, "#16284F");
  s += rect(-20, 1556, W + 40, 8, "#22366A");
  s += lamp(60, 1580, 1040, 120, 1, 560);
  const lt = t - 3.4;
  const up = ease(t, 3.8, 4.4, eio);
  const op = ease(t, 4.55, 5.0, eio);
  const handL = [lerp(-84, -46, up), lerp(-272, -392, up)], handR = [lerp(84, 46, up), lerp(-272, -392, up)];
  const mu = clamp((t - 5.1) / 1.9);
  const mx = 540 + 0.92 * (210 * mu + 46 * Math.sin(mu * 7)), my = 1232 - 1120 * mu;
  const look = (() => {
    if (t < 4.3) return { lx: 0, ly: 0 };
    if (t < 5.1) return { lx: 0, ly: lerp(0, 1.2, ease(t, 4.3, 4.6)) };
    const k = ease(t, 5.1, 5.7);
    return { lx: lerp(0, 0.7, k) * (1 - ease(t, 6.3, 6.8)), ly: lerp(1.2, -1.2, k) * (1 - ease(t, 6.3, 6.8)) };
  })();
  const blink = clamp(seg(t, 6.55, 6.63) - seg(t, 6.7, 6.8));
  s += groundShadow(540, 1604, 170, 30);
  s += personFront(CHAR.marinko, {
    x: 540, y: 1600, s: 0.92, handL, handR, bendL: 1, bendR: -1, eyes: { ...look, blink },
    headTilt: look.lx * 3, id: "m2b",
    overlay: () => {
      if (up < 0.03) return "";
      const wy = lerp(-272, -392, up);
      return wallet(0, wy, op) + Ae(-58, wy + 20, 15, 16, SK, 3.6) + Ae(58, wy + 20, 15, 16, SK, 3.6);
    },
  }).svg;
  if (t > 5.1 && mu < 1) s += moth(mx, my, t * 6 * Math.PI * 2 * 0.5, 1.5, 12 * Math.sin(mu * 7));
  const zoom = 1 + 0.035 * seg(t, 3.4, 7.0);
  return `<g transform="translate(540 1100) scale(${f(zoom)}) translate(-540 -1100)">${s}</g>`;
}

// =====================================================================
// jardovi
// =====================================================================
function yardBg(id) {
  let s = nightSky(id, "#091431", "#16295A", 1330);
  s += villa(1330);
  s += rect(-700, 1330, W + 1400, 1400, "#0E2046");
  s += rect(-700, 1326, W + 1400, 8, "#16295A");
  s += `<ellipse cx="540" cy="1496" rx="430" ry="64" fill="#1A2E5A"/>`;
  return s;
}

// =====================================================================
// S3  dvoriĹˇte  7.0 - 12.0
// =====================================================================
function S3(t) {
  let s = yardBg("s3sky");
  s += lamp(70, 1500, 650, 100, 1, 520);
  s += groundShadow(540, 1494, 380, 40);
  const R = { x: 540, y: 1480, s: 1.1 };
  s += rocket({ ...R, id: "r3" });
  // uĹľe uredno vezano oko jedne noge
  const lx = 540 + 1.1 * 173, ly = 1480 - 1.1 * 147;
  s += `<g transform="translate(${f(lx)} ${f(ly)}) rotate(-22)"><ellipse cx="0" cy="0" rx="21" ry="9" fill="none" stroke="${OUT}" stroke-width="12"/><ellipse cx="0" cy="0" rx="21" ry="9" fill="none" stroke="#C4A774" stroke-width="7"/></g>`;
  s += Th(`M ${f(lx + 18)} ${f(ly + 6)} Q ${f(lx + 80)} ${f(ly + 110)} 890 1498`, OUT, 11);
  s += Th(`M ${f(lx + 18)} ${f(ly + 6)} Q ${f(lx + 80)} ${f(ly + 110)} 890 1498`, "#C4A774", 6.5);
  s += Ar(878, 1470, 26, 50, 7, "#3A3045", LINE);
  // Marinko iza ograde (malen)
  const nod = Math.sin(Math.PI * seg(t, 10.45, 11.35));
  s += personFront(CHAR.marinko, {
    x: 930, y: 1432, s: 0.36, eyes: { lx: -0.8, ly: 0, blink: clamp(seg(t, 8.6, 8.66) - seg(t, 8.74, 8.8)) },
    headDy: 7 * nod, headTilt: 0, id: "m3",
  }).svg;
  s += fence(770, 1100, 1448, 84, 1);
  // prijatelj
  const lean = 9 * ease(t, 7.25, 8.05, eio);
  const fo = { x: 262, y: 1500, s: 0.78, lean: 9 };
  const hr = toLocal(374, 1186, fo);
  const touch = ease(t, 7.35, 7.92, eio);
  const handR = [lerp(84, hr[0], touch), lerp(-272, hr[1], touch)];
  const up = ease(t, 8.6, 9.4, eio);
  const elbL = [lerp(-98, -122, up), lerp(-390, -372, up)], handL = [lerp(-84, -126, up), lerp(-272, -470, up)];
  s += groundShadow(262, 1506, 130, 26);
  const F = personFront({ ...CHAR.friend, watch: "L" }, {
    x: 262, y: 1500, s: 0.78, lean, handR, bendR: -1, handL, elbL, handLKind: up > 0.85 ? "thumb" : null,
    mouth: "smile", headTilt: 3 * ease(t, 7.3, 8.0), id: "f3",
  });
  s += F.svg;
  const zoom = 1 + 0.03 * seg(t, 7.0, 12.0);
  return `<g transform="translate(540 1100) scale(${f(zoom)}) translate(-540 -1100)">${s}</g>`;
}

// =====================================================================
// S4A  priĹˇuljavanje  12.0 - 15.8
// =====================================================================
function gait(t, tw = 12.2, Ts = 0.62, L = 170) {
  const u = t - tw;
  const swings = [
    { foot: 0, from: 0, to: L, a: 0, b: Ts, lift: 36 },
    { foot: 1, from: 0, to: 2 * L, a: Ts, b: 2 * Ts, lift: 36 },
    { foot: 0, from: L, to: 2 * L, a: 2 * Ts, b: 3 * Ts, lift: 26 },
  ];
  const foot = (id) => {
    let x = 0, lift = 0;
    for (const sw of swings) {
      if (sw.foot !== id) continue;
      if (u >= sw.b) x = sw.to;
      else if (u > sw.a) { const p = (u - sw.a) / (sw.b - sw.a); x = lerp(sw.from, sw.to, sm(p)); lift = Math.sin(Math.PI * p) * sw.lift; }
      else x = sw.from;
    }
    return { x, lift, ang: 32 + lift * 0.3 };
  };
  const f0 = foot(0), f1 = foot(1);
  const hip = (f0.x + f1.x) / 2;
  const env = sm(seg(u, 0, 0.3)) * (1 - sm(seg(u, 3 * Ts - 0.3, 3 * Ts)));
  const sw = Math.sin((Math.PI * u) / Ts) * env;
  return { f0, f1, hip, sw, u };
}
function S4A(t) {
  let s = yardBg("s4sky");
  s += lamp(70, 1500, 650, 100, 1, 520);
  s += groundShadow(540, 1494, 380, 40);
  const door = ease(t, 14.7, 15.35, eio);
  const R = { x: 540, y: 1480, s: 1.1, doorY: -250, doorR: 90 };
  s += rocket({ ...R, door, id: "r4" });
  // Marinko u profilu
  const g = gait(t);
  const sc = 0.55;
  const enter = ease(t, 15.15, 15.8, eio);
  const X = 210 + sc * g.hip + 120 * enter;
  const Yoff = -70 * enter;
  const sEff = sc * (1 - 0.5 * enter);
  const toeLocal = (ft) => ({ x: ft.x - g.hip + 56, y: -ft.lift, ang: ft.ang });
  const blink = clamp(seg(t, 14.9, 14.96) - seg(t, 15.02, 15.1));
  s += groundShadow(X, 1486, 70 * sEff / sc, 12, 1 - enter);
  s += personSide({
    x: X, y: 1480 + Yoff, s: sEff, lean: 6 + 3 * Math.sin(Math.PI * clamp(g.u / 1.86)), id: "m4",
    footN: toeLocal(g.f0), footF: toeLocal(g.f1),
    handN: [28 - 36 * g.sw, -322], handF: [28 + 36 * g.sw, -322], opacity: 1 - 0.95 * ease(t, 15.3, 15.8), eyes: { blink },
  });
  // pas i kuÄ‡ica
  s += doghouse({ x: 940, y: 1648, s: 0.78 });
  const eye = ease(t, 13.35, 13.7) * (1 - ease(t, 14.0, 14.3));
  s += groundShadow(790, 1654, 150, 20);
  s += dog({ x: 830, y: 1650, s: 0.82, eye, t, flip: true });
  const zoom = 1 + 0.03 * seg(t, 12.0, 15.8);
  return `<g transform="translate(540 1100) scale(${f(zoom)}) translate(-540 -1100)">${s}</g>`;
}

// =====================================================================
// KABINA  S4B 15.8-18.0 i S5C 21.8-23.6
// =====================================================================
function cabinBg(id, t, drift = 0, rot = 0) {
  let s = rect(-700, -700, W + 1400, H + 1400, "#DAE2EE");
  s += rect(-700, 1100, W + 1400, 1500, "#C6D1E2");
  // boÄŤni paneli
  s += Ar(-30, 200, 230, 1400, 40, "#CED8E8", LINE) + Ar(880, 200, 230, 1400, 40, "#CED8E8", LINE);
  // prozor
  s += Ae(540, 460, 218, 218, "#F8FAFD", LINE) + Ae(540, 460, 190, 190, "#C0CBDF", LINE);
  s += `<clipPath id="${id}pc"><circle cx="540" cy="460" r="186"/></clipPath><g clip-path="url(#${id}pc)">`;
  s += `<rect x="340" y="260" width="400" height="400" fill="#0F1F4A"/>`;
  const stars = [[430, 340], [610, 320], [520, 420], [680, 470], [400, 520], [560, 560], [470, 610], [650, 600], [600, 400]];
  for (const [x, y] of stars) { const yy = 260 + ((y - 260 + drift) % 400 + 400) % 400; s += `<circle cx="${x}" cy="${f(yy)}" r="3.2" fill="#DCE8FF" opacity="0.85"/>`; }
  s += `<path d="M 340 260 L 560 260 L 340 560 Z" fill="#fff" opacity="0.07"/></g>`;
  // sjedalo
  s += Ar(396, 700, 288, 700, 90, "#8FA1C3", LINE);
  s += Ar(436, 740, 208, 140, 50, "#A3B3D1", LINE * 0.8);
  return s;
}
function cabinPanel(id, leverPull = 0, btn = 0) {
  let s = "";
  // ploÄŤa (gornja ploha + ÄŤelo)
  s += A(`M -40 1236 L 1120 1236 L 1120 2000 L -40 2000 Z`, "#2A3550", LINE);
  s += A(`M -40 1236 L 1120 1236 L 1120 1290 L -40 1290 Z`, "#3C4A6E", LINE);
  s += `<rect x="-40" y="1296" width="1160" height="8" fill="#1F2840"/>`;
  // tri poluge
  const lev = (x, pull) => {
    const base = 1286, tipY = base - 104 + pull * 84, tipX = x;
    return Ae(x, base, 34, 14, "#1F2840", LINE * 0.8) + Ln([[x, base], [tipX, tipY]], 18, "#AEBBD4", LINE) + Ae(tipX, tipY - 6, 28, 28, "#E9EEF7", LINE);
  };
  s += lev(340, 0) + lev(430, leverPull) + lev(520, 0);
  // crvena tipka
  const by = 1286 + btn * 9;
  s += Ae(730, 1296, 66, 26, "#1F2840", LINE) + Ae(730, by - 4, 50, 24, "#C93A3A", LINE) + Ae(730, by - 14, 50, 22, "#EB4F4F", LINE) + Ae(722, by - 20, 18, 7, "#F58F8F", 0.01);
  return s;
}

function cabinPerson(t, o) {
  // dvije faze: tijelo+glava, ploÄŤa, pa ruke preko ploÄŤe
  const base = { x: 540, y: 1650, s: 1.2, upperOnly: true, id: o.id };
  const full = personFront(CHAR.marinko, { ...base, ...o.pose });
  const arms = personFront(CHAR.marinko, { ...base, ...o.pose, only: "arms", id: o.id + "a" });
  return { body: full.svg, arms: arms.svg };
}

function S4B(t) {
  const lt = t - 15.8;
  let s = cabinBg("c4", t, 0);
  const press = ease(t, 17.33, 17.4) - ease(t, 17.5, 17.6);
  // gumb u svijetu (730,1290) -> lokalno ((730-540)/1.2, (1290-1650)/1.2)
  const handR = [lerp(84, 158, ease(t, 16.7, 17.2, eio)), lerp(-272, -338, ease(t, 16.7, 17.2, eio)) + 34 * press];
  const handL = [-150, -392];
  const pose = {
    handL, handR, bendL: 1, bendR: -1, bob: Math.sin(lt * 2) * 1.2,
    eyes: { lx: lerp(-0.4, 0.8, ease(t, 16.5, 16.9)), ly: lerp(0.4, 1, ease(t, 16.0, 16.5)), blink: clamp(seg(t, 16.25, 16.31) - seg(t, 16.38, 16.46)) },
    headTilt: 1.5 * ease(t, 16.5, 16.9),
  };
  const P = cabinPerson(t, { id: "m4b", pose });
  s += P.body;
  s += cabinPanel("c4", 0, press);
  s += P.arms;
  // vibracije prije lansiranja
  const vib = t > 17.62 ? Math.sin((t - 17.62) * 90) * 1.6 * ease(t, 17.62, 17.9) : 0;
  return `<g transform="translate(${f(vib)} ${f(-vib * 0.6)})">${s}</g>`;
}
function S5C(t) {
  const lt = t - 21.8;
  const rot = -9 * ease(t, 21.8, 22.5, eio);
  const pull = ease(t, 22.55, 22.95, eio);
  let s = cabinBg("c5", t, t * 60);
  const knobY = 1176 + pull * 84;
  const lhT = [(430 - 540) / 1.2, (knobY + 4 - 1650) / 1.2];
  const approach = ease(t, 22.1, 22.5, eio);
  const hL = [lerp(-150, lhT[0], approach), lerp(-392, lhT[1], approach)];
  const pose = {
    handL: hL, handR: [84, -300], bendL: 1, bendR: -1, bob: Math.sin(lt * 2) * 1.2,
    eyes: { lx: 0, ly: 0.5, blink: clamp(seg(t, 23.1, 23.16) - seg(t, 23.24, 23.32)) },
  };
  const P = cabinPerson(t, { id: "m5c", pose });
  s += P.body;
  s += cabinPanel("c5", pull, 0);
  s += P.arms;
  const cabin = `<g transform="rotate(${f(rot)} 540 1100)">${s}</g>`;
  // Ĺˇalica mirno lebdi (u svijetu, ne rotira s kabinom)
  const cy = 930 + 8 * Math.sin(lt * 2.2), cr = 6 * Math.sin(lt * 1.6 + 1);
  return cabin + groundShadow(830, 1180, 90, 14, 0) + cup(830, cy, cr, 0.72);
}

// =====================================================================
// S5A  lansiranje  18.0 - 20.0
// =====================================================================
function S5A(t) {
  const u = (t - 18) / 2;
  let s = yardBg("s5sky");
  s += lamp(70, 1500, 650, 100, 1, 520);
  const rise = 1750 * Math.pow(u, 2.2);
  const rot = 26 * ease(u, 0.35, 1, eio);
  const plume = eout(seg(t, 18, 18.5)) * (1 - 0.0);
  s += groundShadow(540, 1494, 380 * (1 - 0.3 * u), 40, 1 - u * 0.6);
  s += rocket({ x: 540 + 120 * ein(u), y: 1480 - rise, s: 1.1, rot, plume, id: "r5a", doorY: -250, doorR: 90 });
  const z = 1 - 0.18 * ease(u, 0, 1, eio);
  return `<g transform="translate(540 1500) scale(${f(z)}) translate(-540 -1500)">${s}</g>`;
}

// =====================================================================
// S5B  nebo + uĹľe s majicama  20.0 - 21.8
// =====================================================================
function skyBg(id, top = "#0F2250", bot = "#2E4C96") {
  return `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient></defs>` +
    `<rect x="-40" y="-40" width="${W + 80}" height="${H + 80}" fill="url(#${id})"/>`;
}
function S5B(t) {
  const lt = t - 20.0, u = lt / 1.8;
  let s = skyBg("s5bsky");
  s += cloud(160, 1700, 1.2, "#2F4A8C") + cloud(900, 420, 0.9, "#34509A", 0.8);
  // krovovi i uĹľe
  s += `<path d="M -40 1920 L -40 1660 L 220 1560 L 220 1920 Z" fill="#14264F"/><path d="M 1120 1920 L 1120 1640 L 860 1540 L 860 1920 Z" fill="#14264F"/>`;
  s += Ln([[70, 1580], [70, 800]], 12, "#1B2A4C", LINE, "butt") + Ln([[1010, 1560], [1010, 800]], 12, "#1B2A4C", LINE, "butt");
  const sag = (x) => 800 + 70 * Math.sin(Math.PI * (x - 70) / 940);
  s += `<path d="M 70 800 Q 540 940 1010 800" fill="none" stroke="${OUT}" stroke-width="9" stroke-linecap="round"/><path d="M 70 800 Q 540 940 1010 800" fill="none" stroke="#C9D3E6" stroke-width="4.5" stroke-linecap="round"/>`;
  const sway = (t0) => 14 * Math.exp(-(Math.max(0, t - t0)) * 3.2) * Math.sin(Math.max(0, t - t0) * 16) * (t > t0 ? 1 : 0);
  const yAt = (x) => 800 + 2 * 70 * ((x - 70) / 940) * (1 - (x - 70) / 940) * 1.0 * 1;
  const shirts = [[300, 20.8], [540, 21.1], [780, 21.4]];
  for (const [x, t0] of shirts) s += shirtTee(x, 800 + 0.5 * 140 * (1 - Math.pow((x - 540) / 470, 2)) + 6, sway(t0), 1);
  // raketa (u prednjem planu)
  const p0 = [150, 1980], p1 = [900, 40];
  const e = u;
  const rx = lerp(p0[0], p1[0], e), ry = lerp(p0[1], p1[1], e);
  s += rocket({ x: rx, y: ry + 310, s: 0.62, rot: 23, plume: 0.8, id: "r5b", doorY: -250, doorR: 90 });
  return s;
}

// =====================================================================
// S5D  oblaci + mobitel + ulazak  23.6 - 26.0
// =====================================================================
function S5D(t) {
  let s = skyBg("s5dsky");
  const open = ease(t, 23.65, 24.45, eio);
  s += cloud(300, 1500, 1.1, "#2C4688", 0.9) + cloud(860, 380, 0.8, "#2F4B90", 0.7);
  // mobitel: pojavljuje se dok se oblaci razmiÄŤu
  const ph = ease(t, 23.7, 24.4, eout);
  const zoom = lerp(1, 1.5, ease(t, 25.35, 26.0, eio));
  s += `<g opacity="${f(ph)}">${phoneFrame(540, 960, lerp(0.9, 1, ph) * zoom)}`;
  const splash = ease(t, 24.35, 24.7) * (1 - ease(t, 25.6, 25.85));
  s += `<g opacity="${f(splash)}">${T("MojPut.com", 0, 20, 118, TEAL)}</g>`;
  // valovi (kao kroz vodu)
  const rip = (t0, k) => {
    const p = seg(t, t0, t0 + 0.9);
    if (p <= 0 || p >= 1) return "";
    return `<ellipse cx="0" cy="30" rx="${f(40 + 330 * k * p)}" ry="${f((40 + 330 * k * p) * 0.55)}" fill="none" stroke="${TEAL}" stroke-width="${f(7 * (1 - p))}" opacity="${f(0.8 * (1 - p))}"/>`;
  };
  s += rip(24.98, 1) + rip(25.13, 0.8) + rip(25.28, 0.62);
  s += `</g></g>`;
  // oblaci koji se razmiÄŤu (preko mobitela)
  s += cloud(lerp(430, -240, open), 1020, 1.9, "#3A5599", 1 - 0.1 * open) + cloud(lerp(650, 1330, open), 880, 1.9, "#3A5599", 1 - 0.1 * open);
  // raketa ulazi u zaslon
  const a = seg(t, 24.1, 25.35);
  if (a > 0 && a < 1) {
    const e2 = eio(a);
    const rs = lerp(0.52, 0.06, ein(seg(a, 0.45, 1)));
    const ry = lerp(1900, 1040, e2) + 250 * rs / 0.5 * 0;
    const rxx = lerp(330, 540, e2);
    const rot2 = lerp(14, 0, e2);
    const op = 1 - 0.55 * seg(a, 0.7, 1);
    s += `<g opacity="${f(op)}">` + rocket({ x: rxx, y: ry + 500 * rs, s: rs, rot: rot2, plume: 0.5 * (1 - a), id: "r5d", doorY: -250, doorR: 90 }) + `</g>`;
  }
  return s;
}

// =====================================================================
// S6  stranica 26.0 - 32.0
// =====================================================================
function S6(t) {
  let s = rect(-20, -20, W + 40, H + 40, "#F6F8FB");
  const hd = ease(t, 26.05, 26.55, eout);
  s += `<g transform="translate(0 ${f((1 - hd) * -30)})">${T("MojPut", 540, 250, 108, TEAL, { op: hd })}</g>`;
  s += rect(150, 322, 780, 3, "#DCE3EE", `opacity="${f(hd)}"`);
  // kartica
  const ci = ease(t, 26.6, 27.2, eout);
  const ang = 180 * ease(t, 28.35, 28.95, eio);
  const sx = Math.abs(Math.cos((ang * Math.PI) / 180));
  const back = ang > 90;
  const lift = 1 + 0.05 * Math.sin((ang * Math.PI) / 180);
  const cx = 540, cy = 680, cw = 800, ch = 380;
  let card = "";
  for (let i = 8; i >= 1; i--) card += `<rect x="${f(-cw / 2 - i * 5)}" y="${f(-ch / 2 - i * 2 + 24)}" width="${cw + i * 10}" height="${ch + i * 6}" rx="${44 + i * 3}" fill="#0F1B33" opacity="0.012"/>`;
  card += Ar(-cw / 2, -ch / 2, cw, ch, 40, back ? TEAL : "#FFFFFF", LINE * 0.9);
  if (!back) card += T("Koji je fakultet", 0, -20, 76, NAVY) + T("za mene?", 0, 74, 76, NAVY);
  else card += T("zrakoplovstvo", 0, 30, 88, "#FFFFFF");
  s += `<g transform="translate(${cx} ${f(cy + (1 - ci) * 50)}) scale(${f(Math.max(0.001, sx * lift * (0.92 + 0.08 * ci)))} ${f(lift * (0.92 + 0.08 * ci))})" opacity="${f(ci)}">${card}</g>`;
  // tri toÄŤke
  const dots = [["\u0161kola", 230, 29.55], ["fakultet", 540, 30.15], ["raketa", 850, 30.75]];
  const dy = 1090;
  const lineP = (a, b, t0) => {
    const p = ease(t, t0, t0 + 0.35, eio);
    return p > 0 ? Ln([[a + 74, dy], [lerp(a + 74, b - 74, p), dy]], 9, "#C8D3E3", 0.01) : "";
  };
  s += lineP(230, 540, 29.85) + lineP(540, 850, 30.45);
  dots.forEach(([lab, x, t0], i) => {
    const p = ease(t, t0, t0 + 0.4, eout);
    if (p <= 0) return;
    const col = i === 2 ? TEAL : "#D3DCEA";
    s += `<g transform="translate(${x} ${dy}) scale(${f(0.55 + 0.45 * p)})" opacity="${f(p)}">${Ae(0, 0, 70, 70, col, LINE)}</g>`;
    s += T(lab, x, dy + 150, 54, NAVY, { op: p });
  });
  // Marinko izranja pokraj kartice
  const rise = (1 - ease(t, 30.7, 31.4, eout)) * 760;
  const bro = 8 * ease(t, 31.25, 31.6, eio) * (1 - ease(t, 31.85, 31.99));
  s += groundShadow(540, 1930, 260, 30, 0);
  s += personFront(CHAR.marinko, {
    x: 540, y: 2145 + rise, s: 1.0, upperOnly: true, eyes: { lx: 0.2, ly: -0.8 * ease(t, 31.0, 31.3), blink: clamp(seg(t, 31.75, 31.81) - seg(t, 31.86, 31.94)) },
    brow: bro, id: "m6", handL: [-84, -272], handR: [84, -272],
  }).svg;
  return s;
}

// =====================================================================
// S7  finale 32.0 - 34.0
// =====================================================================
function S7(t) {
  let s = rect(-20, -20, W + 40, H + 40, "#168378");
  s += `<circle cx="540" cy="1500" r="330" fill="#FFFFFF" opacity="0.10"/>`;
  const ti = ease(t, 32.3, 32.8, eout);
  s += `<g transform="translate(0 ${f((1 - ti) * 24)})">${T("MojPut.com", 540, 760, 150, "#FFFFFF", { op: ti })}</g>`;
  const pi = ease(t, 32.15, 32.7, eout);
  s += groundShadow(540, 1840, 190, 28, 0.6);
  s += personFront(CHAR.marinko, {
    x: 540, y: 1830 + (1 - pi) * 200, s: 0.96, eyes: { blink: clamp(seg(t, 33.2, 33.26) - seg(t, 33.34, 33.42)) },
    handR: [118, -430 + 10 * Math.sin((t - 32) * 2)], bendR: -1, handL: [-84, -272], mouth: "calm", id: "m7",
    overlay: (hands, lb) => {
      const h = hands.R, p = LINE / lb;
      return rocket({ x: h[0] - 2, y: h[1] + 210 * 0.26, s: 0.26, ps: p, id: "r7", plume: 0 });
    },
  }).svg;
  return s;
}

// =====================================================================
// montaĹľa
// =====================================================================
const SCENES = [
  { t0: 0.0, fn: S1 },
  { t0: 2.0, fn: S2A, tr: "push" },
  { t0: 3.4, fn: S2B, tr: "push" },
  { t0: 7.0, fn: S3, tr: "push" },
  { t0: 12.0, fn: S4A, tr: "push" },
  { t0: 15.8, fn: S4B, tr: "fade" },
  { t0: 18.0, fn: S5A, tr: "cut" },
  { t0: 20.0, fn: S5B, tr: "cut" },
  { t0: 21.8, fn: S5C, tr: "cut" },
  { t0: 23.6, fn: S5D, tr: "fade" },
  { t0: 26.0, fn: S6, tr: "cut" },
  { t0: 32.0, fn: S7, tr: "iris" },
];
const END = 34;

export function frameInner(t) {
  let i = SCENES.length - 1;
  while (i > 0 && t < SCENES[i].t0) i--;
  const sc = SCENES[i];
  let out = "";
  const d = sc.tr === "push" ? 0.26 : sc.tr === "fade" ? 0.22 : sc.tr === "iris" ? 0.5 : 0;
  const lt = t - sc.t0;
  if (i > 0 && d > 0 && lt < d) {
    const prev = SCENES[i - 1];
    const e = lt / d;
    if (sc.tr === "push") {
      const ee = eio(e);
      out += `<g transform="translate(${f(-W * ee)} 0)">${prev.fn(t)}</g>`;
      out += `<g transform="translate(${f(W * (1 - ee))} 0)">${sc.fn(t)}</g>`;
    } else if (sc.tr === "fade") {
      out += prev.fn(t) + `<g opacity="${f(sm(e))}">${sc.fn(t)}</g>`;
    } else if (sc.tr === "iris") {
      const r = 1500 * eio(e);
      out += prev.fn(t);
      out += `<clipPath id="iris"><circle cx="540" cy="960" r="${f(r)}"/></clipPath><g clip-path="url(#iris)">${sc.fn(t)}</g>`;
    }
  } else out += sc.fn(t);
  // otvaranje iz crnog
  const fadeIn = ease(t, 0, 0.35);
  if (fadeIn < 1) out += `<rect x="0" y="0" width="${W}" height="${H}" fill="#050A18" opacity="${f(1 - fadeIn)}"/>`;
  return out;
}

