// Vektorska "biblioteka" za crtanje: ravne boje, jedna dosljedna tanka kontura, mekane sjene.
export const W = 1080, H = 1920;
export const OUT = "#0B1426";   // boja konture
export const LINE = 3.6;        // vidljiva debljina konture (px) - ista svugdje
export const TEAL = "#1F9B8E";
export const TEAL_D = "#187D72";

export const f = (n) => Math.round(n * 100) / 100;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const sm = (x) => x * x * (3 - 2 * x);
export const eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const eout = (x) => 1 - Math.pow(1 - x, 3);
export const ein = (x) => x * x;
export const ease = (t, a, b, fn = sm) => fn(seg(t, a, b));
// keyframes: [[t,v],...] sa easingom
export function key(t, kf, fn = sm) {
  if (t <= kf[0][0]) return kf[0][1];
  for (let i = 1; i < kf.length; i++) {
    if (t <= kf[i][0]) {
      const [t0, v0] = kf[i - 1], [t1, v1] = kf[i];
      return lerp(v0, v1, fn((t - t0) / (t1 - t0)));
    }
  }
  return kf[kf.length - 1][1];
}

// ---------- primitivi ----------
export const A = (d, fill, ls = LINE, extra = "") =>
  `<path d="${d}" fill="${fill}" stroke="${OUT}" stroke-width="${f(ls * 2)}" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke" ${extra}/>`;
export const Ae = (cx, cy, rx, ry, fill, ls = LINE, extra = "") =>
  `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" stroke="${OUT}" stroke-width="${f(ls * 2)}" paint-order="stroke" ${extra}/>`;
export const Ar = (x, y, w, h, r, fill, ls = LINE, extra = "") =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}" fill="${fill}" stroke="${OUT}" stroke-width="${f(ls * 2)}" stroke-linejoin="round" paint-order="stroke" ${extra}/>`;
export const pd = (pts) => pts.map((p, i) => `${i ? "L" : "M"} ${f(p[0])} ${f(p[1])}`).join(" ");
// obrubljena linija (ud)
export const Ln = (pts, w, fill, ls = LINE, cap = "round", extra = "") => {
  const d = pd(pts);
  return `<path d="${d}" fill="none" stroke="${OUT}" stroke-width="${f(w + ls * 2)}" stroke-linecap="${cap}" stroke-linejoin="round" ${extra}/>` +
    `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${f(w)}" stroke-linecap="${cap}" stroke-linejoin="round" ${extra}/>`;
};
// tanka neobrubljena linija
export const Th = (d, color, w, extra = "") =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const Fl = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;

// dvokoĹˇtani IK; bend = +1/-1 smjer lakta
export function ik(sx, sy, tx, ty, l1, l2, bend = 1) {
  let dx = tx - sx, dy = ty - sy;
  let d = Math.hypot(dx, dy);
  const maxd = l1 + l2 - 0.6;
  if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
  const mind = Math.abs(l1 - l2) + 1;
  if (d < mind) { d = mind; if (Math.hypot(dx, dy) < 1e-6) { dx = 0; dy = mind; } else { const k = mind / Math.hypot(dx, dy); dx *= k; dy *= k; } }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const mx = sx + (dx * a) / d, my = sy + (dy * a) / d;
  return { ex: mx + bend * (-dy / d) * h, ey: my + bend * (dx / d) * h, hx: sx + dx, hy: sy + dy };
}

export const DEFS = `
<radialGradient id="shd"><stop offset="0" stop-color="#030816" stop-opacity="0.55"/><stop offset="0.6" stop-color="#030816" stop-opacity="0.2"/><stop offset="1" stop-color="#030816" stop-opacity="0"/></radialGradient>
<radialGradient id="shdL"><stop offset="0" stop-color="#2A3552" stop-opacity="0.35"/><stop offset="1" stop-color="#2A3552" stop-opacity="0"/></radialGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#FFCB78" stop-opacity="0.60"/><stop offset="0.35" stop-color="#FFB45A" stop-opacity="0.22"/><stop offset="1" stop-color="#FFB45A" stop-opacity="0"/></radialGradient>
<radialGradient id="pool"><stop offset="0" stop-color="#FFC774" stop-opacity="0.34"/><stop offset="1" stop-color="#FFC774" stop-opacity="0"/></radialGradient>
<linearGradient id="rsh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6277A6" stop-opacity="0"/><stop offset="0.5" stop-color="#6277A6" stop-opacity="0"/><stop offset="1" stop-color="#6277A6" stop-opacity="0.34"/></linearGradient>
<linearGradient id="plume" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FFF4DC" stop-opacity="0.95"/><stop offset="0.5" stop-color="#FFD9A0" stop-opacity="0.45"/><stop offset="1" stop-color="#FFD9A0" stop-opacity="0"/></linearGradient>
<linearGradient id="glass" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.16"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>
`;

export const groundShadow = (cx, cy, rx, ry, op = 1) =>
  `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#shd)" opacity="${op}"/>`;

// ---------- pozadinski elementi ----------
const STARS = [[90, 160, 3], [250, 300, 2.4], [430, 120, 2.6], [610, 260, 2.2], [790, 140, 3], [960, 330, 2.4], [150, 520, 2.2], [880, 560, 2.6], [520, 430, 2], [1010, 90, 2.2], [340, 640, 2], [720, 700, 2]];
export function nightSky(id, top = "#091431", bot = "#1A2F63", yBot = 1500, stars = true) {
  return `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient></defs>` +
    `<rect x="-700" y="-900" width="${W + 1400}" height="${yBot + 900}" fill="url(#${id})"/>` +
    (stars ? STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#CFE0FF" opacity="0.55"/>`).join("") : "");
}

// uliÄŤna lampa (jedina topla svjetiljka), glow ne titra
export function lamp(x, gy, h, headDx = -110, scale = 1, glowR = 460) {
  const topY = gy - h;
  const bx = x + headDx, by = topY - 8;
  const ls = LINE / scale;
  let s = "";
  s += `<ellipse cx="${f(bx)}" cy="${f(gy + 6)}" rx="${f(glowR * 0.9)}" ry="${f(glowR * 0.16)}" fill="url(#pool)"/>`;
  s += `<circle cx="${f(bx)}" cy="${f(by + 10)}" r="${f(glowR)}" fill="url(#glow)"/>`;
  s += `<g transform="translate(${f(x)} ${f(gy)}) scale(${scale}) translate(${f(-x)} ${f(-gy)})">`;
  s += Ln([[x, gy], [x, topY + 40]], 16, "#1B2A4C", ls, "butt");
  s += A(`M ${x - 12} ${gy} L ${x - 20} ${gy - 18} L ${x + 20} ${gy - 18} L ${x + 12} ${gy} Z`, "#1B2A4C", ls);
  s += A(`M ${x - 8} ${topY + 60} L ${x - 8} ${topY + 20} Q ${x - 8} ${topY - 8} ${x + headDx * 0.5} ${topY - 8} L ${bx + 20} ${topY - 8} L ${bx + 20} ${topY} L ${x + headDx * 0.5} ${topY} Q ${x + 8} ${topY + 2} ${x + 8} ${topY + 28} L ${x + 8} ${topY + 60} Z`, "#1B2A4C", ls);
  s += A(`M ${bx - 34} ${by} Q ${bx} ${by - 22} ${bx + 34} ${by} L ${bx + 26} ${by + 8} L ${bx - 26} ${by + 8} Z`, "#22345C", ls);
  s += A(`M ${bx - 20} ${by + 8} L ${bx + 20} ${by + 8} L ${bx + 14} ${by + 26} Q ${bx} ${by + 32} ${bx - 14} ${by + 26} Z`, "#FFE2A8", ls);
  s += `</g>`;
  return s;
}

export function rect(x, y, w, h, fill, extra = "") {
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}" ${extra}/>`;
}

// =====================================================================
//                      LIKOVI - frontalni rig
// =====================================================================
export const SK = "#EDBE98", SK2 = "#D9A27C";

export const CHAR = {
  marinko: {
    shirt: TEAL, shirtShade: TEAL_D, pants: "#434B59", pantsShade: "#363D49", shoe: "#F6F8FC", sole: "#CDD5E2",
    hair: "#171B28", hairHi: "#2D3752", long: false,
  },
  friend: {
    shirt: "#E9C877", shirtShade: "#CFA94F", pants: "#EDE8DC", pantsShade: "#D6CFBE", shoe: "#FFFFFF", sole: "#D8CFA9",
    hair: "#6A4B2F", hairHi: "#8A6844", long: true, glasses: true, jacket: true,
  },
};

function headFront(c, o, ls) {
  const cy = -93;
  const hairPath = c.glasses
    ? `M -68 -100 C -82 -168 -40 -198 4 -198 C 52 -198 84 -168 69 -100 L 62 -114 C 58 -142 44 -154 20 -156 C -8 -156 -34 -150 -62 -114 Z`
    : `M -70 -100 C -79 -160 -50 -190 -22 -194 L -13 -208 L 4 -196 L 20 -210 L 31 -194 C 61 -190 83 -160 70 -100 L 63 -112 C 60 -136 46 -143 34 -139 L 20 -129 L 4 -147 L -12 -129 L -28 -145 C -46 -137 -58 -125 -64 -112 Z`;
  const facePath = `M -66 ${cy - 6} C -68 ${cy + 52} -34 ${cy + 76} 0 ${cy + 78} C 34 ${cy + 76} 68 ${cy + 52} 66 ${cy - 6} C 64 ${cy - 74} -64 ${cy - 74} -66 ${cy - 6} Z`;
  let g = "";
  g += Ae(-67, cy + 8, 11, 17, SK, ls) + Ae(67, cy + 8, 11, 17, SK, ls);
  g += A(facePath, SK, ls);
  // mekana sjena ispod kose i uz desni obraz
  g += `<clipPath id="fc${o.id || ""}"><path d="${facePath}"/></clipPath>`;
  g += `<g clip-path="url(#fc${o.id || ""})"><path d="M 38 ${cy - 80} Q 80 ${cy} 40 ${cy + 80} L 90 ${cy + 80} L 90 ${cy - 80} Z" fill="#C98F68" opacity="0.28"/></g>`;
  // oÄŤi
  const ex = o.eyes || {}, bl = ex.blink || 0, lx = (ex.lx || 0) * 4, ly = (ex.ly || 0) * 4;
  if (c.glasses) {
    g += A(`M -52 ${cy - 12} Q -52 ${cy - 16} -46 ${cy - 16} L -10 ${cy - 16} Q -4 ${cy - 16} -4 ${cy - 10} L -4 ${cy + 4} Q -4 ${cy + 16} -16 ${cy + 16} L -40 ${cy + 16} Q -52 ${cy + 16} -52 ${cy + 4} Z`, "#0E1527", ls * 0.8);
    g += A(`M 52 ${cy - 12} Q 52 ${cy - 16} 46 ${cy - 16} L 10 ${cy - 16} Q 4 ${cy - 16} 4 ${cy - 10} L 4 ${cy + 4} Q 4 ${cy + 16} 16 ${cy + 16} L 40 ${cy + 16} Q 52 ${cy + 16} 52 ${cy + 4} Z`, "#0E1527", ls * 0.8);
    g += Th(`M -4 ${cy - 8} Q 0 ${cy - 12} 4 ${cy - 8}`, "#C9A24A", 3.2);
    g += Th(`M -44 ${cy - 8} L -30 ${cy - 11}`, "#FFFFFF", 3, 'opacity="0.55"') + Th(`M 12 ${cy - 8} L 26 ${cy - 11}`, "#FFFFFF", 3, 'opacity="0.55"');
  } else {
    const ry = 10.5 * (1 - bl) + 1.3;
    g += `<ellipse cx="${f(-27 + lx)}" cy="${f(cy - 1 + ly)}" rx="7.2" ry="${f(ry)}" fill="#121828"/>`;
    g += `<ellipse cx="${f(27 + lx)}" cy="${f(cy - 1 + ly)}" rx="7.2" ry="${f(ry)}" fill="#121828"/>`;
  }
  // obrve
  const br = o.brow || 0, brL = o.browL ?? br, brR = o.browR ?? br;
  const browC = c.hair;
  g += Th(`M -42 ${f(cy - 25 - brL)} Q -27 ${f(cy - 29 - brL)} -12 ${f(cy - 24 - brL * 0.8)}`, browC, 5.4);
  g += Th(`M 42 ${f(cy - 25 - brR)} Q 27 ${f(cy - 29 - brR)} 12 ${f(cy - 24 - brR * 0.8)}`, browC, 5.4);
  // nos
  g += Th(`M 1 ${cy + 4} Q 9 ${cy + 22} -2 ${cy + 26}`, "#C58A63", 3.6);
  // usta
  const m = o.mouth || "calm";
  if (m === "calm") g += Th(`M -14 ${cy + 50} Q 0 ${cy + 54} 14 ${cy + 50}`, "#8A4B3A", 4.2);
  else if (m === "smile") g += Th(`M -17 ${cy + 47} Q 0 ${cy + 62} 17 ${cy + 47}`, "#8A4B3A", 4.2);
  else if (m === "smirk") g += Th(`M -14 ${cy + 52} Q 6 ${cy + 56} 18 ${cy + 46}`, "#8A4B3A", 4.2);
  else if (m === "o") g += Ae(0, cy + 52, 6, 5, "#7A3F31", ls * 0.7);
  // kosa
  g += A(hairPath, c.hair, ls);
  g += Th(c.glasses ? "M -30 -184 Q 0 -200 36 -186" : "M -28 -182 Q 2 -198 34 -184", c.hairHi, 4.2);
  return g;
}

function shoeFront(x, y, c, ls) {
  let s = "";
  s += A(`M ${x - 31} ${y + 2} Q ${x - 34} ${y - 14} ${x - 18} ${y - 18} L ${x + 18} ${y - 18} Q ${x + 34} ${y - 14} ${x + 31} ${y + 2} Q ${x + 32} ${y + 16} ${x + 18} ${y + 17} L ${x - 18} ${y + 17} Q ${x - 32} ${y + 16} ${x - 31} ${y + 2} Z`, c.shoe, ls);
  s += Th(`M ${x - 28} ${y + 10} L ${x + 28} ${y + 10}`, c.sole, 5);
  s += Th(`M ${x - 14} ${y - 8} Q ${x} ${y - 14} ${x + 14} ${y - 8}`, c.sole, 3);
  return s;
}

function sleeveShort(S, E, c, ls, r = 22) {
  // S=rame, E=lakat; rukav pokriva 62% nadlaktice, ravni obrub, zaobljeno rame
  const ux = E[0] - S[0], uy = E[1] - S[1], L = Math.hypot(ux, uy);
  const dx = ux / L, dy = uy / L, nx = -dy, ny = dx;
  const C = [S[0] + dx * L * 0.66, S[1] + dy * L * 0.66];
  const d = `M ${f(S[0] + nx * r)} ${f(S[1] + ny * r)} L ${f(C[0] + nx * r)} ${f(C[1] + ny * r)} L ${f(C[0] - nx * r)} ${f(C[1] - ny * r)} L ${f(S[0] - nx * r)} ${f(S[1] - ny * r)} A ${r} ${r} 0 0 0 ${f(S[0] + nx * r)} ${f(S[1] + ny * r)} Z`;
  return A(d, c.shirt, ls);
}

// glavna funkcija: vraÄ‡a {svg, hands}
export function personFront(c, o) {
  const s = o.s ?? 1, kb = o.kb ?? 1, kh = o.kh ?? 1;
  const lb = LINE / (s * kb), lh = LINE / (s * kh);
  const bob = o.bob || 0;
  const upper = !!o.upperOnly;
  const SHx = 64, SHy = -478 - bob;
  const handL = o.handL || [-84, -272], handR = o.handR || [84, -272];
  let aL = ik(-SHx, SHy, handL[0], handL[1] - bob * 0, 112, 104, o.bendL ?? 1);
  let aR = ik(SHx, SHy, handR[0], handR[1], 112, 104, o.bendR ?? -1);
  if (o.elbL) aL = { ex: o.elbL[0], ey: o.elbL[1], hx: handL[0], hy: handL[1] };
  if (o.elbR) aR = { ex: o.elbR[0], ey: o.elbR[1], hx: handR[0], hy: handR[1] };
  const footL = o.footL || [-40, -24], footR = o.footR || [40, -24];
  let body = "";
  // ----- noge -----
  if (!upper) {
    const hipY = -300 - bob;
    const lL = ik(-30, hipY, footL[0], footL[1], 140, 138, o.kneeL ?? 1);
    const lR = ik(30, hipY, footR[0], footR[1], 140, 138, o.kneeR ?? -1);
    body += Ln([[-30, hipY], [lL.ex, lL.ey], [lL.hx, lL.hy]], 52, c.pants, lb);
    body += Ln([[30, hipY], [lR.ex, lR.ey], [lR.hx, lR.hy]], 52, c.pants, lb);
    body += A(`M -64 ${hipY - 34} L 64 ${hipY - 34} L 66 ${hipY + 14} Q 0 ${hipY + 34} -66 ${hipY + 14} Z`, c.pants, lb);
    body += shoeFront(lL.hx, lL.hy + 8, c, lb) + shoeFront(lR.hx, lR.hy + 8, c, lb);
  } else {
    body += A(`M -64 -330 L 64 -330 L 66 -270 L -66 -270 Z`, c.pants, lb);
  }
  // ----- ruke (podlaktica koĹľa) -----
  const armSkin = (a, S) => Ln([S, [a.ex, a.ey], [a.hx, a.hy]], 30, SK, lb);
  // ----- torzo -----
  const torso = `M -70 -466 Q -72 -494 -46 -496 L 46 -496 Q 72 -494 70 -466 L 63 ${-290 - bob} Q 0 ${-280 - bob} -63 ${-290 - bob} Z`;
  // ruke iza torza ne crtamo; torzo pa ruke
  body += A(torso, c.shirt, lb);
  body += `<clipPath id="tc${o.id || ""}"><path d="${torso}"/></clipPath>`;
  body += `<g clip-path="url(#tc${o.id || ""})"><path d="M 24 -500 L 90 -500 L 90 -270 L 30 -270 Q 14 -380 24 -500 Z" fill="${c.shirtShade}" opacity="0.45"/></g>`;
  if (c.jacket) {
    // jakna: otvoreni ovratnik, bijela majica, patent
    body += A(`M -28 -496 Q 0 -462 28 -496 L 18 -494 L 0 -476 L -18 -494 Z`, "#FBFBFB", lb);
    body += Th(`M 0 -470 L 0 ${-290 - bob}`, c.shirtShade, 3.5);
    body += Th(`M -63 ${-306 - bob} Q 0 ${-296 - bob} 63 ${-306 - bob}`, c.shirtShade, 5);
    body += A(`M -30 -498 L -4 -466 L -22 -462 L -44 -490 Z`, c.shirt, lb) + A(`M 30 -498 L 4 -466 L 22 -462 L 44 -490 Z`, c.shirt, lb);
  } else {
    body += A(`M -26 -497 Q 0 -462 26 -497 Z`, SK2, lb);
  }
  // ----- ruke -----
  const drawArm = (a, S, side, extra) => {
    let g = "";
    if (c.jacket) {
      g += Ln([S, [a.ex, a.ey], [a.hx, a.hy]], 40, c.shirt, lb);
      // manĹˇeta blizu zapeĹˇÄ‡a
      const dx = a.hx - a.ex, dy = a.hy - a.ey, L = Math.hypot(dx, dy) || 1;
      const p1 = [a.hx - (dx / L) * 22, a.hy - (dy / L) * 22], p2 = [a.hx - (dx / L) * 12, a.hy - (dy / L) * 12];
      g += Ln([p1, p2], 44, c.shirtShade, lb, "butt");
    } else {
      g += armSkin(a, S);
      g += sleeveShort(S, [a.ex, a.ey], c, lb);
    }
    // Ĺˇaka
    if (extra && extra.kind === "thumb") {
      const dx = a.hx - a.ex, dy = a.hy - a.ey, L = Math.hypot(dx, dy) || 1;
      const hx = a.hx + (dx / L) * 14, hy = a.hy + (dy / L) * 14;
      g += Ae(hx, hy, 19, 20, SK, lb);
      g += Ln([[hx - 3, hy - 12], [hx - 3, hy - 40]], 15, SK, lb);
      g += Th(`M ${hx - 12} ${hy + 4} L ${hx + 10} ${hy + 4}`, SK2, 3);
    } else {
      const dx = a.hx - a.ex, dy = a.hy - a.ey, L = Math.hypot(dx, dy) || 1;
      g += Ae(a.hx + (dx / L) * 10, a.hy + (dy / L) * 10, 17, 18, SK, lb);
    }
    return g;
  };
  let armsStr = "";
  armsStr += drawArm(aL, [-SHx, SHy], -1, o.handLKind && { kind: o.handLKind });
  armsStr += drawArm(aR, [SHx, SHy], 1, o.handRKind && { kind: o.handRKind });
  // sat na lijevom zapeĹˇÄ‡u (zaslonu desno) - samo prijatelj
  if (c.watch) {
    const a = c.watch === "R" ? aR : aL;
    const dx = a.hx - a.ex, dy = a.hy - a.ey, L = Math.hypot(dx, dy) || 1;
    const wx = a.hx - (dx / L) * 28, wy = a.hy - (dy / L) * 28;
    armsStr += Ae(wx, wy, 13, 13, "#F0F3F8", lb) + Ae(wx, wy, 8, 8, "#2A3550", lb * 0.5);
  }
  body += armsStr;
  const hands = { L: [aL.hx, aL.hy], R: [aR.hx, aR.hy] };
  const overlay = o.overlay ? o.overlay(hands, lb) : "";
  // ----- vrat + glava -----
  let neckHead = "";
  neckHead += Ar(-17, -40, 34, 52, 8, SK2, lh);
  const tilt = o.headTilt || 0, hdy = o.headDy || 0;
  neckHead += `<g transform="translate(0 ${f(hdy)}) rotate(${f(tilt)} 0 -12)">${headFront(c, o, lh)}</g>`;
  const neckY = -492 * kb - bob * kb;
  const armsOnly = o.only === "arms";
  const bodyG = `<g transform="scale(${kb})">${armsOnly ? armsStr : body}${armsOnly ? "" : overlay}</g>`;
  const headG = armsOnly ? "" : `<g transform="translate(0 ${f(neckY)}) scale(${kh})">${neckHead}</g>`;
  const lean = o.lean || 0;
  const op = o.opacity ?? 1;
  const svg = `<g transform="translate(${f(o.x)} ${f(o.y)}) scale(${s}) rotate(${lean})" ${op < 1 ? `opacity="${f(op)}"` : ""}>${bodyG}${headG}</g>`;
  return { svg, hands };
}

// =====================================================================
//                      RAKETA
// =====================================================================
// lokalne koordinate: tlo y=0, visina ~1000, Ĺˇirina 300. opts: s, x, y, rot, door(0..1), plume(0..1), rope
export function rocket(o) {
  const s = o.s ?? 1, ls = LINE / (s * (o.ps ?? 1));
  const id = o.id || "r";
  const BODY = `M -150 -160 L -150 -650 C -150 -820 -80 -930 0 -1000 C 80 -930 150 -820 150 -650 L 150 -160 Q 150 -100 110 -96 L -110 -96 Q -150 -100 -150 -160 Z`;
  let g = "";
  // pogon / plamen (mekani, bez vatre po liku)
  if (o.plume > 0.01) {
    const L = 230 * o.plume;
    g += `<path d="M -62 -92 Q -92 ${f(-92 + L * 0.5)} 0 ${f(-92 + L)} Q 92 ${f(-92 + L * 0.5)} 62 -92 Z" fill="url(#plume)"/>`;
    g += `<ellipse cx="0" cy="-86" rx="${f(70 * Math.min(1, o.plume * 1.5))}" ry="18" fill="#FFF7E6" opacity="0.8"/>`;
  }
  // noge (boÄŤne iza tijela)
  const legCol = "#C3CCDB", pad = "#9FABC0";
  const sideLeg = (sx) => Ln([[sx * 105, -310], [sx * 230, -14]], 22, legCol, ls) + Ln([[sx * 140, -420], [sx * 205, -120]], 9, "#AAB5C9", ls * 0.8) +
    Ae(sx * 242, -6, 40, 10, pad, ls);
  g += sideLeg(-1) + sideLeg(1);
  // sapnica
  g += A(`M -64 -100 L -84 -58 Q 0 -44 84 -58 L 64 -100 Z`, "#6F7A93", ls);
  // tijelo
  g += A(BODY, "#F8FAFD", ls);
  g += `<clipPath id="${id}bc"><path d="${BODY}"/></clipPath>`;
  g += `<g clip-path="url(#${id}bc)">`;
  g += `<rect x="-150" y="-1010" width="300" height="920" fill="url(#rsh)"/>`;
  // Ĺˇavovi dizajnerskog predmeta
  g += Th(`M -150 -312 Q 0 -296 150 -312`, "#CBD3E1", 3);
  g += Th(`M -150 -650 Q 0 -634 150 -650`, "#CBD3E1", 3);
  // tirkizna pruga
  g += `<path d="M -150 -556 Q 0 -534 150 -556 L 150 -500 Q 0 -478 -150 -500 Z" fill="${TEAL}"/>`;
  g += Th(`M -150 -556 Q 0 -534 150 -556`, OUT, ls) + Th(`M -150 -500 Q 0 -478 150 -500`, OUT, ls);
  g += `</g>`;
  // prozori
  const win = (cy, r) => Ae(0, cy, r + 9, r + 9, "#DCE3EF", ls) + Ae(0, cy, r, r, "#15244B", ls) +
    `<path d="M ${-r * 0.6} ${cy - r * 0.15} A ${r * 0.62} ${r * 0.62} 0 0 1 ${-r * 0.1} ${cy - r * 0.6}" fill="none" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="${f(Math.max(3, r * 0.12))}" stroke-linecap="round"/>`;
  g += win(-730, 52) + win(-846, 36);
  // vrata (okrugla, ravna s tijelom)
  const dcy = o.doorY ?? -200, dr = o.doorR ?? 88;
  const open = o.door || 0;
  g += Ae(0, dcy, dr + 12, dr + 12, "#DCE3EF", ls);
  if (open > 0.001) {
    g += Ae(0, dcy, dr, dr, "#0C1427", ls);
    g += `<ellipse cx="0" cy="${dcy + dr * 0.45}" rx="${dr * 0.75}" ry="${dr * 0.2}" fill="#1A2748"/>`;
    // vrata se klize u stranu i okreÄ‡u (hinge lijevo)
    const rx = Math.max(6, dr * (1 - open));
    const cx = -dr * open * 1.02;
    if (open < 0.999) g += Ae(cx, dcy, rx, dr, "#F1F5FB", ls) + Ae(cx + rx * 0.2, dcy, rx * 0.35, dr * 0.5, "#E1E8F3", ls * 0.6);
    else g += Ln([[-dr - 10, dcy - dr * 0.8], [-dr - 10, dcy + dr * 0.8]], 10, "#F1F5FB", ls);
  } else {
    g += Ae(0, dcy, dr, dr, "#F1F5FB", ls);
    g += Ae(0, dcy, dr * 0.62, dr * 0.62, "#E5EBF5", ls * 0.7);
    g += Ln([[dr * 0.22, dcy], [dr * 0.52, dcy]], 8, "#B9C4D6", ls * 0.7);
  }
  // prednja noga (treÄ‡a)
  g += Ln([[0, -96], [0, 6]], 24, legCol, ls) + Ae(0, 18, 38, 10, pad, ls);
  if (o.shadow !== false) { /* sjena se crta izvana */ }
  const rot = o.rot || 0;
  return `<g transform="translate(${f(o.x)} ${f(o.y)}) rotate(${f(rot)}) scale(${s})">${g}</g>`;
}

export function toLocal(wx, wy, o) {
  // svijet -> lokalno za personFront (s, lean oko stopala)
  const s = o.s ?? 1, kb = o.kb ?? 1;
  let dx = (wx - o.x) / s, dy = (wy - o.y) / s;
  const a = (-(o.lean || 0) * Math.PI) / 180;
  const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
  return [rx / kb, ry / kb];
}

