#!/usr/bin/env node
/**
 * measure-frame.mjs — measures the transparent inner opening of the overlay
 * frame PNG and writes the results as CSS variables to src/styles/theme.css.
 *
 * Usage: node scripts/measure-frame.mjs [path-to-png]
 * Default: public/assets/overlay/chat-frame.png
 *
 * Method: alpha-channel flood fill from the image center over transparent
 * pixels -> inner bounding box. SAFE box is inset by ~1.5% of frame width;
 * top and bottom edges respect the most restrictive point across the safe
 * width, so text never slides behind the frame ornaments.
 * Fallback: if the PNG has no real transparency, the hole is detected by
 * color similarity to the center pixel instead.
 */

import { PNG } from "pngjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const INPUT = resolve(ROOT, process.argv[2] ?? "public/assets/overlay/chat-frame.png");
const OUT = resolve(ROOT, "src/styles/theme.css");

const ALPHA_THRESHOLD = 32;
const INSET_RATIO = 0.015; // ~1.5% of frame WIDTH
const COLOR_TOLERANCE = 36; // per-channel sum tolerance for fallback

const png = PNG.sync.read(readFileSync(INPUT));
const { width: W, height: H, data } = png;

const idx = (x, y) => (y * W + x) * 4;
const alphaAt = (x, y) => data[idx(x, y) + 3];
const colorDist = (x1, y1, x2, y2) =>
  Math.abs(data[idx(x1, y1)] - data[idx(x2, y2)]) +
  Math.abs(data[idx(x1, y1) + 1] - data[idx(x2, y2) + 1]) +
  Math.abs(data[idx(x1, y1) + 2] - data[idx(x2, y2) + 2]);

// Does the image actually use transparency?
let hasAlpha = false;
for (let i = 3; i < data.length; i += 4) {
  if (data[i] < 250) { hasAlpha = true; break; }
}

const cx = Math.floor(W / 2);
const cy = Math.floor(H / 2);

let mode = "alpha";
let inside;
if (hasAlpha) {
  inside = (x, y) => alphaAt(x, y) < ALPHA_THRESHOLD;
} else {
  mode = "color";
  console.warn(
    "[measure-frame] No real transparency found — detecting the hole by color similarity instead.",
  );
  inside = (x, y) => colorDist(x, y, cx, cy) <= COLOR_TOLERANCE;
}

if (!inside(cx, cy)) {
  console.error(
    `[measure-frame] Center pixel (${cx},${cy}) is not inside the opening. ` +
      `Is ${INPUT} the right frame image?`,
  );
  process.exit(1);
}

// Flood fill (BFS) from center over "inside" pixels.
const visited = new Uint8Array(W * H);
const queue = [cy * W + cx];
visited[cy * W + cx] = 1;
let minX = cx, maxX = cx, minY = cy, maxY = cy;
const topAt = new Int32Array(W).fill(-1);
const bottomAt = new Int32Array(W).fill(-1);

while (queue.length) {
  const p = queue.pop();
  const x = p % W;
  const y = (p / W) | 0;
  if (x < minX) minX = x;
  if (x > maxX) maxX = x;
  if (y < minY) minY = y;
  if (y > maxY) maxY = y;
  if (topAt[x] === -1 || y < topAt[x]) topAt[x] = y;
  if (y > bottomAt[x]) bottomAt[x] = y;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const ni = ny * W + nx;
    if (!visited[ni] && inside(nx, ny)) {
      visited[ni] = 1;
      queue.push(ni);
    }
  }
}

// Lowest header-plate point across the opening width. Scan only the central
// columns: 1px flood-fill cracks at the extreme edges can report spurious
// deep "tops" (e.g. y=818) that are not the header plate.
const edgeMargin = Math.round((maxX - minX) * 0.05);
let dipTop = minY;
for (let x = minX + edgeMargin; x <= maxX - edgeMargin; x++) {
  if (topAt[x] !== -1 && topAt[x] > dipTop) dipTop = topAt[x];
}

const inset = Math.round(W * INSET_RATIO);
const inner = { left: minX, right: maxX, top: minY, bottom: maxY };
const safeLeft = inner.left + inset;
const safeRight = inner.right - inset;
let safeBottom = Infinity;
for (let x = safeLeft; x <= safeRight; x++) {
  if (bottomAt[x] === -1) {
    console.error(`[measure-frame] No connected opening across safe width at x=${x}.`);
    process.exit(1);
  }
  safeBottom = Math.min(safeBottom, bottomAt[x]);
}
const safe = {
  left: safeLeft,
  right: safeRight,
  top: dipTop + inset,
  bottom: safeBottom - inset,
};

// Unitless numbers = percent of the frame dimension (width for left/right,
// height for top/bottom). Multiply by 1cqw (or divide by --frame-ar for
// vertical edges) inside calc().
const num = (v, base) => ((v / base) * 100).toFixed(2);
const vars = {
  "--frame-inner-left": num(inner.left, W),
  "--frame-inner-right": num(W - 1 - inner.right, W),
  "--frame-inner-top": num(inner.top, H),
  "--frame-inner-bottom": num(H - 1 - inner.bottom, H),
  "--frame-safe-left": num(safe.left, W),
  "--frame-safe-right": num(W - 1 - safe.right, W),
  "--frame-safe-top": num(safe.top, H),
  "--frame-safe-bottom": num(H - 1 - safe.bottom, H),
};

console.log(`[measure-frame] ${INPUT} (${W}x${H}), mode=${mode}`);
console.log(`[measure-frame] inner px: left=${inner.left} right=${inner.right} top=${inner.top} bottom=${inner.bottom}`);
console.log(`[measure-frame] safe  px: left=${safe.left} right=${safe.right} top=${safe.top} bottom=${safe.bottom} (inset=${inset}px, headerDipTop=${dipTop})`);
for (const [k, v] of Object.entries(vars)) console.log(`  ${k}: ${v}%;`);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  `/* AUTO-GENERATED by scripts/measure-frame.mjs — do not edit by hand.\n` +
    ` * Regenerate with: npm run measure:frame\n` +
    ` * Source: ${INPUT.replace(ROOT + "/", "")} (${W}x${H}, ${mode} mode)\n */\n` +
    `:root {\n` +
    Object.entries(vars)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join("\n") +
    `\n  /* frame aspect ratio (width / height) for cqw conversions */\n` +
    `  --frame-ar: ${(W / H).toFixed(6)};\n}\n`,
);
console.log(`[measure-frame] wrote ${OUT.replace(ROOT + "/", "")}`);
