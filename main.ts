// One Image: A Cat Working the Night Shift at a Convenience Store
// A tiny rasterizer (2x supersampled) draws a sleepy cat cashier at 3 a.m.
// and writes a 1024x1024 PNG to /output/entry.png (or $MAKEFUN_OUTPUT_DIR).
// Pure Node, no dependencies, no network.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const W = 1024, H = 1024, SS = 2;
const SW = W * SS, SH = H * SS;
const buf = new Uint8ClampedArray(SW * SH * 3);
type RGB = [number, number, number];
const C = {
  wall: [23, 84, 96] as RGB, wallDark: [16, 64, 76] as RGB,
  glow: [255, 246, 196] as RGB, night: [18, 28, 74] as RGB,
  moon: [255, 236, 160] as RGB, white: [255, 255, 255] as RGB,
  cream: [255, 243, 222] as RGB, ink: [38, 34, 40] as RGB,
  cat: [246, 154, 52] as RGB, catDark: [211, 105, 24] as RGB,
  pink: [244, 143, 160] as RGB, teal: [18, 158, 150] as RGB,
  tealDark: [10, 112, 112] as RGB, red: [226, 62, 62] as RGB,
  counter: [240, 224, 196] as RGB, counterFront: [28, 110, 116] as RGB,
  shelf: [245, 240, 226] as RGB, grey: [88, 96, 110] as RGB,
  screen: [164, 255, 196] as RGB, gold: [250, 198, 64] as RGB,
  blue: [74, 144, 226] as RGB, purple: [150, 96, 210] as RGB,
  green: [92, 190, 96] as RGB,
};

function px(x: number, y: number, c: RGB) {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  const i = (y * SW + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0) {
  const cos = Math.cos(rot), sin = Math.sin(rot), R = Math.max(rx, ry);
  for (let y = Math.floor((cy - R) * SS); y <= (cy + R) * SS; y++)
    for (let x = Math.floor((cx - R) * SS); x <= (cx + R) * SS; x++) {
      const dx = x / SS - cx, dy = y / SS - cy;
      const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) px(x, y, c);
    }
}
function poly(pts: [number, number][], c: RGB) {
  const ys = pts.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys) * SS); y <= Math.max(...ys) * SS; y++) {
    const fy = y / SS, xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= fy && y2 > fy) || (y2 <= fy && y1 > fy))
        xs.push(x1 + (fy - y1) / (y2 - y1) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2)
      for (let x = Math.floor(xs[i] * SS); x <= xs[i + 1] * SS; x++) px(x, y, c);
  }
}
function capsule(x1: number, y1: number, x2: number, y2: number, r: number, c: RGB) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2));
  for (let i = 0; i <= steps; i++)
    ellipse(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps, r, r, c);
}
function rect(x: number, y: number, w: number, h: number, c: RGB) {
  for (let yy = Math.floor(y * SS); yy < (y + h) * SS; yy++)
    for (let xx = Math.floor(x * SS); xx < (x + w) * SS; xx++) px(xx, yy, c);
}
function rrect(x: number, y: number, w: number, h: number, r: number, c: RGB) {
  rect(x + r, y, w - 2 * r, h, c); rect(x, y + r, w, h - 2 * r, c);
  for (const [cx, cy] of [[x + r, y + r], [x + w - r, y + r], [x + r, y + h - r], [x + w - r, y + h - r]] as const)
    ellipse(cx, cy, r, r, c);
}
const FONT: Record<string, string[]> = {
  M: ["10001", "11011", "10101", "10001", "10001"],
  I: ["111", "010", "010", "010", "111"],
  S: ["01111", "10000", "01110", "00001", "11110"],
  O: ["01110", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "11110", "10000", "10000"],
  E: ["11111", "10000", "11110", "10000", "11111"],
  N: ["10001", "11001", "10101", "10011", "10001"],
  "3": ["11110", "00001", "01110", "00001", "11110"],
  "0": ["01110", "10001", "10011", "10101", "01110"],
  ".": ["0", "0", "0", "0", "1"],
  " ": ["00", "00", "00", "00", "00"],
};
function text(s: string, cx: number, cy: number, scale: number, c: RGB) {
  const widths = [...s].map(ch => FONT[ch][0].length);
  const total = (widths.reduce((a, b) => a + b, 0) + s.length - 1) * scale;
  let x = cx - total / 2;
  [...s].forEach((ch, i) => {
    FONT[ch].forEach((row, ry) => [...row].forEach((bit, rx) => {
      if (bit === "1") rect(x + rx * scale, cy + ry * scale, scale - 1, scale - 1, c);
    }));
    x += (widths[i] + 1) * scale;
  });
}

// ---- store at night: wall, fluorescent glow, window, shelves ----
rect(0, 0, W, H, C.wall);
rect(0, 0, W, 58, C.wallDark);
rrect(120, 18, 784, 26, 13, C.glow);                    // fluorescent tube
ellipse(512, 120, 430, 70, [44, 112, 122]);             // soft light pool
// window with moon + stars + OPEN sign
rrect(36, 84, 268, 318, 18, C.cream);
rrect(52, 100, 236, 286, 12, C.night);
ellipse(228, 168, 38, 38, C.moon);
ellipse(246, 156, 34, 34, C.night);
for (const [x, y] of [[92, 140], [140, 210], [96, 286], [188, 300], [252, 252]] as const) {
  capsule(x - 9, y, x + 9, y, 3, C.glow); capsule(x, y - 9, x, y + 9, 3, C.glow);
}
rrect(92, 316, 156, 52, 10, C.ink);
text("OPEN", 170, 328, 6, C.pink);
// snack shelves, right
for (const sy of [196, 316, 436]) {
  const cols = [C.red, C.gold, C.blue, C.green, C.purple, C.pink];
  for (let i = 0; i < 6; i++) {
    const x = 700 + i * 48;
    rrect(x, sy - 72, 38, 72, 6, cols[(i + sy) % 6]);
    rect(x + 6, sy - 52, 26, 10, C.white);
    ellipse(x + 19, sy - 24, 10, 10, C.white);
  }
  rect(688, sy, 308, 14, C.shelf);
}
// clock: exactly 3 a.m.
ellipse(512, 150, 74, 74, C.ink);
ellipse(512, 150, 64, 64, C.white);
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI / 6;
  ellipse(512 + 50 * Math.sin(a), 150 - 50 * Math.cos(a), 4, 4, C.ink);
}
capsule(512, 150, 512, 108, 7, C.ink);                  // minute hand up
capsule(512, 150, 552, 150, 8, C.red);                  // hour hand on 3
ellipse(512, 150, 9, 9, C.ink);

// ---- the cat cashier ----
ellipse(430, 668, 198, 168, C.cat);                     // body behind counter
poly([[292, 560], [568, 560], [610, 770], [250, 770]], C.teal);   // uniform vest
poly([[372, 560], [488, 560], [430, 660]], C.cream);    // shirt V
rect(420, 650, 20, 120, C.tealDark);                    // vest opening
rrect(288, 578, 104, 46, 8, C.white);                   // name tag
text("MISO", 340, 590, 4, C.tealDark);
ellipse(540, 620, 18, 18, C.gold);                      // vest badge
// ears + head
poly([[300, 352], [262, 196], [412, 272]], C.cat);
poly([[560, 352], [598, 196], [448, 272]], C.cat);
poly([[312, 322], [292, 238], [382, 282]], C.pink);
poly([[548, 322], [568, 238], [478, 282]], C.pink);
ellipse(430, 420, 192, 172, C.cat);
ellipse(430, 502, 108, 72, C.cream);                    // muzzle
for (const x of [352, 430, 508]) capsule(x, 272, x, 316, 11, C.catDark);
// tiny uniform cap, worn like a professional
ellipse(430, 286, 150, 62, C.teal);
rect(280, 272, 300, 34, C.teal);
ellipse(430, 322, 178, 26, C.tealDark);                 // brim
ellipse(430, 252, 26, 18, C.gold);                      // cap button/badge
// barcode sticker stuck to its forehead — it scanned itself again
poly([[512, 330], [592, 352], [580, 404], [500, 382]], C.white);
for (let i = 0; i < 7; i++)
  capsule(518 + i * 10, 342 + i * 3, 512 + i * 10, 380 + i * 3, i % 2 ? 2 : 4, C.ink);
// sleepy half-lidded eyes: years on this shift
for (const ex of [352, 508]) {
  ellipse(ex, 424, 52, 46, C.white);
  ellipse(ex, 436, 22, 24, C.ink);
  ellipse(ex + 8, 426, 7, 9, C.white);
  rect(ex - 56, 372, 112, 34, C.cat);                   // heavy eyelid
  capsule(ex - 52, 408, ex + 52, 408, 6, C.catDark);    // lid line
}
capsule(310, 380, 394, 392, 7, C.ink);                  // droopy tired brows
capsule(550, 380, 466, 392, 7, C.ink);
ellipse(318, 486, 32, 18, C.pink);                      // blush
ellipse(542, 486, 32, 18, C.pink);
poly([[414, 484], [446, 484], [430, 502]], C.pink);     // nose
capsule(398, 532, 462, 532, 6, C.ink);                  // flat mouth: next customer
for (const [x1, y1, x2, y2] of [
  [322, 496, 204, 478], [324, 520, 214, 532],
  [538, 496, 656, 478], [536, 520, 646, 532],
] as const) capsule(x1, y1, x2, y2, 4, C.ink);          // drooping whiskers

// ---- counter ----
rect(0, 742, W, 282, C.counterFront);
rect(0, 742, W, 26, C.tealDark);
rect(0, 706, W, 40, C.counter);                         // counter top
rect(0, 706, W, 8, C.white);
rect(0, 800, W, 22, C.red); rect(0, 828, W, 22, C.gold); rect(0, 856, W, 22, C.green); // store stripes
ellipse(512, 952, 58, 42, [44, 142, 148]);              // paw logo on front
for (const [x, y] of [[446, 898], [490, 884], [534, 884], [578, 898]] as const)
  ellipse(x, y, 21, 26, [44, 142, 148]);

// arm + paw planted on the scanner, mid-beep
capsule(560, 640, 668, 700, 40, C.cat);
rrect(624, 676, 128, 40, 12, C.ink);                    // scanner base
ellipse(688, 688, 46, 16, C.red);                       // scanner glow
ellipse(688, 684, 52, 34, C.cat);                       // paw on scanner
for (const x of [656, 688, 720]) capsule(x, 662, x, 688, 4, C.catDark);
for (const a of [-0.7, -0.35, 0, 0.35])                 // beep rays
  capsule(688 + 70 * Math.sin(a), 640 - 34 * Math.cos(a),
          688 + 98 * Math.sin(a), 640 - 62 * Math.cos(a), 5, C.red);
// the can it just scanned
rrect(756, 614, 52, 92, 8, C.blue);
rect(756, 642, 52, 18, C.white);
for (let i = 0; i < 5; i++) rect(764 + i * 8, 644, i % 2 ? 3 : 5, 14, C.ink);
// other paw resting on the counter, beside its coffee
capsule(322, 656, 264, 704, 32, C.cat);
ellipse(246, 712, 50, 28, C.cream);
poly([[118, 628], [186, 628], [176, 708], [128, 708]], C.white); // coffee cup
rect(122, 652, 60, 22, C.red);
rect(112, 614, 80, 16, C.grey);                         // lid
for (const x of [140, 168])                             // steam curls
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    ellipse(x + Math.sin(t * Math.PI * 2) * 10, 600 - t * 64, 5, 5, C.glow);
  }
// customer's instant noodles waiting their turn
poly([[36, 640], [104, 640], [96, 708], [44, 708]], C.gold);
rect(32, 626, 76, 16, C.red);
ellipse(70, 676, 18, 14, C.white);

// ---- till / register, right ----
rrect(848, 470, 150, 118, 14, C.grey);                  // screen housing
rrect(862, 484, 122, 90, 8, C.screen);
text("3.00", 923, 514, 6, C.ink);
capsule(923, 588, 923, 626, 14, C.grey);                // stand
poly([[824, 626], [1006, 626], [1024, 708], [806, 708]], C.ink); // keypad base
for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++)
  rrect(838 + i * 36, 640 + r * 22, 26, 14, 4, r === 2 && i === 4 ? C.green : C.cream);

// ---- downsample + PNG encode ----
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
      const i = ((y * SS + dy) * SW + x * SS + dx) * 3;
      r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
    }
    const o = y * (1 + W * 3) + 1 + x * 3, n = SS * SS;
    raw[o] = r / n; raw[o + 1] = g / n; raw[o + 2] = b / n;
  }
}
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (const byte of b) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const outPath = join(outDir, "entry.png");
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, png);
console.log(`wrote ${outPath} (${png.length} bytes, ${W}x${H})`);
