import {
  W, H, OUT, LINE, TEAL, TEAL_D, f, clamp, lerp, seg, sm, eio, eout, ein, ease, key,
  A, Ae, Ar, Ln, Th, Fl, rect, ik, groundShadow, SK, SK2,
} from "./art.mjs";

// =====================================================================
// PROFIL (Marinko hoda na prstima) - gleda udesno
// o: x,y (tlo ispod kuka), s, lean (stupnjevi naprijed), footN/footF: {x,y,ang} (pivot nožnog prsta, lokalno)
//    handN/handF: [x,y] lokalno; eyes{blink}
// =====================================================================
const SH_C = { shirt: TEAL, shirtShade: TEAL_D, pants: "#434B59", shoe: "#F6F8FC", sole: "#CDD5E2", hair: "#171B28", hairHi: "#2D3752" };

function shoeSide(pivot, ang, ls) {
  const d = `M 0 -7 Q 0 0 -9 0 L -70 0 Q -80 0 -80 -9 L -80 -34 Q -80 -42 -70 -42 L -50 -42 Q -34 -40 -24 -24 L -8 -17 Q 0 -14 0 -7 Z`;
  return `<g transform="translate(${f(pivot[0])} ${f(pivot[1])}) rotate(${f(ang)})">` +
    A(d, SH_C.shoe, ls) + `<path d="M -80 -9 L 0 -9 L 0 -7 Q 0 0 -9 0 L -70 0 Q -80 0 -80 -9 Z" fill="${SH_C.sole}"/>` +
    Th("M -34 -26 Q -22 -26 -14 -19", SH_C.sole, 3) + `</g>`;
}
function ankleOf(pivot, ang) {
  const a = (ang * Math.PI) / 180, x = -56, y = -32;
  return [pivot[0] + x * Math.cos(a) - y * Math.sin(a), pivot[1] + x * Math.sin(a) + y * Math.cos(a)];
}

export function personSide(o) {
  const s = o.s ?? 1, ls = LINE / s;
  const c = SH_C;
  const hip = [0, -300 - (o.bob || 0)];
  const fN = o.footN, fF = o.footF;
  const aN = ankleOf([fN.x, fN.y], fN.ang), aF = ankleOf([fF.x, fF.y], fF.ang);
  const lN = ik(hip[0], hip[1], aN[0], aN[1], 140, 138, -1);
  const lF = ik(hip[0], hip[1], aF[0], aF[1], 140, 138, -1);
  const lean = o.lean ?? 6;
  const SHx = 0, SHy = -478 - (o.bob || 0);
  // gornji dio tijela rotira oko kuka
  const ur = (p) => { const a = (lean * Math.PI) / 180; const dx = p[0] - hip[0], dy = p[1] - hip[1]; return [hip[0] + dx * Math.cos(a) - dy * Math.sin(a), hip[1] + dx * Math.sin(a) + dy * Math.cos(a)]; };
  const sh = ur([SHx, SHy]);
  const hN = o.handN || [34, -312], hF = o.handF || [20, -330];
  const rN = ik(sh[0], sh[1], hN[0], hN[1], 112, 104, -1);
  const rF = ik(sh[0], sh[1], hF[0], hF[1], 112, 104, -1);
  let g = "";
  const legDark = "#3A414E";
  // daleka ruka
  g += Ln([sh, [rF.ex, rF.ey], [rF.hx, rF.hy]], 28, SK2, ls) + Ae(rF.hx + 4, rF.hy + 6, 15, 16, SK2, ls);
  // daleka noga
  g += Ln([hip, [lF.ex, lF.ey], [lF.hx, lF.hy]], 48, legDark, ls) + shoeSide([fF.x, fF.y], fF.ang, ls);
  // torzo + glava (rotirano)
  const tor = `M -40 -468 Q -46 -494 -18 -496 L 24 -496 Q 48 -492 46 -466 L 40 ${hip[1] + 6} Q 0 ${hip[1] + 18} -38 ${hip[1] + 6} Z`;
  g += A(`M -40 ${hip[1] - 34} L 40 ${hip[1] - 34} L 40 ${hip[1] + 22} Q 0 ${hip[1] + 40} -40 ${hip[1] + 22} Z`, c.pants, ls);
  const upper = `<g transform="rotate(${lean} ${hip[0]} ${hip[1]})">` +
    A(tor, c.shirt, ls) +
    `<clipPath id="${o.id}tc"><path d="${tor}"/></clipPath><g clip-path="url(#${o.id}tc)"><path d="M -40 -500 L -10 -500 L -14 -270 L -50 -270 Z" fill="${c.shirtShade}" opacity="0.4"/></g>` +
    Ar(-15, -520, 32, 40, 8, SK2, ls) +
    `<g transform="translate(6 -492)">${headSide(o, ls)}</g></g>`;
  // bliža noga PRIJE torza? noga bliža ide preko kuka
  g += upper;
  g += Ln([hip, [lN.ex, lN.ey], [lN.hx, lN.hy]], 52, c.pants, ls) + shoeSide([fN.x, fN.y], fN.ang, ls);
  // bliža ruka
  g += Ln([sh, [rN.ex, rN.ey], [rN.hx, rN.hy]], 30, SK, ls);
  const ux = rN.ex - sh[0], uy = rN.ey - sh[1], L = Math.hypot(ux, uy) || 1, dx = ux / L, dy = uy / L, nx = -dy, ny = dx, r = 22;
  const C = [sh[0] + dx * L * 0.66, sh[1] + dy * L * 0.66];
  g += A(`M ${f(sh[0] + nx * r)} ${f(sh[1] + ny * r)} L ${f(C[0] + nx * r)} ${f(C[1] + ny * r)} L ${f(C[0] - nx * r)} ${f(C[1] - ny * r)} L ${f(sh[0] - nx * r)} ${f(sh[1] - ny * r)} A ${r} ${r} 0 0 0 ${f(sh[0] + nx * r)} ${f(sh[1] + ny * r)} Z`, c.shirt, ls);
  g += Ae(rN.hx + 4, rN.hy + 6, 16, 17, SK, ls);
  return `<g transform="translate(${f(o.x)} ${f(o.y)}) scale(${s})" ${o.opacity < 1 ? `opacity="${f(o.opacity)}"` : ""}>${g}</g>`;
}

function headSide(o, ls) {
  const cy = -93, bl = (o.eyes && o.eyes.blink) || 0;
  const face = `M -66 -100 C -68 -158 -30 -176 8 -172 C 44 -168 62 -148 62 -122 L 66 -106 C 74 -98 80 -90 80 -86 C 80 -80 70 -78 66 -76 L 64 -64 Q 66 -58 62 -54 Q 66 -46 62 -38 C 58 -22 40 -14 14 -16 C -26 -18 -62 -44 -66 -100 Z`;
  let g = A(face, SK, ls);
  g += Ae(-14, -86, 10, 15, SK, ls * 0.9);
  g += `<ellipse cx="36" cy="-98" rx="5.6" ry="${f(9.5 * (1 - bl) + 1.2)}" fill="#121828"/>`;
  g += Th("M 22 -119 Q 38 -124 52 -119", "#171B28", 5.2);
  g += Th("M 52 -50 Q 58 -48 62 -52", "#8A4B3A", 4);
  g += A(`M -70 -96 C -78 -166 -30 -192 6 -190 L 14 -204 L 28 -192 L 40 -204 L 48 -186 C 70 -176 72 -148 64 -128 L 52 -134 L 44 -122 L 28 -136 L 12 -124 C -10 -128 -28 -118 -38 -96 L -44 -66 C -60 -68 -68 -80 -70 -96 Z`, SH_C.hair, ls);
  g += Th("M -30 -180 Q -4 -194 30 -184", SH_C.hairHi, 4.2);
  return g;
}

// =====================================================================
// pas + kućica
// =====================================================================
export function dog(o) {
  const s = o.s ?? 1, ls = LINE / s;
  const eye = o.eye || 0; // 0 zatvoreno ... 1 otvoreno
  const br = Math.sin((o.t || 0) * 2.4) * 1.6;
  let g = "";
  const fur = "#C9A073", furD = "#A57B52", ear = "#7B573A";
  g += Th(`M -120 -34 Q -168 -50 -160 -92`, furD, 20);                       // rep
  g += A(`M -130 -6 Q -138 -86 -60 -92 Q ${20} ${-100 + br} 78 -64 Q 112 -30 100 -6 Z`, fur, ls);
  g += A(`M -70 -4 Q -60 -40 -10 -44 L 40 -44 L 30 -4 Z`, "#D9B58B", ls);     // trbuh/svjetlija
  g += Ae(106, -38, 46, 40, fur, ls);                                           // glava
  g += A(`M 96 -62 Q 78 -62 70 -26 Q 72 -2 96 -20 Z`, ear, ls);                // uho
  g += Ae(142, -28, 26, 20, "#E3C79F", ls) + Ae(160, -34, 8, 6, "#1B2236", ls * 0.6); // njuška i nos
  if (eye < 0.15) g += Th(`M 112 -50 Q 124 -44 134 -50`, "#241A14", 4);
  else g += Ae(124, -50, 7.5, 7.5 * Math.min(1, eye * 1.2), "#FFFFFF", ls * 0.6) + Ae(125, -50, 4.2, 4.2 * Math.min(1, eye * 1.2), "#1B2236", 0.01);
  g += A(`M 70 -10 Q 112 -2 150 -8 L 150 4 L 70 4 Z`, "#D9B58B", ls);          // šape
  return `<g transform="translate(${f(o.x)} ${f(o.y)}) scale(${o.flip ? -s : s} ${s})">${g}</g>`;
}
export function doghouse(o) {
  const s = o.s ?? 1, ls = LINE / s;
  let g = "";
  g += A(`M -140 0 L -140 -190 L 140 -190 L 140 0 Z`, "#223A6F", ls);
  g += A(`M -170 -180 L 0 -300 L 170 -180 Z`, "#2C4786", ls);
  g += `<path d="M -26 0 L -26 -70 A 26 26 0 0 1 26 -70 L 26 0 Z" fill="#0B142B"/>`;
  g += `<path d="M -26 0 L -26 -70 A 26 26 0 0 1 26 -70 L 26 0" fill="none" stroke="${OUT}" stroke-width="${f(ls * 2)}"/>`;
  return `<g transform="translate(${f(o.x)} ${f(o.y)}) scale(${s})">${g}</g>`;
}

// ograda
export function fence(x0, x1, y, h, s = 1) {
  const ls = LINE / s;
  let g = "";
  g += Ln([[x0, y - h * 0.72], [x1, y - h * 0.72]], 12, "#27407D", ls, "butt");
  g += Ln([[x0, y - h * 0.28], [x1, y - h * 0.28]], 12, "#27407D", ls, "butt");
  for (let x = x0 + 14; x < x1; x += 52) g += A(`M ${x - 12} ${y} L ${x - 12} ${y - h + 10} L ${x} ${y - h} L ${x + 12} ${y - h + 10} L ${x + 12} ${y} Z`, "#2E4B92", ls);
  return g;
}

// vila u pozadini (bez prozora s upaljenim svjetlom)
export function villa(y) {
  let g = "";
  g += `<rect x="60" y="${y - 330}" width="960" height="330" fill="#112145"/>`;
  g += `<rect x="40" y="${y - 350}" width="1000" height="26" fill="#1B3166"/>`;
  g += `<rect x="130" y="${y - 270}" width="300" height="200" fill="#0A1530"/>`;
  g += `<path d="M 130 ${y - 270} L 260 ${y - 270} L 130 ${y - 130} Z" fill="#fff" opacity="0.05"/>`;
  g += `<rect x="650" y="${y - 270}" width="300" height="200" fill="#0A1530"/>`;
  g += `<path d="M 650 ${y - 270} L 780 ${y - 270} L 650 ${y - 130} Z" fill="#fff" opacity="0.05"/>`;
  g += `<rect x="480" y="${y - 190}" width="120" height="190" fill="#0A1530"/>`;
  // živice (tamno plave, bez tirkiza)
  g += `<g fill="#0E2147"><rect x="40" y="${y - 70}" width="360" height="70" rx="30"/><rect x="680" y="${y - 70}" width="360" height="70" rx="30"/></g>`;
  return g;
}

// ---------- oblaci ----------
export function cloud(x, y, k, fill = "#3A5090", op = 1) {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${k})" opacity="${op}"><path d="M -220 0 Q -230 -70 -150 -80 Q -130 -150 -50 -130 Q 20 -190 100 -120 Q 190 -130 200 -50 Q 250 -20 220 0 Z" fill="${fill}"/>` +
    `<path d="M -150 -80 Q -120 -60 -90 -70" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="6" stroke-linecap="round"/></g>`;
}

// ---------- majica na užetu ----------
export function shirtTee(x, y, rot, s = 1) {
  const ls = LINE / s;
  const d = `M -50 -6 L -92 12 L -76 60 L -50 48 L -50 176 L 50 176 L 50 48 L 76 60 L 92 12 L 50 -6 Q 0 22 -50 -6 Z`;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${s})">` +
    A(d, "#F6F8FC", ls) + `<path d="M 24 -2 L 24 176 L 50 176 L 50 48 L 76 60 L 92 12 L 50 -6 Z" fill="#8FA2C4" opacity="0.22"/>` +
    Ln([[-50, -6], [-10, -22]], 8, "#E3E9F3", ls * 0.8) + `</g>`;
}

// ---------- moljac ----------
export function moth(x, y, ph, k = 1, rot = 0) {
  const flap = Math.abs(Math.cos(ph)); // 0..1
  const ls = LINE / k;
  const wing = (sx) => `<g transform="scale(${sx} 1) rotate(-22)">` +
    A(`M 0 -4 Q 30 -40 50 -14 Q 50 12 8 10 Z`, "#E4D8B8", ls * 0.8) + `</g>`;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${k})">` +
    `<g transform="scale(${f(0.25 + 0.75 * flap)} 1)">${wing(1)}${wing(-1)}</g>` +
    Ae(0, 2, 6, 17, "#BBAA84", ls * 0.8) + Th("M -2 -14 Q -10 -30 -16 -30", OUT, 2.5) + Th("M 2 -14 Q 10 -30 16 -30", OUT, 2.5) + `</g>`;
}

// ---------- novčanik ----------
export function wallet(cx, cy, open) {
  // open 0..1  (0 zatvoren, 1 otvoren i prazan)
  let g = "";
  const u = clamp(open);
  if (u < 0.5) {
    const w = 120 * (1 - u * 2 * 0.92);
    g += Ar(cx - w / 2, cy - 44, w, 88, 14, "#4A3D36");
    g += `<rect x="${f(cx - w / 2 + 4)}" y="${f(cy - 8)}" width="${f(Math.max(0, w - 8))}" height="6" fill="#5E4F46" opacity="0.9"/>`;
  } else {
    const k = (u - 0.5) * 2, w = 230 * (0.2 + 0.8 * k);
    g += Ar(cx - w / 2, cy - 48, w, 96, 14, "#4A3D36");
    g += `<rect x="${f(cx - w / 2 + 8)}" y="${f(cy - 40)}" width="${f(Math.max(0, w - 16))}" height="80" rx="8" fill="#EADFD2"/>`;
    g += Th(`M ${f(cx)} ${f(cy - 40)} L ${f(cx)} ${f(cy + 40)}`, "#C9BCAB", 3);
    if (k > 0.6) {
      g += Th(`M ${f(cx - w / 2 + 20)} ${f(cy - 14)} L ${f(cx - 14)} ${f(cy - 14)}`, "#CFC2B1", 3);
      g += Th(`M ${f(cx + 14)} ${f(cy - 14)} L ${f(cx + w / 2 - 20)} ${f(cy - 14)}`, "#CFC2B1", 3);
    }
  }
  return g;
}

// ---------- šalica ----------
export function cup(x, y, rot, s = 1) {
  const ls = LINE / s;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${s})">` +
    Th(`M 56 -14 Q 110 -14 104 28 Q 98 62 54 58`, OUT, 14 + ls * 2) +
    Th(`M 56 -14 Q 110 -14 104 28 Q 98 62 54 58`, "#F2F5FA", 14) +
    A(`M -62 -40 L 62 -40 L 52 70 Q 0 82 -52 70 Z`, "#F7F9FC", ls) +
    `<path d="M 28 -40 L 62 -40 L 52 70 Q 36 74 22 76 Z" fill="#8FA2C4" opacity="0.22"/>` +
    `<ellipse cx="0" cy="-40" rx="62" ry="12" fill="#2A1F1A" stroke="${OUT}" stroke-width="${f(ls * 2)}"/>` +
    `</g>`;
}

// ---------- mobitel ----------
export function phoneFrame(cx, cy, k) {
  // ekran 744x1500, tijelo 800x1560
  const bw = 800, bh = 1560, sw = 744, sh = 1504;
  const ls = LINE / k;
  let g = `<g transform="translate(${f(cx)} ${f(cy)}) scale(${k})">`;
  g += `<ellipse cx="0" cy="${bh / 2 + 36}" rx="${bw * 0.5}" ry="40" fill="url(#shd)" opacity="0.7"/>`;
  g += Ar(-bw / 2, -bh / 2, bw, bh, 96, "#1A2236", ls);
  g += Ar(-sw / 2, -sh / 2, sw, sh, 72, "#F7F9FC", ls * 0.6);
  return g; // otvoreni <g> - zatvara pozivatelj
}
