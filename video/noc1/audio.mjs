// Zvuk noći 1: glas + autobus + efekti + glazba (sintetizirano) -> noc1/build/audio.wav
import fs from "node:fs";
import path from "node:path";
import { decodeToF32, SR } from "../util.mjs";
import { HERE, DUR, ON, SPEECH, TL, DIE1, FLICK0, DIE2, DRV_OFF } from "./timeline.mjs";
import { LINES } from "./tts.mjs";

const N = Math.round(DUR * SR);
const voice = new Float32Array(N), amb = new Float32Array(N), sfx = new Float32Array(N), mus = new Float32Array(N);
const TAU = Math.PI * 2;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
let seed = 777;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };

function biquad(x, type, fc, q = 0.707) {
  const w0 = (TAU * fc) / SR, cw = Math.cos(w0), al = Math.sin(w0) / (2 * q);
  let b0, b1, b2; const a0 = 1 + al; let a1 = -2 * cw, a2 = 1 - al;
  if (type === "lp") { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
  else if (type === "hp") { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
  else { b0 = al; b1 = 0; b2 = -al; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
const noise = (d) => { const a = new Float32Array(Math.floor(d * SR)); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
const envAD = (n, att, dec) => { const e = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; e[i] = cl(t / att) * Math.exp(-t / dec); } return e; };
const envSin = (n, pw = 1) => { const e = new Float32Array(n); for (let i = 0; i < n; i++) e[i] = Math.pow(Math.sin((Math.PI * i) / n), pw); return e; };
const mul = (a, e) => { for (let i = 0; i < a.length; i++) a[i] *= e[i] ?? 0; return a; };
function put(buf, t0, a, g = 1) { const o = Math.round(t0 * SR); for (let i = 0; i < a.length; i++) { const j = o + i; if (j >= 0 && j < N) buf[j] += a[i] * g; } }
function sine(d, f0, f1 = f0) { const n = Math.floor(d * SR), a = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { ph += (TAU * (f0 + (f1 - f0) * (i / n))) / SR; a[i] = Math.sin(ph); } return a; }

// ---------- autobus ----------
// brzina: vozi do vrata, koči, stoji; motor se ugasi kad nestane šofer
const speedAt = (t) => (t < TL.doors ? 1 : t < TL.doors + 1.4 ? 1 - (t - TL.doors) / 1.4 : 0);
const engineOn = (t) => (t < DRV_OFF ? 1 : 0);
{
  const rum = biquad(biquad(noise(DUR), "lp", 140), "lp", 140);
  const hiss = biquad(biquad(noise(DUR), "bp", 2600, 0.6), "lp", 5000);
  let ph1 = 0, ph2 = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR, v = speedAt(t), on = engineOn(t);
    const close = t >= TL.phone && t < TL.aisle1 ? 0.6 : 1;
    const f = 34 + 16 * v;
    ph1 += (TAU * f) / SR; ph2 += (TAU * f * 2) / SR;
    const lump = 0.75 + 0.25 * Math.sin(TAU * (v > 0.1 ? 9 : 6.5) * t);
    const eng = (Math.sin(ph1) * 0.5 + Math.sin(ph2) * 0.22) * lump + rum[i] * (2.4 + 2.5 * v);
    amb[i] = on * close * (eng * (0.07 + 0.04 * v) + hiss[i] * 0.03 * v);
  }
}
// kočenje i zrak
{ const a = biquad(noise(1.4), "bp", 3800, 0.9); const e = new Float32Array(a.length); for (let i = 0; i < a.length; i++) e[i] = Math.sin((Math.PI * i) / a.length) ** 1.5; put(sfx, TL.doors, mul(a, e), 0.08); }
{ const a = biquad(noise(0.9), "hp", 2500); put(sfx, TL.doors + 1.45, mul(a, envAD(a.length, 0.01, 0.35)), 0.12); }

// ---------- efekti ----------
function click(t, g = 0.3) {
  const a = biquad(noise(0.04), "hp", 1800); put(sfx, t, mul(a, envAD(a.length, 0.0005, 0.006)), g);
  put(sfx, t, mul(sine(0.09, 140, 60), envAD(Math.floor(0.09 * SR), 0.001, 0.025)), g * 0.8);
}
function buzz(t0, d, g, f = 100) {
  const n = Math.floor(d * SR), a = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { ph += (TAU * f) / SR; const s = (ph / TAU) % 1; a[i] = (s * 2 - 1) * 0.5 + Math.sin(ph * 3) * 0.2; }
  put(sfx, t0, biquad(a, "lp", 1800), g);
}
function crackle(t0, d, g) {
  const a = noise(d); for (let i = 0; i < a.length; i++) a[i] *= rnd() > 0.9 ? 1 : 0.05;
  put(sfx, t0, biquad(a, "bp", 3000, 0.7), g);
}
function thump(t, g = 0.5, f0 = 70, f1 = 32, d = 0.5) { put(sfx, t, mul(sine(d, f0, f1), envAD(Math.floor(d * SR), 0.004, d / 4)), g); }
function beep(t, f, d, g) { const n = Math.floor(d * SR); const s = sine(d, f); const e = new Float32Array(n); for (let i = 0; i < n; i++) e[i] = cl(i / (0.004 * SR)) * cl((n - i) / (0.01 * SR)); put(sfx, t, mul(s, e), g); }
function whoosh(t0, d, g, fa, fb) {
  const n = Math.floor(d * SR), out = new Float32Array(n), src = noise(d), B = 2048;
  for (let s = 0; s < n; s += B) { const seg = biquad(src.subarray(s, Math.min(n, s + B + 512)), "bp", fa + (fb - fa) * (s / n), 0.9); for (let i = 0; i < B && s + i < n; i++) out[s + i] = seg[i] * 2; }
  put(sfx, t0, mul(out, envSin(n, 1.6)), g);
}

// zujanje toplih svjetala dok voze
for (let k = 0; k < 7; k++) {
  const end = DIE1[k] ?? TL.doors;
  if (k === 6 || k < 6) buzz(TL.aisle1, end - TL.aisle1, 0.006, 100 + k * 0.7);
}
for (let k = 0; k < 7; k++) { crackle(DIE1[k] - 0.35, 0.35, 0.055); click(DIE1[k], 0.38); }

// obavijest
beep(TL.warn, 1318.5, 0.09, 0.16); beep(TL.warn + 0.12, 987.8, 0.16, 0.16);
thump(TL.warn, 0.45, 90, 40, 0.6);
crackle(TL.warn, 0.16, 0.12);
{ const d = 6.5, n = Math.floor(d * SR), s = sine(d, 987.8, 975); const e = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; e[i] = cl(t / 0.3) * Math.exp(-t / 2.8); } put(mus, TL.warn + 0.25, biquad(mul(s, e), "lp", 1400), 0.03); }

// vrata
beep(TL.doorJolt - 0.1, 2100, 0.08, 0.06); beep(TL.doorJolt + 0.4, 2100, 0.08, 0.06); beep(TL.doorJolt + 0.9, 2100, 0.08, 0.06);
{ const a = biquad(noise(0.5), "bp", 1500, 0.8); put(sfx, TL.doorJolt, mul(a, envAD(a.length, 0.01, 0.12)), 0.12); }
thump(TL.doorJolt + 0.02, 0.35, 120, 60, 0.25); click(TL.doorJolt + 0.22, 0.25); thump(TL.doorJolt + 0.22, 0.3, 160, 80, 0.2);

// neonke se upale
thump(TL.slam, 0.7, 75, 30, 0.9); click(TL.slam, 0.4); click(TL.slam + 0.16, 0.25); click(TL.slam + 0.22, 0.2);
crackle(TL.slam, 0.3, 0.1);
buzz(TL.slam + 0.25, TL.aisle2 - TL.slam - 0.25 + 3.2, 0.012, 100);
// sjedalo škripi kad se okrene
{ const a = biquad(noise(0.8), "bp", 520, 3); for (let i = 0; i < a.length; i++) a[i] *= 0.5 + 0.5 * Math.sin((TAU * 23 * i) / SR); put(sfx, TL.drvBack + 0.7, mul(a, envSin(a.length, 1.2)), 0.1); }
// drugo gašenje
for (const d of DIE2) { crackle(d - 0.3, 0.3, 0.05); click(d, 0.34); }
// šofer nestane
crackle(TL.drvGone + 0.35, DRV_OFF - TL.drvGone - 0.35, 0.08);
click(DRV_OFF, 0.4); thump(DRV_OFF, 0.9, 60, 22, 1.8);
// mobitel se ugasi
click(TL.phoneOff, 0.15);
// završni ekran
whoosh(TL.card - 0.25, 0.6, 0.12, 300, 2400);
for (const [t, f] of [[ON[18] - 0.05, 520], [ON[18] + 0.75, 440], [ON[18] + 1.9, 660]]) { put(sfx, t, mul(sine(0.22, f * 1.4, f * 0.6), envAD(Math.floor(0.22 * SR), 0.002, 0.05)), 0.22); click(t, 0.08); }

// ---------- glazba: kutija koja svira krivu uspavanku, čuje se i ispod glasa ----------
function bell(t, f, g) {
  const d = 1.35, n = Math.floor(d * SR);
  for (const [m, a, dec] of [[1, 1, 0.42], [2.76, 0.38, 0.22], [5.4, 0.16, 0.12]]) {
    put(mus, t, mul(sine(d, f * m), envAD(n, 0.003, dec)), g * a);
  }
}
const BOX = [293.66, 349.23, 440.0, 466.16, 440.0, 369.99, 311.13, 349.23];
const BEAT = 0.56;
const quietLine = (t) => t >= ON[13] - 0.08 && t < ON[13] + SPEECH[13].len + 0.5;
for (let t = 0.15, n = 0; t < DUR - 0.3; t += BEAT, n++) {
  if (quietLine(t)) continue;
  const drop = t >= TL.aisle2 ? Math.pow(2, -2 / 12) : 1;
  const g = (t < 1.2 ? 0.55 : 1) * (t > TL.card ? 0.85 : 1);
  const note = BOX[n % BOX.length] * drop;
  bell(t, note, 0.18 * g);
  bell(t + 0.02, note * Math.pow(2, 1 / 12), 0.045 * g);
  if (n % 2 === 0) bell(t, 98 * drop, 0.04 * g);
  put(mus, t, mul(sine(0.18, 62 * drop, 49 * drop), envAD(Math.floor(0.18 * SR), 0.006, 0.07)), 0.08 * g);
}
// tanki disonantni ton, cijelo vrijeme osim rečenice šofera
{
  const n = N, air = new Float32Array(n);
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p1 += (TAU * 185) / SR; p2 += (TAU * 196) / SR;
    const e = quietLine(t) ? 0 : 0.055 * (0.7 + 0.3 * Math.sin(TAU * 0.07 * t));
    air[i] = (Math.sin(p1) + Math.sin(p2) * 0.85) * e;
  }
  const hp = biquad(air, "hp", 140);
  for (let i = 0; i < n; i++) mus[i] += hp[i];
}
// uspon prije nego svjetla udare
{
  const d = 1.15, s = sine(d, 160, 880), e = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) e[i] = (i / s.length) ** 1.6;
  put(mus, TL.slam - d, mul(s, e), 0.28);
}
function heart(t, g) { thump(t, g, 58, 34, 0.35); thump(t + 0.16, g * 0.55, 55, 32, 0.28); }
for (let t = TL.aisle1 + 0.2; t < TL.doors - 0.2; t += BEAT) heart(t, 0.22);
for (let t = TL.aisle2 + 0.1; t < DRV_OFF - 0.1; t += BEAT * 0.75) heart(t, 0.26);

// ---------- glas ----------
const NCHAIN = "highpass=f=100,equalizer=f=2800:t=q:w=1.3:g=4.5,equalizer=f=5200:t=q:w=1:g=2,acompressor=threshold=-18dB:ratio=2.2:attack=5:release=90:makeup=2,alimiter=limit=0.92";
const DCHAIN = "highpass=f=90,equalizer=f=2800:t=q:w=1.1:g=3.5,equalizer=f=5000:t=q:w=1:g=1.5,acompressor=threshold=-18dB:ratio=2:attack=8:release=100:makeup=1.5,alimiter=limit=0.9";
const venv = new Float32Array(N);
for (const l of LINES) {
  const v = decodeToF32(path.join(HERE, `build/voice/${String(l.id).padStart(2, "0")}.mp3`), l.who === "D" ? DCHAIN : NCHAIN);
  const fa = Math.floor(0.01 * SR);
  for (let k = 0; k < fa && k < v.length; k++) { v[k] *= k / fa; v[v.length - 1 - k] *= k / fa; }
  put(voice, ON[l.id] - SPEECH[l.id].off, v, 1);
}
{ let e = 0; for (let i = 0; i < N; i++) { const a = Math.abs(voice[i]); e = a > e ? e + (a - e) * 0.01 : e * 0.99993; venv[i] = e; } }

// ---------- miks ----------
const out = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const duck = 1 - 0.38 * cl(venv[i] * 3);
  const bed = sfx[i] * 0.65 + amb[i] * 0.38 + mus[i] * duck * 1.15;
  out[i] = voice[i] * 1.2 + 0.7 * Math.tanh(bed / 0.7);
}
let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(out[i]));
const norm = 0.89 / peak;
for (let i = 0; i < N; i++) out[i] *= norm;
const rms = (a, s, e) => { let q = 0; for (let i = Math.round(s * SR); i < Math.round(e * SR); i++) q += a[i] * a[i]; return Math.sqrt(q / ((e - s) * SR)).toFixed(4); };
fs.writeFileSync(path.join(HERE, "build/audio.log"), `peak ${peak.toFixed(3)} norm ${norm.toFixed(3)} voice ${rms(voice, 0, DUR)} amb ${rms(amb, 0, 20)} mus ${rms(mus, 17, 25)} sfx ${rms(sfx, 17, 25)}\n`);

const pcm = Buffer.alloc(44 + N * 2);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + N * 2, 4); pcm.write("WAVE", 8); pcm.write("fmt ", 12);
pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
pcm.write("data", 36); pcm.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) pcm.writeInt16LE(Math.round(cl(out[i], -1, 1) * 32767), 44 + i * 2);
fs.writeFileSync(path.join(HERE, "build/audio.wav"), pcm);
