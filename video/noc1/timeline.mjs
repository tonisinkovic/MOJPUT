// Zajednička vremenska crta za sliku i zvuk (sekunde)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FPS = 24;

export const SPEECH = {};
for (const row of fs.readFileSync(path.join(HERE, "build/probe.txt"), "utf8").split(/\r?\n/)) {
  const m = row.match(/^(\d+) (\w) total ([\d.]+) speech ([\d.]+)\.\.([\d.]+) len ([\d.]+)/);
  if (m) SPEECH[+m[1]] = { who: m[2], off: +m[4], len: +m[6] };
}

// tišina prije svake rečenice: duga je tamo gdje slika mora odigrati kadar
const GAP = [0.28, 0.16, 0.14, 0.22, 0.18, 3.3, 2.5, 0.28, 1.15, 0.12, 0.08, 0.16, 0.28, 0.22, 0.1, 0.7, 0.22, 0.28];
export const ON = {};
let cursor = 0.28;
for (let id = 1; id <= 18; id++) {
  cursor += GAP[id - 1];
  ON[id] = Math.round(cursor * 100) / 100;
  cursor += SPEECH[id].len;
}

const end6 = ON[6] + SPEECH[6].len;
export const TL = {
  phone: +(ON[3] - 0.22).toFixed(2),
  warn: +(ON[4] - 0.5).toFixed(2),
  aisle1: +(ON[5] - 0.2).toFixed(2),
  doors: +(end6 + 0.18).toFixed(2),
  mirror: +(ON[7] - 0.4).toFixed(2),
  alone: +(ON[8] + SPEECH[8].len + 0.16).toFixed(2),
  slam: +(ON[9] - 0.18).toFixed(2),
  drvBack: +(ON[12] - 0.12).toFixed(2),
  drvFace: +(ON[13] - 0.4).toFixed(2),
  aisle2: +(ON[14] - 0.18).toFixed(2),
  face: +(ON[16] - 0.18).toFixed(2),
  card: +(ON[18] - 0.2).toFixed(2),
};
TL.doorJolt = +(TL.doors + Math.min(1.35, (TL.mirror - TL.doors) * 0.42)).toFixed(2);
TL.drvGone = +(ON[15] + SPEECH[15].len + 0.08).toFixed(2);
TL.phoneOff = TL.card;

// lampe: 0 = najbliža, 6 = zadnja. Prvo umiru zadnje.
// sva svjetla, i najbliže, umru prije rečenice "Jedini si ostao"
const dieA = TL.aisle1 + 0.4;
const dieB = ON[6] - 0.4;
export const DIE1 = [];
for (let i = 6; i >= 0; i--) DIE1[i] = +(dieA + ((6 - i) * (dieB - dieA)) / 6).toFixed(2);
export const FLICK0 = DIE1[0];
export const DIE2 = [];
for (let i = 0; i < 7; i++) DIE2[i] = +(TL.aisle2 + 0.22 + (i * (TL.drvGone - TL.aisle2 - 0.7)) / 6).toFixed(2);
export const DRV_OFF = +(TL.drvGone + 0.7).toFixed(2);

export const DUR = Math.round((ON[18] + SPEECH[18].len + 1.7) * 2) / 2;

// titlovi: komadi rečenice, raspoređeni po broju slova
const CHUNKS = {
  2: ["Vraćaš se iz škole", "i prolaziš kroz MojPut na mobitelu."],
  3: ["Odjednom se na ekranu", "pojavi upozorenje."],
  5: ["Sva se svjetla redom gase."],
  6: ["Jedini si ostao u autobusu."],
  7: ["„Dalje ne vozim.”"],
  8: ["„Ili izađeš sad,", "ili ostaješ sa mnom,", "dok se svjetla ne upale.”"],
  9: ["Svjetla se upale", "i iza tebe opet svi sjede."],
  10: ["Nitko ne diše."],
  11: ["Svaki u ruci drži tvoj mobitel,", "i na svakom piše isto:", "NE IZLAZI."],
  12: ["Šofer se okrene,", "i on ga drži."],
  13: ["„Oni su ostali.”"],
  14: ["Onda se svjetla opet ugase,", "jedno po jedno."],
  15: ["Putnici nestanu zajedno s njima."],
  16: ["Ostaneš sam u mraku,", "s porukom u ruci."],
};

export const CAPS = [];
for (const [id, parts] of Object.entries(CHUNKS)) {
  const s = SPEECH[id];
  const total = parts.reduce((a, p) => a + p.length, 0);
  let acc = 0;
  parts.forEach((p, i) => {
    const t0 = ON[id] + (s.len * acc) / total;
    acc += p.length;
    const t1 = i === parts.length - 1 ? ON[id] + s.len + 0.35 : ON[id] + (s.len * acc) / total;
    CAPS.push({ t0, t1, text: p, driver: s.who === "D" });
  });
}
CAPS.sort((a, b) => a.t0 - b.t0);
for (let i = 0; i < CAPS.length - 1; i++) CAPS[i].t1 = Math.min(CAPS[i].t1, CAPS[i + 1].t0 - 0.05);
