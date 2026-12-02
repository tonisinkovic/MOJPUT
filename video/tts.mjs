// Generira naratorov glas (hrvatski muški neural glas) -> build/voice/NN.mp3
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import fs from "node:fs";
import path from "node:path";

export const LINES = [
  { id: 1, start: 0.0, end: 2.0, text: "Ovo je Marinko." },
  { id: 2, start: 2.0, end: 7.0, text: "Marinko je oduvijek želio voziti raketu, ali nikada nije imao novca da je kupi." },
  { id: 3, start: 7.0, end: 12.0, text: "Na sreću, Marinko ima bogatog prijatelja koji ima raketu." },
  { id: 4, start: 12.0, end: 18.0, text: "Marinko se jedne noći prišuljao do prijateljove rakete, ušao u nju i odlučio poletjeti." },
  // "MojPut.com" se izgovara kao "Moj Put točka kom" da glas ne pogrešno čita domenu
  { id: 5, start: 18.0, end: 26.0, text: "S obzirom da nikada prije nije vozio raketu i nije ju mogao kontrolirati, raketa ga je lansirala na Moj Put točka kom" },
  { id: 6, start: 26.0, end: 32.0, text: "na kojem je saznao gdje se mora obrazovati da bi ostvario svoje snove." },
];

const outDir = path.resolve("build/voice");
fs.mkdirSync(outDir, { recursive: true });

const VOICE = "hr-HR-SreckoNeural";

async function synth(line) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(line.text, { rate: "-4%", pitch: "-2Hz" });
  const chunks = [];
  await new Promise((res, rej) => {
    audioStream.on("data", (c) => chunks.push(c));
    audioStream.on("end", res);
    audioStream.on("error", rej);
  });
  const buf = Buffer.concat(chunks);
  fs.writeFileSync(path.join(outDir, `${String(line.id).padStart(2, "0")}.mp3`), buf);
  console.log("ok", line.id, buf.length);
  try { tts.close(); } catch {}
}

if (process.argv[1].endsWith("tts.mjs")) {
  for (const l of LINES) {
    let tries = 0;
    while (true) {
      try { await synth(l); break; } catch (e) {
        tries++;
        console.log("retry", l.id, String(e).slice(0, 200));
        if (tries > 3) throw e;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  console.log("DONE");
  process.exit(0);
}
