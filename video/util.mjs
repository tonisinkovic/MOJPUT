import ffmpegPath from "ffmpeg-static";
import { spawnSync } from "node:child_process";

export const FFMPEG = ffmpegPath;
export const SR = 48000;

// Dekodira bilo koji audio u mono float32 @48k
export function decodeToF32(file, extraFilter = "") {
  const args = ["-v", "error", "-i", file];
  if (extraFilter) args.push("-af", extraFilter);
  args.push("-ac", "1", "-ar", String(SR), "-f", "f32le", "-");
  const r = spawnSync(FFMPEG, args, { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  const b = r.stdout;
  return new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)).slice();
}
