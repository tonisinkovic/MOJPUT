import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeToF32, SR } from "../util.mjs";
import { LINES } from "./tts.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const out = [];
for (const l of LINES) {
  const a = decodeToF32(path.join(HERE, `build/voice/${String(l.id).padStart(2, "0")}.mp3`));
  let s = 0, e = a.length - 1;
  while (s < a.length && Math.abs(a[s]) < 0.01) s++;
  while (e > 0 && Math.abs(a[e]) < 0.01) e--;
  out.push(`${l.id} ${l.who} total ${(a.length / SR).toFixed(2)} speech ${(s / SR).toFixed(2)}..${(e / SR).toFixed(2)} len ${((e - s) / SR).toFixed(2)}`);
}
fs.writeFileSync(path.join(HERE, "build/probe.txt"), out.join("\n"));
