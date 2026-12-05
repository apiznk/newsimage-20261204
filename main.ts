// news-image-20261204: draws a one-page newspaper front page that sums up
// Friday 4 December 2026 in one image. Pure Node standard library, no
// network, deterministic: two runs write identical bytes to /output/entry.png.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const MARGIN = 36;
const COLW = W - MARGIN * 2;

type RGB = [number, number, number];
const PAPER: RGB = [252, 250, 243];
const INK: RGB = [20, 20, 20];
const RED: RGB = [166, 27, 27];
const GRAY: RGB = [96, 96, 96];
const WHITE: RGB = [255, 255, 255];
const DARK: RGB = [32, 32, 32];

// 5x7 bitmap font, one row per number, bit 4 = leftmost pixel.
// Uppercase letters, digits and punctuation only; all copy is uppercase.
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 2, 4, 8, 31],
  "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 12, 12],
  ",": [0, 0, 0, 0, 12, 4, 8],
  ":": [0, 12, 0, 0, 0, 12, 0],
  ";": [0, 12, 0, 0, 12, 4, 8],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '"': [10, 10, 0, 0, 0, 0, 0],
  "-": [0, 0, 0, 14, 0, 0, 0],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "%": [24, 25, 2, 4, 8, 19, 3],
  $: [4, 15, 20, 14, 5, 30, 4],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "/": [1, 1, 2, 4, 8, 16, 16],
  "?": [14, 17, 1, 2, 4, 0, 4],
  "!": [4, 4, 4, 4, 4, 0, 4],
  "+": [0, 4, 4, 14, 4, 4, 0],
  "=": [0, 0, 31, 0, 31, 0, 0],
  "•": [0, 0, 14, 14, 14, 0, 0],
};

function glyph(ch: string): number[] {
  if (ch === "—" || ch === "–") return FONT["-"];
  if (ch === "’" || ch === "‘") return FONT["'"];
  return FONT[ch] ?? FONT["?"];
}

const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = PAPER[0];
  px[i * 3 + 1] = PAPER[1];
  px[i * 3 + 2] = PAPER[2];
}

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
  }
}

function hline(x: number, y: number, w: number, thick: number, c: RGB): void {
  fillRect(x, y, w, thick, c);
}

function textWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return text.length * 6 * scale - scale;
}

function drawChar(x: number, y: number, ch: string, scale: number, c: RGB): void {
  const rows = glyph(ch);
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (rows[r] & (1 << (4 - col))) {
        fillRect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(x: number, y: number, text: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    drawChar(cx, y, ch, scale, c);
    cx += 6 * scale;
  }
}

function drawCentered(y: number, text: string, scale: number, c: RGB): void {
  drawText(Math.round((W - textWidth(text, scale)) / 2), y, text, scale, c);
}

function wrap(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + " " + w : w;
    if (textWidth(next, scale) <= maxWidth || cur === "") {
      cur = next;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// --- PNG encoding (zlib deflate, CRC32) ---
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- Stories: Friday 4 December 2026, as reported that day ---
interface Story {
  kicker: string;
  headline: string;
  body: string;
  source: string;
}

const STORIES: Story[] = [
  {
    kicker: "LEAD STORY  •  RUSSIA",
    headline: "BLAST AT RUSSIA'S NUCLEAR ARMS CENTRE KILLS FIVE",
    body: "AN EXPLOSION AND FIRE AT THE SAROV CENTRE KILLED FIVE STAFF ON FRIDAY. OFFICIALS SAY NO RADIATION LEAKED FROM RUSSIA'S MAIN NUCLEAR ARMS RESEARCH CENTRE.",
    source: "AP",
  },
  {
    kicker: "MIDDLE EAST",
    headline: "HOUTHI STRIKE IN SAUDI ARABIA KILLS SYRIA'S NAVY CHIEF",
    body: "A HOUTHI STRIKE ON A MILITARY BASE IN SAUDI ARABIA KILLED SYRIA'S NAVY COMMANDER AND THREE OTHER SYRIAN OFFICERS.",
    source: "AP",
  },
  {
    kicker: "BRITAIN  •  FRANCE  •  RUSSIA",
    headline: "KREMLIN AIRED FAKE BURNHAM-MACRON CALL, LONDON AND PARIS SAY",
    body: "THE KREMLIN READ OUT A BOGUS TRANSCRIPT OF A PURPORTED CALL BETWEEN UK PRIME MINISTER ANDY BURNHAM AND FRENCH PRESIDENT EMMANUEL MACRON. BOTH CAPITALS DENOUNCED IT AS FAKE.",
    source: "REUTERS",
  },
  {
    kicker: "MARKETS  •  UNITED STATES",
    headline: "STOCKS SLIDE AS OPENAI WARNING AND NVIDIA DELAY RATTLE WALL STREET",
    body: "US STOCKS FELL AFTER AN OPENAI REVENUE-GROWTH WARNING AND NVIDIA CHIEF JENSEN HUANG'S SENATE TESTIMONY. NVIDIA DELAYED ITS QUARTERLY REPORT, CITING WEAK INTERNAL CONTROLS. NOVEMBER JOBS FELL 6,000; UNEMPLOYMENT 4.0%. BITCOIN BELOW $50,000.",
    source: "DOW JONES",
  },
  {
    kicker: "CUBA  •  CANADA",
    headline: "CANADIAN PILOT AND HIS DOG DROP LEAFLETS OVER HAVANA",
    body: "A CANADIAN PILOT FLYING WITH HIS DOG DROPPED LEAFLETS OVER HAVANA CALLING FOR FREE ELECTIONS. CUBA CALLED IT AN AIRSPACE VIOLATION AND SCRAMBLED JETS.",
    source: "AP",
  },
  {
    kicker: "INDONESIA",
    headline: "PAPUA UNREST DEATH TOLL RISES TO 62",
    body: "THE DEATH TOLL ROSE TO 62 IN UNREST IN INDONESIA'S PAPUA REGION AFTER THE INDEPENDENCE ANNIVERSARY.",
    source: "AP",
  },
];

function drawStory(y: number, s: Story, headlineScale: number): number {
  let cy = y;
  drawText(MARGIN, cy, s.kicker, 2, RED);
  const src = "SOURCE: " + s.source;
  drawText(W - MARGIN - textWidth(src, 2), cy, src, 2, GRAY);
  cy += 16;
  const headLines = wrap(s.headline, COLW, headlineScale);
  for (const ln of headLines) {
    drawText(MARGIN, cy, ln, headlineScale, INK);
    cy += 7 * headlineScale + 4;
  }
  cy += 2;
  const bodyLines = wrap(s.body, COLW, 2);
  for (const ln of bodyLines) {
    drawText(MARGIN, cy, ln, 2, DARK);
    cy += 16;
  }
  cy += 4;
  return cy;
}

function main(): void {
  // Masthead: black band with the paper name.
  fillRect(0, 0, W, 104, INK);
  drawCentered(24, "THE WORLD TODAY", 8, WHITE);
  let y = 118;
  drawCentered(y, "FRIDAY, 4 DECEMBER 2026", 3, RED);
  y += 26;
  drawCentered(y, "THE DAY IN WORLD NEWS", 2, INK);
  y += 22;
  hline(MARGIN, y, COLW, 3, INK);
  y += 6;
  hline(MARGIN, y, COLW, 1, INK);
  y += 12;

  // Lead story, larger headline.
  y = drawStory(y, STORIES[0], 5);
  y += 4;
  hline(MARGIN, y, COLW, 2, INK);
  y += 14;

  // Remaining stories, slightly smaller headlines so all six fit.
  for (let i = 1; i < STORIES.length; i++) {
    y = drawStory(y, STORIES[i], 3);
    if (i < STORIES.length - 1) {
      y += 2;
      hline(MARGIN, y, COLW, 1, GRAY);
      y += 12;
    }
  }

  // Also: volcano strip + footer.
  y += 2;
  hline(MARGIN, y, COLW, 2, INK);
  y += 10;
  const also = wrap(
    "ALSO: SHIVELUCH VOLCANO IN KAMCHATKA, RUSSIA ERUPTED, SENDING ASH 10 KM INTO THE SKY. - TIMES NOW",
    COLW,
    2,
  );
  for (const ln of also) {
    drawText(MARGIN, y, ln, 2, DARK);
    y += 18;
  }
  y += 4;
  hline(MARGIN, y, COLW, 1, INK);
  y += 8;
  drawCentered(y, "SOURCES: AP - REUTERS - DOW JONES - TIMES NOW", 2, GRAY);
  y += 18;
  drawCentered(y, "ALL EVENTS REPORTED ON FRIDAY, 4 DECEMBER 2026", 2, GRAY);
  y += 18;

  console.log(`layout bottom y=${y} of ${H}`);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const png = encodePng();
  writeFileSync(join(outDir, "entry.png"), png);
  console.log(`wrote ${join(outDir, "entry.png")} (${png.length} bytes, ${W}x${H})`);
}

main();
