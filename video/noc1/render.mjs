// node noc1/render.mjs still t1 t2 ...      -> build/stills/s_<t>.png
// node noc1/render.mjs sheet ime t1 t2 ...  -> build/stills/sheet_<ime>.png
// node noc1/render.mjs seg i n              -> build/seg_i.mp4 (i-ti od n dijelova)
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { W, H, DEFS, frame } from "./scene.mjs";
import { HERE, FPS, DUR } from "./timeline.mjs";
import { FFMPEG } from "../util.mjs";

const NF = Math.round(FPS * DUR);
const FONTS = ["segoeuib.ttf", "segoeui.ttf", "seguibl.ttf"].map((f) => "C:/Windows/Fonts/" + f);
const fontOpt = { loadSystemFonts: false, fontFiles: FONTS, defaultFontFamily: "Segoe UI" };
const B = (p) => path.join(HERE, "build", p);

const svgAt = (t) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${DEFS}</defs>${frame(t)}</svg>`;
const numAttr = (tag, k) => {
  const m = tag.match(new RegExp(k + '="(-?[\\d.]+)"'));
  return m ? +m[1] : 0;
};
// resvg panics on a large ellipse that misses the frame entirely
const rasterize = (svg) => {
  const safe = svg.replace(/<ellipse\b[^>]*\/>/g, (tag) => {
    const cx = numAttr(tag, "cx"), cy = numAttr(tag, "cy"), rx = numAttr(tag, "rx"), ry = numAttr(tag, "ry");
    if (rx > 24 && !(cx + rx > 0 && cx - rx < W && cy + ry > 0 && cy - ry < H)) return "";
    return tag;
  });
  return new Resvg(safe, { fitTo: { mode: "original" }, font: fontOpt, shapeRendering: 2, textRendering: 2 }).render();
};

const cmd = process.argv[2];
if (cmd === "still") {
  fs.mkdirSync(B("stills"), { recursive: true });
  for (const a of process.argv.slice(3)) {
    const t0 = Date.now();
    fs.writeFileSync(B(`stills/s_${a}.png`), rasterize(svgAt(parseFloat(a))).asPng());
    console.log("still", a, Date.now() - t0, "ms");
  }
} else if (cmd === "sheet") {
  const name = process.argv[3];
  const ts = process.argv.slice(4).map(parseFloat);
  const cols = 4, k = 0.25, tw = W * k, th = H * k, rows = Math.ceil(ts.length / cols);
  let inner = "";
  ts.forEach((t, i) => {
    const x = (i % cols) * tw, y = Math.floor(i / cols) * th;
    inner += `<g transform="translate(${x} ${y}) scale(${k})"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${frame(t)}</svg></g>`;
    inner += `<text x="${x + 8}" y="${y + 26}" font-family="Segoe UI" font-weight="700" font-size="24" fill="#ff0">${t}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw * cols}" height="${th * rows}"><defs>${DEFS}</defs><rect width="100%" height="100%" fill="#333"/>${inner}</svg>`;
  fs.mkdirSync(B("stills"), { recursive: true });
  fs.writeFileSync(B(`stills/sheet_${name}.png`), new Resvg(svg, { font: fontOpt }).render().asPng());
  console.log("sheet", name);
} else if (cmd === "seg") {
  const i = +process.argv[3], n = +process.argv[4];
  const from = Math.floor((NF * i) / n), to = Math.floor((NF * (i + 1)) / n);
  const ff = spawn(FFMPEG, [
    "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "12", "-pix_fmt", "yuv420p", B(`seg_${i}.mp4`),
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  for (let f = from; f < to; f++) {
    const px = rasterize(svgAt(f / FPS)).pixels;
    if (!ff.stdin.write(px)) await new Promise((r) => ff.stdin.once("drain", r));
    if ((f - from) % 24 === 0) console.log("seg", i, "frame", f, "of", to, ((Date.now() - t0) / 1000).toFixed(0) + "s");
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log("SEG DONE", i);
}
