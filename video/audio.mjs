// Zvuk: glas (obrađen) + sintetizirani čisti SFX + 60 Hz bas  ->  build/audio.wav
import fs from "node:fs";
import { decodeToF32, SR } from "./util.mjs";

const DUR = 34;
const N = DUR * SR;
const sfx = new Float32Array(N);
const voice = new Float32Array(N);
const bass = new Float32Array(N);

// ---------- pomoćno ----------
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const TAU = Math.PI * 2;

function biquad(x, type, fc, q = 0.707) {
  const w0 = (TAU * fc) / SR, cw = Math.cos(w0), al = Math.sin(w0) / (2 * q);
  let b0, b1, b2, a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al;
  if (type === "lp") { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
  else if (type === "hp") { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
  else { b0 = al; b1 = 0; b2 = -al; } // bp
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
const noise = (dur) => { const a = new Float32Array(Math.floor(dur * SR)); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
// omotnica: attack, decay (eksponencijalno)
const envAD = (n, att, dec) => { const e = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; e[i] = clamp(t / att) * Math.exp(-t / dec); } return e; };
// omotnica sinus (mekani početak i kraj)
const envSin = (n, pw = 1) => { const e = new Float32Array(n); for (let i = 0; i < n; i++) e[i] = Math.pow(Math.sin((Math.PI * i) / n), pw); return e; };
function mul(a, e) { for (let i = 0; i < a.length; i++) a[i] *= e[i] ?? 0; return a; }
function put(buf, t0, a, g = 1) {
  const o = Math.round(t0 * SR);
  for (let i = 0; i < a.length; i++) { const j = o + i; if (j >= 0 && j < buf.length) buf[j] += a[i] * g; }
}
function sine(dur, f0, f1 = f0) {
  const n = Math.floor(dur * SR), a = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const f = f0 + (f1 - f0) * (i / n); ph += (TAU * f) / SR; a[i] = Math.sin(ph); }
  return a;
}
// šum s pomičnim pojasnim filtrom (blok po blok)
function sweepNoise(dur, fa, fb, q = 1.2) {
  const n = Math.floor(dur * SR), out = new Float32Array(n), src = noise(dur);
  const B = 2048;
  for (let s = 0; s < n; s += B) {
    const f = fa + (fb - fa) * (s / n);
    const seg = biquad(src.subarray(s, Math.min(n, s + B + 512)), "bp", f, q);
    for (let i = 0; i < B && s + i < n; i++) out[s + i] = seg[i] * 2.2;
  }
  return out;
}

// ---------- SFX ----------
function whoosh(t0, dur, g, fa = 500, fb = 1800) {
  const a = sweepNoise(dur, fa, fb, 0.9);
  put(sfx, t0, mul(a, envSin(a.length, 1.6)), g);
}
function step(t0, g = 0.5) {
  const th = mul(sine(0.12, 110, 60), envAD(Math.floor(0.12 * SR), 0.004, 0.035));
  put(sfx, t0, th, g);
  const cl = biquad(noise(0.05), "lp", 1400);
  put(sfx, t0, mul(cl, envAD(cl.length, 0.002, 0.012)), g * 0.5);
}
function tick(t0, f = 2400, g = 0.3, dec = 0.008) {
  const a = mul(sine(0.05, f, f * 0.7), envAD(Math.floor(0.05 * SR), 0.0008, dec));
  put(sfx, t0, a, g);
}
function ring(t0, g = 0.2, base = 520, dec = 0.55) {
  for (const [m, a] of [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.9, 0.1]]) {
    const s = mul(sine(1.4, base * m), envAD(Math.floor(1.4 * SR), 0.002, dec / (0.6 + m * 0.4)));
    put(sfx, t0, s, g * a * 0.5);
  }
}
function tone(t0, f, dur, g = 0.25, dec = 0.3) {
  const n = Math.floor(dur * SR);
  const s = mul(sine(dur, f), envAD(n, 0.008, dec));
  const s2 = mul(sine(dur, f * 2), envAD(n, 0.008, dec * 0.6));
  for (let i = 0; i < n; i++) s[i] += s2[i] * 0.18;
  put(sfx, t0, s, g);
}

// 0: tihi noćni zrak
{
  const a = biquad(noise(2.6), "lp", 700);
  put(sfx, 0, mul(a, envSin(a.length, 0.7)), 0.05);
}
step(0.42, 0.45);
tick(1.25, 1500, 0.22, 0.012);

// rezovi
whoosh(2.0, 0.35, 0.16, 400, 1600);
whoosh(3.4, 0.35, 0.16, 500, 1800);
whoosh(7.0, 0.35, 0.16, 400, 1500);
whoosh(12.0, 0.35, 0.14, 400, 1500);

// novčanik
for (const [t, g] of [[4.55, 0.5], [4.66, 0.35], [4.78, 0.45], [4.9, 0.3]]) {
  const a = biquad(noise(0.07), "hp", 2500);
  put(sfx, t, mul(a, envAD(a.length, 0.004, 0.02)), g * 0.12);
}
// moljac: lepet
{
  const n = Math.floor(0.3 * SR), a = biquad(noise(0.3), "bp", 1700, 1.5);
  for (let i = 0; i < n; i++) a[i] *= 1.4 * (0.5 + 0.5 * Math.sin((TAU * 38 * i) / SR));
  put(sfx, 5.1, mul(a, envSin(n, 1.2)), 0.1);
  put(sfx, 5.1, mul(sine(0.3, 240, 200), envSin(n, 1.2)), 0.015);
}
// dlan na raketi, sat
ring(7.9, 0.22);
tick(9.55, 3000, 0.22, 0.006); tick(9.62, 2600, 0.15, 0.006);

// tiptoe
step(12.82, 0.28); step(13.44, 0.28); step(14.06, 0.28);
// pas: kratak dah
{
  const a = biquad(noise(0.6), "bp", 380, 0.8);
  put(sfx, 13.5, mul(a, envSin(a.length, 1.4)), 0.07);
}
// vrata: usisavanje + pop
{
  const a = sweepNoise(0.5, 300, 900, 0.8);
  put(sfx, 14.85, mul(a, envSin(a.length, 1.1)), 0.14);
  put(sfx, 15.33, mul(sine(0.08, 180, 90), envAD(Math.floor(0.08 * SR), 0.003, 0.025)), 0.25);
}
// gumb
tick(17.38, 1900, 0.3, 0.012);
put(sfx, 17.38, mul(sine(0.06, 220, 120), envAD(Math.floor(0.06 * SR), 0.002, 0.02)), 0.2);
tick(17.55, 1400, 0.15, 0.01);

// polijetanje: dubok tutanj + vjetar
{
  const rum = biquad(noise(6), "lp", 220);
  const n = rum.length, e = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; e[i] = clamp(t / 1.0) * (t < 4 ? 1 : Math.max(0, 1 - (t - 4) / 2)) * (0.5 + 0.5 * clamp(t / 2.5)); }
  put(sfx, 18.0, mul(rum, e), 0.9);
  const sub = sine(6, 48, 95);
  put(sfx, 18.0, mul(sub, e), 0.1);
}
whoosh(20.5, 0.7, 0.13, 600, 2400);
for (const t of [20.8, 21.1, 21.4]) tick(t, 1100, 0.2, 0.014);
// pogrešna poluga
put(sfx, 22.7, mul(sine(0.12, 130, 80), envAD(Math.floor(0.12 * SR), 0.004, 0.04)), 0.22);
tick(22.7, 900, 0.14, 0.01);
// digitalni "plop"
{
  put(sfx, 25.0, mul(sine(0.25, 640, 230), envAD(Math.floor(0.25 * SR), 0.003, 0.06)), 0.32);
  put(sfx, 25.04, mul(sine(0.25, 1280, 460), envAD(Math.floor(0.25 * SR), 0.003, 0.04)), 0.06);
  const a = sweepNoise(0.6, 3000, 900, 1.5);
  put(sfx, 25.0, mul(a, envAD(a.length, 0.01, 0.2)), 0.03);
}
// UI
tick(28.35, 2200, 0.25, 0.01);
put(sfx, 28.35, mul(sine(0.08, 800, 500), envAD(Math.floor(0.08 * SR), 0.002, 0.02)), 0.12);
tone(29.6, 440.0, 0.5, 0.22, 0.14);
tone(30.2, 554.37, 0.5, 0.22, 0.14);
tone(30.8, 659.25, 0.6, 0.22, 0.16);
{
  const a = biquad(noise(0.6), "bp", 900, 0.6);
  put(sfx, 31.3, mul(a, envSin(a.length, 1.3)), 0.06);
}
// završni ton
tone(32.3, 440, 1.5, 0.28, 0.55);
tone(32.3, 659.25, 1.5, 0.12, 0.45);

// ---------- 60 Hz bas ----------
{
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const e = clamp(t / 0.6) * (1 - clamp((t - 33.0) / 0.8));
    bass[i] = Math.sin(TAU * 60 * t) * e;
  }
}

// ---------- glas ----------
const placement = [0.5, 2.1, 7.2, 12.2, 18.2, 26.2];
const voiceChain = [
  "highpass=f=75",
  "equalizer=f=140:t=q:w=1:g=2",
  "equalizer=f=3200:t=q:w=1:g=2",
  "acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=3",
  "alimiter=limit=0.8"
].join(",");
for (let i = 0; i < 6; i++) {
  const v = decodeToF32(`build/voice/0${i + 1}.mp3`, voiceChain);
  // kratki fade na rubovima
  const fa = Math.floor(0.01 * SR);
  for (let k = 0; k < fa && k < v.length; k++) { v[k] *= k / fa; v[v.length - 1 - k] *= k / fa; }
  put(voice, placement[i], v, 1);
}

// ---------- miks ----------
const out = new Float32Array(N);
const gSfx = 0.55, gBass = 0.045;
for (let i = 0; i < N; i++) out[i] = voice[i] + sfx[i] * gSfx + bass[i] * gBass;
// jedinstveni meki limiter / normalizacija
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(out[i]));
const norm = peak > 0.89 ? 0.89 / peak : 1;
for (let i = 0; i < N; i++) out[i] *= norm;
const rms = (a, s, e) => { let q = 0; for (let i = Math.round(s * SR); i < Math.round(e * SR); i++) q += a[i] * a[i]; return Math.sqrt(q / ((e - s) * SR)); };
const pk = (a, s, e) => { let m = 0; for (let i = Math.round(s * SR); i < Math.round(e * SR); i++) m = Math.max(m, Math.abs(a[i])); return m.toFixed(3); };
console.log("sfx peaks*gSfx:", [[0,2],[2,7],[7,12],[12,18],[18,22],[22,26],[26,32],[32,34]].map(([s,e]) => `${s}-${e}:${(pk(sfx,s,e)*gSfx).toFixed(2)}`).join(" "), "voice peak", pk(voice,0,34), "voice rms", rms(voice, 7.3, 10.5).toFixed(3));
console.log("peak", peak.toFixed(3), "norm", norm.toFixed(3),
  "voice rms", rms(voice, 2.2, 7).toFixed(3), "sfx rms (18-22)", rms(sfx, 18, 22).toFixed(3));

// WAV 16-bit mono
const pcm = Buffer.alloc(44 + N * 2);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + N * 2, 4); pcm.write("WAVE", 8); pcm.write("fmt ", 12);
pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
pcm.write("data", 36); pcm.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) pcm.writeInt16LE(Math.round(clamp(out[i], -1, 1) * 32767), 44 + i * 2);
fs.writeFileSync("build/audio.wav", pcm);
console.log("audio.wav written");
