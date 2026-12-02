import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { W, H, DEFS } from "./art.mjs";
import { frameInner } from "./scenes.mjs";
import { FFMPEG } from "./util.mjs";

export const FPS = 24, DUR = 34, NF = FPS * DUR;
const FONT_B = "C:/Windows/Fonts/segoeuib.ttf", FONT_R = "C:/Windows/Fonts/segoeui.ttf";

export function svgAt(t) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${DEFS}</defs>${frameInner(t)}</svg>`;
}
export function rasterize(svg) {
  const r = new Resvg(svg, {
    fitTo: { mode: "original" },
    font: { loadSystemFonts: false, fontFiles: [FONT_B, FONT_R], defaultFontFamily: "Segoe UI" },
    shapeRendering: 2, textRendering: 2,
  });
  return r.render();
}

const cmd = process.argv[2];
if (cmd === "still") {
  // node render.mjs still 1.0 2.5 ...  -> build/still_<t>.png
  fs.mkdirSync("build/stills", { recursive: true });
  for (const a of process.argv.slice(3)) {
    const t = parseFloat(a);
    const t0 = Date.now();
    const png = rasterize(svgAt(t)).asPng();
    fs.writeFileSync(`build/stills/s_${a}.png`, png);
    console.log("still", a, Date.now() - t0, "ms");
  }
} else if (cmd === "sheet") {
  // node render.mjs sheet name t1 t2 t3 ... -> contact sheet 4 kolone
  const name = process.argv[3];
  const ts = process.argv.slice(4).map(parseFloat);
  const cols = 4, k = 0.3, tw = W * k, th = H * k;
  const rows = Math.ceil(ts.length / cols);
  let inner = "";
  ts.forEach((t, i) => {
    const x = (i % cols) * tw, y = Math.floor(i / cols) * th;
    inner += `<g transform="translate(${x} ${y}) scale(${k})"><clipPath id="tile${i}"><rect width="${W}" height="${H}"/></clipPath><g clip-path="url(#tile${i})">${frameInner(t)}</g></g>`;
    inner += `<text x="${x + 8}" y="${y + 22}" font-family="Segoe UI" font-size="20" fill="#ff0">${t}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw * cols}" height="${th * rows}" viewBox="0 0 ${tw * cols} ${th * rows}"><defs>${DEFS}</defs><rect width="100%" height="100%" fill="#333"/>${inner}</svg>`;
  fs.mkdirSync("build/stills", { recursive: true });
  const r = new Resvg(svg, { fitTo: { mode: "original" }, font: { loadSystemFonts: false, fontFiles: [FONT_B, FONT_R], defaultFontFamily: "Segoe UI" } });
  fs.writeFileSync(`build/stills/sheet_${name}.png`, r.render().asPng());
  console.log("sheet", name);
} else if (cmd === "video") {
  const out = process.argv[3] || "build/video_silent.mp4";
  const from = parseInt(process.argv[4] || "0"), to = parseInt(process.argv[5] || String(NF));
  const ff = spawn(FFMPEG, [
    "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-tune", "animation", "-pix_fmt", "yuv420p",
    "-x264-params", "aq-mode=3:deblock=-1,-1", "-movflags", "+faststart", out,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  for (let i = from; i < to; i++) {
    const px = rasterize(svgAt(i / FPS)).pixels;
    if (!ff.stdin.write(px)) await new Promise((r) => ff.stdin.once("drain", r));
    if (i % 24 === 0) console.log("frame", i, "/", NF, ((Date.now() - t0) / 1000).toFixed(0) + "s");
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log("VIDEO DONE");
}
