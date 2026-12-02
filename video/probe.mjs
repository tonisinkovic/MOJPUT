import { decodeToF32, SR } from "./util.mjs";
import fs from "node:fs";
const out = [];
for (let i = 1; i <= 6; i++) {
  const a = decodeToF32(`build/voice/0${i}.mp3`);
  // pronađi stvarni početak/kraj govora (prag)
  let s = 0, e = a.length - 1;
  while (s < a.length && Math.abs(a[s]) < 0.01) s++;
  while (e > 0 && Math.abs(a[e]) < 0.01) e--;
  out.push(`line ${i}: total ${(a.length / SR).toFixed(2)}s speech ${(s / SR).toFixed(2)}..${(e / SR).toFixed(2)}s`);
}
fs.writeFileSync("build/probe.txt", out.join("\n"));
