import { createRequire } from "node:module";
const sharp = createRequire(import.meta.url)("sharp");
import fs from "node:fs";
// Regenerates the favicon, icons and share image into src/app. Run: node scripts/make-icons.mjs
const out = new URL("../src/app", import.meta.url).pathname;
const BLUE = "#2563eb", INK = "#111827", MUTED = "#4b5563", CANVAS = "#f6f7f9", LINE = "#d1d5db";
const PULSE = "M2 12h4l2-6 3 12 3-9 2 3h6";
// Icon: blue rounded tile, white pulse.
const icon = (r) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${r}" fill="${BLUE}"/><g transform="translate(4 4)"><path d="${PULSE}" fill="none" stroke="#fff" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
fs.writeFileSync(`${out}/icon.svg`, icon(7));
const png = (svg, s) => sharp(Buffer.from(svg), { density: 72 * s / 32 * 4 }).resize(s, s).png().toBuffer();
// apple-icon: full-bleed square (iOS rounds it).
fs.writeFileSync(`${out}/apple-icon.png`, await png(icon(0), 180));
// favicon.ico with 16/32/48 PNG entries.
const sizes = [16, 32, 48];
const imgs = await Promise.all(sizes.map((s) => png(icon(7), s)));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => { const b = 6 + 16 * i; head.writeUInt8(s, b); head.writeUInt8(s, b + 1); head.writeUInt16LE(1, b + 4); head.writeUInt16LE(32, b + 6); head.writeUInt32LE(imgs[i].length, b + 8); head.writeUInt32LE(off, b + 12); off += imgs[i].length; });
fs.writeFileSync(`${out}/favicon.ico`, Buffer.concat([head, ...imgs]));
// OG image 1200x630: noise bars on the left fade into one clear pulse on the right.
let bars = "";
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 46; i++) { const x = 80 + i * 14, h = 18 + rnd() * 70, op = (1 - i / 46) * 0.9 + 0.1; bars += `<rect x="${x}" y="${470 - h / 2}" width="6" height="${h}" rx="3" fill="${LINE}" opacity="${op.toFixed(2)}"/>`; }
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="${CANVAS}"/>
<rect x="0" y="0" width="1200" height="8" fill="${BLUE}"/>
<g transform="translate(80 96)"><rect width="72" height="72" rx="16" fill="${BLUE}"/><g transform="translate(9 9) scale(2.25)"><path d="${PULSE}" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></g></g>
<text x="176" y="152" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="60" font-weight="700" fill="${INK}" letter-spacing="-1">ClearSignal</text>
<text x="80" y="270" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="54" font-weight="700" fill="${INK}" letter-spacing="-1">A flood of logs in.</text>
<text x="80" y="336" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="54" font-weight="700" fill="${BLUE}" letter-spacing="-1">One attack story out.</text>
${bars}
<g transform="translate(740 470)"><path d="M0 0h120l40 -90 60 180 60 -135 40 45h${1120 - 1060}" fill="none" stroke="${BLUE}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></g>
<text x="80" y="580" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="26" fill="${MUTED}">Log triage and auto-block for small IT teams without a SOC</text>
</svg>`;
await sharp(Buffer.from(og)).png().toFile(`${out}/opengraph-image.png`);
fs.copyFileSync(`${out}/opengraph-image.png`, `${out}/twitter-image.png`);
