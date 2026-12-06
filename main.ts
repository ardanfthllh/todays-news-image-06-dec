// Today's News in One Image — Sunday 6 December 2026 ($5 sponsor bounty).
// A Node 22+ program, standard library only, no network. It renders a
// one-page newspaper for Sunday 6 December 2026 as a 1024x1024 PNG and
// writes it to /output/entry.png (or $MAKEFUN_OUTPUT_DIR when set).
//
// Everything is drawn in code: a hand-rolled PNG writer (zlib deflate with
// CRC32-checked chunks), a 5x7 pixel font, and flat vector scenes. The news
// is baked into the program: one lead story plus five smaller stories, each
// naming its source and the date 6 December 2026, all first reported that day.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

// ---------------------------------------------------------------------------
// PNG writer: RGB, 8-bit, filter byte 0 on every scanline
// ---------------------------------------------------------------------------

function makeCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = makeCrcTable();

function crcOf(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crcOf(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function writePng(width: number, height: number, rgb: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    raw[y * (1 + width * 3)] = 0;
    rgb.copy(raw, y * (1 + width * 3) + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Drawing surface: a plain RGB buffer with small shape helpers
// ---------------------------------------------------------------------------

type Colour = [number, number, number];

interface Surface {
  w: number;
  h: number;
  px: Buffer;
}

function makeSurface(w: number, h: number, bg: Colour): Surface {
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i += 1) {
    px[i * 3] = bg[0];
    px[i * 3 + 1] = bg[1];
    px[i * 3 + 2] = bg[2];
  }
  return { w, h, px };
}

function dot(s: Surface, x: number, y: number, c: Colour): void {
  if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
  const i = (y * s.w + x) * 3;
  s.px[i] = c[0];
  s.px[i + 1] = c[1];
  s.px[i + 2] = c[2];
}

function box(s: Surface, x: number, y: number, w: number, h: number, c: Colour): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(s.w, Math.ceil(x + w));
  const y1 = Math.min(s.h, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) dot(s, xx, yy, c);
}

function rule(s: Surface, x: number, y: number, w: number, c: Colour, t = 1): void {
  box(s, x, y, w, t, c);
}

function frame(s: Surface, x: number, y: number, w: number, h: number, c: Colour, t = 2): void {
  rule(s, x, y, w, c, t);
  rule(s, x, y + h - t, w, c, t);
  box(s, x, y, t, h, c);
  box(s, x + w - t, y, t, h, c);
}

function seg(s: Surface, x0: number, y0: number, x1: number, y1: number, c: Colour, t = 2): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    box(s, x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

function disc(s: Surface, cx: number, cy: number, r: number, c: Colour): void {
  for (let yy = -r; yy <= r; yy += 1) {
    const half = Math.floor(Math.sqrt(r * r - yy * yy));
    for (let xx = -half; xx <= half; xx += 1) dot(s, cx + xx, cy + yy, c);
  }
}

function tri(s: Surface, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: Colour): void {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const side = (x: number, y: number, ax: number, ay: number, bx: number, by: number): number =>
    (x - bx) * (ay - by) - (ax - bx) * (y - by);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const a = side(x, y, x0, y0, x1, y1) >= 0;
      const b = side(x, y, x1, y1, x2, y2) >= 0;
      const d = side(x, y, x2, y2, x0, y0) >= 0;
      if (a === b && b === d) dot(s, x, y, c);
    }
  }
}

// ---------------------------------------------------------------------------
// 5x7 pixel font: 7 rows of 5 bits per glyph
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  a: ['00000', '00000', '01110', '00001', '01111', '10001', '01111'],
  b: ['10000', '10000', '11110', '10001', '10001', '10001', '11110'],
  c: ['00000', '00000', '01110', '10001', '10000', '10001', '01110'],
  d: ['00001', '00001', '01111', '10001', '10001', '10001', '01111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  f: ['00110', '01000', '01110', '01000', '01000', '01000', '01000'],
  g: ['00000', '01111', '10001', '10001', '01111', '00001', '01110'],
  h: ['10000', '10000', '11110', '10001', '10001', '10001', '10001'],
  i: ['00100', '00000', '01100', '00100', '00100', '00100', '01110'],
  j: ['00010', '00000', '00110', '00010', '00010', '00010', '01100'],
  k: ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
  l: ['01100', '00100', '00100', '00100', '00100', '00100', '01110'],
  m: ['00000', '00000', '11010', '10101', '10101', '10101', '10101'],
  n: ['00000', '00000', '11110', '10001', '10001', '10001', '10001'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  p: ['00000', '00000', '11110', '10001', '11110', '10000', '10000'],
  q: ['00000', '00000', '01111', '10001', '01111', '00001', '00001'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  s: ['00000', '00000', '01111', '10000', '01110', '00001', '11110'],
  t: ['01000', '01000', '11100', '01000', '01000', '01000', '00110'],
  u: ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
  v: ['00000', '00000', '10001', '10001', '10001', '01010', '00100'],
  w: ['00000', '00000', '10001', '10101', '10101', '10101', '01010'],
  x: ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
  y: ['00000', '00000', '10001', '10001', '01111', '00001', '01110'],
  z: ['00000', '00000', '11111', '00010', '00100', '01000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  $: ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '*': ['00000', '00100', '10101', '01110', '10101', '00100', '00000'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '@': ['01110', '10001', '10111', '10101', '10110', '10000', '01110'],
};

const EMPTY_GLYPH = ['00000', '00000', '00000', '00000', '00000', '00000', '00000'];

function measure(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

function putText(s: Surface, x: number, y: number, text: string, scale: number, c: Colour): void {
  let cx = x;
  for (const ch of text) {
    const glyph = GLYPHS[ch] ?? EMPTY_GLYPH;
    for (let row = 0; row < 7; row += 1) {
      const bits = glyph[row]!;
      for (let col = 0; col < 5; col += 1) {
        if (bits[col] === '1') box(s, cx + col * scale, y + row * scale, scale, scale, c);
      }
    }
    cx += 6 * scale;
  }
}

function putTextCentred(s: Surface, cx: number, y: number, text: string, scale: number, c: Colour): void {
  putText(s, cx - Math.floor(measure(text, scale) / 2), y, text, scale, c);
}

function wrap(text: string, scale: number, maxW: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(' ')) {
    const next = cur === '' ? w : `${cur} ${w}`;
    if (measure(next, scale) <= maxW) cur = next;
    else {
      if (cur !== '') out.push(cur);
      cur = w;
    }
  }
  if (cur !== '') out.push(cur);
  return out;
}

function putParagraph(s: Surface, x: number, y: number, text: string, scale: number, maxW: number, c: Colour, gap = 4): number {
  let yy = y;
  for (const line of wrap(text, scale, maxW)) {
    putText(s, x, yy, line, scale, c);
    yy += 7 * scale + gap;
  }
  return yy;
}

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

const PAPER: Colour = [250, 247, 238];
const INK: Colour = [20, 20, 20];
const NAVY: Colour = [24, 48, 96];
const RED: Colour = [178, 34, 34];
const GREY: Colour = [100, 100, 100];
const SAND: Colour = [233, 227, 211];
const GOLD: Colour = [198, 150, 48];
const SKY: Colour = [64, 110, 160];
const WHITE: Colour = [255, 255, 255];

// ---------------------------------------------------------------------------
// The news of Sunday 6 December 2026 (each first reported that day)
// ---------------------------------------------------------------------------

type SceneKind = 'mountain' | 'flame' | 'jet' | 'burst' | 'dome';

interface NewsItem {
  tag: string;
  head: string;
  body: string;
  src: string;
  scene: SceneKind;
}

const LEAD_HEAD = 'FORT HOOD GUNMAN EXECUTED BY FIRING SQUAD';
const LEAD_BODY =
  'Former US Army Maj. Nidal Malik Hasan was executed by firing squad on Saturday at Fort Hood, Texas, the base where he killed 13 people in the 2009 shooting. Courts had cleared the way for the sentence, the first US military execution in decades.';
const LEAD_SRC = 'Associated Press - 6 December 2026';

const ITEMS: NewsItem[] = [
  {
    tag: 'PAKISTAN',
    head: 'MINE SIEGE ENDS, EIGHT DEAD',
    body: 'Gunmen who seized the Reko Diq mine camp were killed after eight hostages died, including an Australian and two South Africans.',
    src: 'AP - 6 December 2026',
    scene: 'mountain',
  },
  {
    tag: 'CHINA',
    head: 'TUNNEL FIRE KILLS 26',
    body: 'A truck caught fire in the Jikeng tunnel in Fujian, killing 26 people, state media reported.',
    src: 'AP - 6 December 2026',
    scene: 'flame',
  },
  {
    tag: 'MIDDLE EAST',
    head: 'US JET DOWN NEAR HORMUZ',
    body: 'A US F-16 went down near the Strait of Hormuz and its pilot was rescued by an unmanned boat, officials said.',
    src: 'Reuters - 6 December 2026',
    scene: 'jet',
  },
  {
    tag: 'YEMEN',
    head: 'SAUDI COALITION HITS HOUTHIS',
    body: 'The Saudi-led coalition said it struck Houthi targets after the group threatened Riyadh.',
    src: 'Reuters - 6 December 2026',
    scene: 'burst',
  },
  {
    tag: 'UNITED STATES',
    head: 'DEMOCRATS PRESS ON IRAN WAR',
    body: "Democrats sought leverage in funding talks to restrict President Trump's war in Iran as a shutdown loomed.",
    src: 'AP - 6 December 2026',
    scene: 'dome',
  },
];

// ---------------------------------------------------------------------------
// Scenes. Icons are laid out in a 200x200 space and scaled into their box;
// the lead banner is drawn with its own wide layout.
// ---------------------------------------------------------------------------

function paintIcon(s: Surface, x: number, y: number, w: number, h: number, kind: SceneKind): void {
  box(s, x, y, w, h, SAND);
  frame(s, x, y, w, h, INK, 2);
  const sx = w / 200;
  const sy = h / 200;
  const sc = Math.min(sx, sy);
  const X = (v: number): number => Math.round(x + v * sx);
  const Y = (v: number): number => Math.round(y + v * sy);
  const Wd = (v: number): number => Math.max(1, Math.round(v * sx));
  const Ht = (v: number): number => Math.max(1, Math.round(v * sy));
  const fill = (a: number, b: number, c: number, d: number, col: Colour): void =>
    box(s, X(a), Y(b), Wd(c), Ht(d), col);
  const line = (a: number, b: number, c: number, d: number, col: Colour, t = 3): void =>
    seg(s, X(a), Y(b), X(c), Y(d), col, Math.max(1, Math.round(t * sc)));
  const ball = (a: number, b: number, r: number, col: Colour): void =>
    disc(s, X(a), Y(b), Math.max(1, Math.round(r * sc)), col);
  const wedge = (a: number, b: number, c: number, d: number, e: number, f: number, col: Colour): void =>
    tri(s, X(a), Y(b), X(c), Y(d), X(e), Y(f), col);

  if (kind === 'mountain') {
    wedge(8, 192, 192, 192, 100, 36, [122, 98, 62]);
    wedge(60, 192, 140, 192, 100, 96, [84, 66, 40]);
    ball(100, 150, 22, INK);
    box(s, X(78), Y(150), Wd(44), Ht(42), INK);
    ball(58, 66, 9, GOLD);
    ball(142, 52, 7, GOLD);
    ball(120, 88, 6, GOLD);
  } else if (kind === 'flame') {
    fill(20, 180, 160, 12, INK);
    wedge(40, 180, 92, 180, 62, 58, RED);
    wedge(92, 180, 152, 180, 122, 38, GOLD);
    wedge(72, 180, 122, 180, 96, 96, [240, 120, 30]);
    ball(66, 44, 7, RED);
    ball(136, 30, 6, GOLD);
    ball(100, 26, 5, RED);
  } else if (kind === 'jet') {
    line(28, 152, 172, 48, [110, 110, 110], 12);
    wedge(150, 34, 178, 62, 148, 66, RED);
    wedge(96, 108, 128, 84, 84, 92, [110, 110, 110]);
    wedge(84, 128, 116, 104, 72, 112, [110, 110, 110]);
    line(20, 160, 60, 140, WHITE, 4);
    ball(176, 44, 8, GOLD);
  } else if (kind === 'burst') {
    box(s, X(0), Y(164), Wd(200), Ht(36), [190, 160, 110]);
    for (let i = 0; i < 5; i += 1) fill(18 + i * 38, 128, 24, 36, INK);
    ball(100, 84, 34, GOLD);
    ball(100, 84, 20, [240, 120, 30]);
    ball(100, 84, 9, RED);
    wedge(100, 30, 112, 62, 88, 62, GOLD);
    wedge(154, 84, 122, 96, 122, 72, GOLD);
    wedge(46, 84, 78, 96, 78, 72, GOLD);
    wedge(100, 138, 112, 106, 88, 106, GOLD);
    ball(150, 40, 6, GREY);
    ball(52, 52, 5, GREY);
  } else {
    fill(28, 172, 144, 10, INK);
    fill(56, 150, 88, 22, INK);
    ball(100, 74, 46, NAVY);
    box(s, X(54), Y(74), Wd(92), Ht(76), NAVY);
    box(s, X(96), Y(14), Wd(8), Ht(16), GOLD);
    ball(100, 14, 6, GOLD);
    for (let i = 0; i < 4; i += 1) fill(64 + i * 20, 108, 10, 42, WHITE);
  }
}

function paintBanner(s: Surface, x: number, y: number, w: number, h: number): void {
  box(s, x, y, w, h, SKY);
  frame(s, x, y, w, h, INK, 2);
  // Sun and clouds.
  disc(s, x + w - 90, y + 34, 22, GOLD);
  disc(s, x + 150, y + 30, 14, WHITE);
  disc(s, x + 172, y + 26, 18, WHITE);
  disc(s, x + 196, y + 32, 12, WHITE);
  // Skyline.
  const base = y + h;
  const heights = [52, 78, 44, 92, 60, 84, 48, 70, 58];
  let bx = x + 12;
  const step = Math.floor((w - 220) / heights.length);
  for (const hh of heights) {
    box(s, bx, base - hh - 8, step - 10, hh, INK);
    bx += step;
  }
  box(s, x, base - 8, w, 8, INK);
  // Globe on the left.
  const gcX = x + 92;
  const gcY = y + Math.floor(h / 2) + 4;
  const gr = Math.floor(h / 2) - 14;
  disc(s, gcX, gcY, gr, [46, 110, 70]);
  disc(s, gcX, gcY, gr - 8, [120, 190, 220]);
  seg(s, gcX - gr, gcY, gcX + gr, gcY, WHITE, 2);
  seg(s, gcX, gcY - gr, gcX, gcY + gr, WHITE, 2);
  disc(s, gcX - 14, gcY - 12, 12, [46, 110, 70]);
  disc(s, gcX + 18, gcY + 16, 10, [46, 110, 70]);
  // Ring the globe so the land stays inside its outline.
  for (let a = 0; a < 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    dot(s, Math.round(gcX + gr * Math.cos(rad)), Math.round(gcY + gr * Math.sin(rad)), WHITE);
  }
}

// ---------------------------------------------------------------------------
// Page layout (1024 x 1024): navy masthead, full-width lead, banner, strips
// ---------------------------------------------------------------------------

function renderPage(): Buffer {
  const W = 1024;
  const H = 1024;
  const s = makeSurface(W, H, PAPER);
  const M = 28;

  // Masthead band.
  box(s, 0, 0, W, 100, NAVY);
  putTextCentred(s, W / 2, 20, 'THE SUNDAY WORLD', 6, WHITE);
  putTextCentred(s, W / 2, 68, 'SUNDAY, 6 DECEMBER 2026', 2, GOLD);
  rule(s, 0, 100, W, GOLD, 4);

  // Lead story, full width.
  let yy = 118;
  putText(s, M, yy, 'LEAD STORY - UNITED STATES, FORT HOOD', 2, RED);
  yy += 26;
  for (const line of wrap(LEAD_HEAD, 4, W - 2 * M)) {
    putText(s, M, yy, line, 4, INK);
    yy += 7 * 4 + 5;
  }
  yy += 4;
  rule(s, M, yy, W - 2 * M, INK, 2);
  yy += 12;
  yy = putParagraph(s, M, yy, LEAD_BODY, 2, W - 2 * M, INK, 5);
  yy += 6;
  putText(s, M, yy, LEAD_SRC, 2, GREY);

  // Banner scene under the lead.
  const bannerY = 322;
  paintBanner(s, M, bannerY, W - 2 * M, 118);

  // Five strips.
  const listTop = 462;
  putText(s, M, listTop, 'MORE WORLD NEWS', 2, RED);
  rule(s, M, listTop + 20, W - 2 * M, INK, 2);
  const stripH = 92;
  const stripGap = 6;
  ITEMS.forEach((item, i) => {
    const top = listTop + 30 + i * (stripH + stripGap);
    const icon = 78;
    paintIcon(s, M, top + 4, icon, icon, item.scene);
    const tx = M + icon + 14;
    const tw = W - M - tx;
    putText(s, tx, top + 2, `${item.tag}: ${item.head}`, 2, INK);
    const after = putParagraph(s, tx, top + 24, item.body, 2, tw, INK, 4);
    putText(s, tx, after + 2, item.src, 2, GREY);
    if (i < ITEMS.length - 1) rule(s, M, top + stripH + 2, W - 2 * M, SAND, 2);
  });

  // Footer.
  rule(s, M, 986, W - 2 * M, INK, 2);
  putTextCentred(s, W / 2, 994, 'Sources: Associated Press, Reuters - All stories reported 6 December 2026', 1, GREY);

  return writePng(W, H, s.px);
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const png = renderPage();
  const outPath = join(outDir, 'entry.png');
  writeFileSync(outPath, png);
  console.log(`wrote ${outPath}: ${png.length} bytes, 1024x1024 PNG`);
  // Gate self-check: the gate refuses a PNG over 1 MiB or over 1024x1024.
  if (png.length > 1048576) {
    console.error(`picture cap: entry.png is ${png.length} bytes (max 1048576)`);
    process.exitCode = 1;
  }
}

main();
