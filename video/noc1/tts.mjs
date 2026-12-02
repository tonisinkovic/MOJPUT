// Glas za noć 1 -> noc1/build/voice/NN.mp3
// N = pripovjedačica (živ, jasan glas), D = šofer (prirodan tempo, bez spuštanja tona)
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// "MojPut" se piše "Moj Put" da ga glas ne slomi.
// Rečenice su spojene zarezom: točka usred misli stvara predugu pauzu.
export const LINES = [
  { id: 1, who: "N", rate: "+4%", pitch: "+1Hz", text: "Zamisli, hladna zimska noć. Ti si u autobusu." },
  { id: 2, who: "N", rate: "+2%", pitch: "+0Hz", text: "Vraćaš se iz škole i prolaziš kroz Moj Put na mobitelu." },
  { id: 3, who: "N", rate: "+6%", pitch: "+3Hz", text: "Odjednom se na ekranu pojavi upozorenje." },
  { id: 4, who: "N", rate: "+4%", pitch: "+0Hz", text: "Ne izlazi iz autobusa na sljedećoj stanici, budi oprezan i slušaj upozorenja." },
  { id: 5, who: "N", rate: "+4%", pitch: "+1Hz", text: "Sva se svjetla redom gase." },
  { id: 6, who: "N", rate: "-4%", pitch: "-1Hz", text: "Jedini si ostao u autobusu." },
  { id: 7, who: "D", rate: "+0%", pitch: "+0Hz", text: "Dalje ne vozim." },
  { id: 8, who: "D", rate: "+0%", pitch: "+0Hz", text: "Ili izađeš sad, ili ostaješ sa mnom dok se svjetla ne upale." },
  { id: 9, who: "N", rate: "+6%", pitch: "+2Hz", text: "Svjetla se upale i iza tebe opet svi sjede." },
  { id: 10, who: "N", rate: "+2%", pitch: "+0Hz", text: "Nitko ne diše." },
  { id: 11, who: "N", rate: "+4%", pitch: "+0Hz", text: "Svaki u ruci drži tvoj mobitel, i na svakom piše isto: ne izlazi." },
  { id: 12, who: "N", rate: "+2%", pitch: "+0Hz", text: "Šofer se okrene, i on ga drži." },
  { id: 13, who: "D", rate: "-4%", pitch: "-1Hz", text: "Oni su ostali." },
  { id: 14, who: "N", rate: "+4%", pitch: "+1Hz", text: "Onda se svjetla opet ugase, jedno po jedno." },
  { id: 15, who: "N", rate: "+4%", pitch: "+1Hz", text: "Putnici nestanu zajedno s njima." },
  { id: 16, who: "N", rate: "+2%", pitch: "+0Hz", text: "Ostaneš sam u mraku, s porukom u ruci." },
  { id: 17, who: "N", rate: "+4%", pitch: "+1Hz", text: "Bi li izašao iz autobusa, ili bi poslušao upozorenje?" },
  { id: 18, who: "N", rate: "+6%", pitch: "+2Hz", text: "Ostaješ ili izlaziš? Napiši u komentar i zaprati za još." },
];

const outDir = path.join(HERE, "build/voice");
fs.mkdirSync(outDir, { recursive: true });
const VOICE = { N: "hr-HR-GabrijelaNeural", D: "hr-HR-SreckoNeural" };

async function synth(line) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(VOICE[line.who], OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
  const opts = { rate: line.rate, pitch: line.pitch };
  if (line.volume) opts.volume = line.volume;
  const { audioStream } = tts.toStream(line.text, opts);
  const chunks = [];
  await new Promise((res, rej) => {
    audioStream.on("data", (c) => chunks.push(c));
    audioStream.on("end", res);
    audioStream.on("error", rej);
  });
  const buf = Buffer.concat(chunks);
  if (buf.length < 2000) throw new Error("prazan glas " + line.id);
  fs.writeFileSync(path.join(outDir, `${String(line.id).padStart(2, "0")}.mp3`), buf);
  console.log("ok", line.id, buf.length);
  try { tts.close(); } catch {}
}

if (process.argv[1]?.endsWith("tts.mjs")) {
  const only = process.argv.slice(2).map(Number);
  for (const l of LINES) {
    if (only.length && !only.includes(l.id)) continue;
    for (let tries = 0; ; tries++) {
      try { await synth(l); break; } catch (e) {
        console.log("retry", l.id, String(e).slice(0, 200));
        if (tries > 3) throw e;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  console.log("DONE");
  process.exit(0);
}
