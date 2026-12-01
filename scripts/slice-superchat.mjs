import sharp from "sharp";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const requestedSource = resolve("public/assets/overlay/superchat-bar.png");
const source = existsSync(requestedSource) ? requestedSource : resolve("public/imgs/superchat.png");
const out = resolve("public/assets/overlay/superchat");
if (!existsSync(source)) throw new Error(`Missing source art: ${source}`);
mkdirSync(out, { recursive: true });
const trimmed = await sharp(source).trim().png().toBuffer();
const { width, height } = await sharp(trimmed).metadata();
if (!width || !height || width < 4) throw new Error("superchat-bar.png has invalid dimensions");
// Caps are proportion-based so the original artwork proportions are retained.
const leftWidth = Math.round(width * 0.24);
const rightWidth = Math.round(width * 0.14);
const rightX = width - rightWidth;
await Promise.all([
  sharp(trimmed).extract({ left: 0, top: 0, width: leftWidth, height }).png().toFile(`${out}/medallion.png`),
  sharp(trimmed).extract({ left: rightX, top: 0, width: rightWidth, height }).png().toFile(`${out}/right-cap.png`),
  sharp(trimmed).extract({ left: Math.floor(width / 2), top: 0, width: 1, height }).png().toFile(`${out}/middle-strip.png`),
]);
console.log(`Sliced ${width}x${height} super chat bar into ${out}`);
