// All the drawing for Lantern Path: six gardens at night, and the light that wakes them up.
import { isGlass, isLamp, isLantern, isTurnable, lampWay, type Beam, type Tint } from './lantern-core';
import { circle, oval } from './shared';

type Ctx = CanvasRenderingContext2D;
type Bit = 'grass' | 'flower' | 'pad' | 'ripple' | 'leaf' | 'pebble' | 'crystal' | 'drift' | 'star';
interface Garden {
  name: string;
  /** What's new here, for the line under the game. */
  how: string;
  sky: string[]; hills: string[];
  trees: 'round' | 'reeds' | 'pines' | 'crystals' | 'clouds';
  /** Colours in full light. `night` is what the dark turns them into. */
  ground: string[]; edge: string[]; rock: string[]; night: string;
  bits: Bit[]; petals: string[];
}
export const GARDENS: Garden[] = [
  {
    name: 'Moonlit Garden', how: 'Tap a mirror to turn it. Bounce the light to every lantern.',
    sky: ['#0f1742', '#263a86', '#4d6bb5'], hills: ['#1c2d6b', '#142152'], trees: 'round',
    ground: ['#86cf70', '#68b055'], edge: ['#a9b3d6', '#59638f'], rock: ['#8f99ba', '#c0c9e2', '#6cb85c'], night: '#5a64ad',
    bits: ['grass', 'grass', 'flower', 'pebble'], petals: ['#ffffff', '#ffd1e3', '#fff0a0'],
  },
  {
    name: 'Lily Pond', how: 'Green glass mirrors bounce the light and let it through too.',
    sky: ['#08243f', '#135273', '#2f8b98'], hills: ['#0f4460', '#0a3049'], trees: 'reeds',
    ground: ['#4cc3c6', '#38a5ae'], edge: ['#c9a36c', '#74573a'], rock: ['#8698ae', '#b7c7d8', '#63b56e'], night: '#4f69ad',
    bits: ['pad', 'ripple', 'ripple', 'pad'], petals: ['#ff9cc8', '#ffffff'],
  },
  {
    name: 'Maple Hollow', how: 'Two lamps! You need the light from both.',
    sky: ['#24113f', '#65295c', '#c05a58'], hills: ['#4a1e4d', '#331439'], trees: 'round',
    ground: ['#e2b069', '#c79350'], edge: ['#b5764c', '#5d3927'], rock: ['#97849a', '#c2b1c0', '#c96a3a'], night: '#6a5aa3',
    bits: ['leaf', 'leaf', 'leaf', 'pebble'], petals: ['#e2502f', '#f0822b', '#c93434'],
  },
  {
    name: 'Crystal Cave', how: 'Light that goes in one moon door comes out of its twin.',
    sky: ['#0e0928', '#231758', '#43308c'], hills: ['#2a1d66', '#1a1147'], trees: 'crystals',
    ground: ['#a79be0', '#8a7cc8'], edge: ['#7b67c4', '#382b72'], rock: ['#6f62a8', '#a497dc', '#7fe3e0'], night: '#5a51a0',
    bits: ['crystal', 'pebble', 'crystal', 'pebble'], petals: ['#8ff0ec', '#ff9ee0', '#d7c4ff'],
  },
  {
    name: 'Snowy Hill', how: 'Coloured glass paints the light. Pink and blue lanterns need light to match.',
    sky: ['#0b1a3a', '#21467c', '#5b8dbd'], hills: ['#5c7fae', '#3f6192'], trees: 'pines',
    ground: ['#dbe7f6', '#bfd0e8'], edge: ['#b7cce8', '#5f7aa6'], rock: ['#8a97b3', '#b4c0d6', '#ffffff'], night: '#5b6bab',
    bits: ['drift', 'drift', 'pebble', 'drift'], petals: ['#ffffff'],
  },
  {
    name: 'Cloud Temple', how: 'Everything you know, all at once.',
    sky: ['#170f47', '#4c3096', '#b06bbd'], hills: ['#6a4db0', '#4d3592'], trees: 'clouds',
    ground: ['#efdcb0', '#d0b67e'], edge: ['#f3c65f', '#a06d25'], rock: ['#b0a6d8', '#e4defa', '#ffffff'], night: '#6660b0',
    bits: ['star', 'pebble', 'star', 'star'], petals: ['#f0b93f'],
  },
];

const TAU = Math.PI * 2;
/** For each tint: the light it throws, the colour of the beam, and the palest part. */
const TINTS = [['#ffdc96', '#ffbe32', '#fffbe6'], ['#ff8db8', '#ff4488', '#fff0f6'], ['#86c6ff', '#2f97ff', '#eef8ff']];
const INK = '#231b47';

export interface Place { w: number; h: number; x: number; y: number; cell: number; n: number }
const at = (c: Ctx, p: Place, id: number, draw: () => void, scale = 1) => {
  c.save();
  c.translate(p.x + ((id % p.n) + 0.5) * p.cell, p.y + (Math.floor(id / p.n) + 0.5) * p.cell);
  c.scale(p.cell * scale, p.cell * scale);
  draw();
  c.restore();
};
const mix = (a: string, b: string, f: number) => {
  const [x, y] = [a, b].map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)));
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * f)).join()})`;
};
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
};
function dice(seed: number) {
  let s = (seed * 7919 + 17) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A soft round glow, made once for each colour. */
const glows = new Map<string, HTMLCanvasElement>();
function glow(c: Ctx, x: number, y: number, r: number, colour: string, strength: number) {
  if (strength <= 0.01 || r <= 0) return;
  let picture = glows.get(colour);
  if (!picture) {
    picture = document.createElement('canvas');
    picture.width = picture.height = 128;
    const to = picture.getContext('2d')!;
    const fade = to.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [stop, a] of [[0, 'ff'], [0.25, '9c'], [0.55, '38'], [1, '00']] as const) fade.addColorStop(stop, colour + a);
    to.fillStyle = fade;
    to.fillRect(0, 0, 128, 128);
    glows.set(colour, picture);
  }
  c.globalAlpha = Math.min(1, strength);
  c.drawImage(picture, x - r, y - r, r * 2, r * 2);
  c.globalAlpha = 1;
}

// ---- the parts that stay still, painted once for each level and screen size
let scene: { key: string; picture: HTMLCanvasElement } | undefined;
function paintScene(c: Ctx, p: Place, cells: string, level: number, garden: Garden) {
  const ratio = c.getTransform().a;
  const key = [p.w, p.h, p.x, p.y, p.cell, ratio, level].join();
  if (scene?.key !== key) {
    const picture = document.createElement('canvas');
    picture.width = Math.round(p.w * ratio);
    picture.height = Math.round(p.h * ratio);
    const to = picture.getContext('2d')!;
    to.scale(ratio, ratio);
    backdrop(to, p, garden);
    plot(to, p, cells, level, garden);
    scene = { key, picture };
  }
  c.drawImage(scene.picture, 0, 0, p.w, p.h);
}

function backdrop(c: Ctx, p: Place, g: Garden) {
  const { w, h } = p;
  const random = dice(3);
  const sky = c.createLinearGradient(0, 0, 0, h);
  g.sky.forEach((s, i) => sky.addColorStop(i / 2, s));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const cave = g.trees === 'crystals';
  for (let k = 0; k < (w * h) / 7000; k++) circle(c, random() * w, random() * h * 0.8, 0.6 + random() * 1.3, `rgba(255,255,255,${0.3 + random() * 0.6})`);
  if (!cave) {
    const r = Math.min(38, Math.max(17, Math.min(w, h) * 0.05));
    const [x, y] = [w - r * 2.2, r * 1.7];
    glow(c, x, y, r * 3.4, '#cfe0ff', 0.6);
    circle(c, x, y, r, '#fdf6df');
    for (const [dx, dy, s] of [[-0.35, -0.2, 0.2], [0.3, 0.25, 0.26], [0.2, -0.45, 0.13]]) circle(c, x + dx * r, y + dy * r, r * s, '#ece0bd');
  }
  for (const [layer, colour] of g.hills.entries()) {
    const base = h * (0.66 + layer * 0.17);
    const up = h * 0.06;
    const hill = (x: number) => base + Math.sin(x / (w * 0.14 + 60) + layer * 2.3) * up;
    c.fillStyle = colour;
    c.strokeStyle = colour;
    for (let x = random() * 30; x < w; x += 26 + random() * 60) tree(c, g.trees, x, hill(x) + 4, (0.7 + random() * 0.7) * Math.min(90, h * 0.13) * (0.8 + layer * 0.4), colour, random);
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 12; x += 12) c.lineTo(x, hill(x));
    c.lineTo(w, h);
    c.fillStyle = colour;
    c.fill();
  }
  if (!cave) return;
  // The roof of the cave
  c.fillStyle = g.hills[1];
  c.beginPath();
  c.moveTo(0, 0);
  for (let x = 0; x < w; x += 34) {
    c.lineTo(x + 17, 10 + random() * Math.min(70, h * 0.09));
    c.lineTo(x + 34, 6);
  }
  c.lineTo(w, 0);
  c.fill();
}

function tree(c: Ctx, kind: Garden['trees'], x: number, y: number, tall: number, colour: string, random: () => number) {
  if (kind === 'clouds') {
    for (const [dx, dy, r] of [[-0.5, 0, 0.32], [0, -0.16, 0.44], [0.5, 0, 0.34]]) circle(c, x + dx * tall, y + dy * tall, r * tall, colour);
  } else if (kind === 'round') {
    c.fillRect(x - tall * 0.04, y - tall * 0.5, tall * 0.08, tall * 0.5);
    for (const [dx, dy, r] of [[-0.2, -0.55, 0.22], [0.2, -0.58, 0.22], [0, -0.78, 0.26]]) circle(c, x + dx * tall, y + dy * tall, r * tall, colour);
  } else if (kind === 'reeds') {
    c.lineWidth = Math.max(2, tall * 0.03);
    for (let k = -1; k <= 1; k++) {
      const lean = k * tall * 0.13 + (random() - 0.5) * 8;
      c.beginPath();
      c.moveTo(x + k * 5, y);
      c.quadraticCurveTo(x + k * 5, y - tall * 0.5, x + lean, y - tall * (0.85 + random() * 0.2));
      c.stroke();
      oval(c, x + lean, y - tall * 0.86, tall * 0.04, tall * 0.13, colour);
    }
  } else {
    const steps = kind === 'pines' ? 3 : 1;
    for (let k = 0; k < steps; k++) {
      const top = y - tall * (1 - k * 0.24);
      const half = tall * (kind === 'pines' ? 0.16 + k * 0.07 : 0.13 + random() * 0.08);
      c.beginPath();
      c.moveTo(x + (kind === 'pines' ? 0 : (random() - 0.5) * half), top);
      c.lineTo(x + half, kind === 'pines' ? top + tall * 0.42 : y - tall * 0.3);
      c.lineTo(x + half * 0.7, y);
      c.lineTo(x - half * 0.7, y);
      c.lineTo(x - half, kind === 'pines' ? top + tall * 0.42 : y - tall * 0.4);
      c.fill();
    }
  }
}

/** The garden itself: its edge, the ground, little things growing there, and the rocks. */
function plot(c: Ctx, p: Place, cells: string, level: number, g: Garden) {
  const { cell, n } = p;
  const wide = cell * n;
  const rim = Math.min(9, cell * 0.16);
  const round = cell * 0.22;
  c.save();
  c.shadowColor = 'rgba(5,4,25,.55)';
  c.shadowBlur = 26;
  c.shadowOffsetY = 8;
  box(c, p.x - rim, p.y - rim, wide + rim * 2, wide + rim * 2, round + rim, g.edge[1]);
  c.restore();
  box(c, p.x - rim, p.y - rim, wide + rim * 2, wide + rim * 2 - rim * 0.55, round + rim, g.edge[0]);
  c.beginPath();
  c.roundRect(p.x, p.y, wide, wide, round);
  c.clip();
  const random = dice(level + 5);
  for (let id = 0; id < n * n; id++) {
    const [col, row] = [id % n, Math.floor(id / n)];
    c.fillStyle = g.ground[1];
    c.fillRect(p.x + col * cell, p.y + row * cell, cell + 1, cell + 1);
    // Each square is a soft tile, so it's easy to see what lines up
    const gap = cell * 0.025;
    box(c, p.x + col * cell + gap, p.y + row * cell + gap, cell - gap * 2, cell - gap * 2, cell * 0.12, (col + row) % 2 ? mix(g.ground[0], g.ground[1], 0.45) : mix(g.ground[0], '#ffffff', 0.16));
  }
  for (let id = 0; id < n * n; id++) at(c, p, id, () => {
    const free = cells[id] === '.';
    for (let k = 0; k < (free ? 3 : 1); k++) {
      const corner = Math.floor(random() * 4);
      const [x, y] = free ? [(random() - 0.5) * 0.72, (random() - 0.5) * 0.72] : [corner % 2 ? 0.4 : -0.4, corner > 1 ? 0.4 : -0.4];
      bit(c, g.bits[Math.floor(random() * 4)], x, y, 0.8 + random() * 0.5, g, random);
    }
    if (cells[id] === '#') rock(c, g, random);
  });
}

function bit(c: Ctx, kind: Bit, x: number, y: number, s: number, g: Garden, random: () => number) {
  const petal = g.petals[Math.floor(random() * g.petals.length)];
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineCap = 'round';
  if (kind === 'grass') {
    c.strokeStyle = '#4f9a4a';
    c.lineWidth = 0.022;
    c.beginPath();
    for (const k of [-1, 0, 1]) {
      c.moveTo(k * 0.02, 0.05);
      c.quadraticCurveTo(k * 0.03, 0, k * 0.055, -0.05 - (k ? 0 : 0.03));
    }
    c.stroke();
  } else if (kind === 'flower') {
    for (let k = 0; k < 5; k++) circle(c, Math.cos((k / 5) * TAU) * 0.045, Math.sin((k / 5) * TAU) * 0.045, 0.034, petal);
    circle(c, 0, 0, 0.03, '#f5a623');
  } else if (kind === 'pad') {
    const turn = random() * TAU;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 0.13, turn, turn + TAU - 0.6);
    c.closePath();
    c.fillStyle = '#4da65a';
    c.fill();
    c.strokeStyle = '#37864a';
    c.lineWidth = 0.014;
    c.stroke();
    if (random() < 0.4) {
      for (let k = 0; k < 6; k++) oval(c, Math.cos((k / 6) * TAU) * 0.045, Math.sin((k / 6) * TAU) * 0.045, 0.045, 0.024, petal, (k / 6) * TAU);
      circle(c, 0, 0, 0.022, '#ffd34d');
    }
  } else if (kind === 'ripple') {
    c.strokeStyle = 'rgba(255,255,255,.4)';
    c.lineWidth = 0.016;
    c.beginPath();
    c.arc(0, 0.05, 0.12, Math.PI * 1.2, Math.PI * 1.8);
    c.stroke();
  } else if (kind === 'leaf') {
    c.rotate(random() * TAU);
    c.beginPath();
    for (let k = 0; k < 10; k++) c.lineTo(Math.cos((k / 10) * TAU) * (k % 2 ? 0.035 : 0.085), Math.sin((k / 10) * TAU) * (k % 2 ? 0.035 : 0.085));
    c.closePath();
    c.fillStyle = petal;
    c.fill();
    c.strokeStyle = 'rgba(90,30,20,.6)';
    c.lineWidth = 0.014;
    c.beginPath();
    c.moveTo(-0.03, 0);
    c.lineTo(0.12, 0);
    c.stroke();
  } else if (kind === 'crystal') {
    for (const [dx, tall] of [[-0.05, 0.1], [0.05, 0.08], [0, 0.17]]) {
      c.beginPath();
      c.moveTo(dx - 0.032, 0.06);
      c.lineTo(dx - 0.032, 0.05 - tall * 0.6);
      c.lineTo(dx, 0.05 - tall);
      c.lineTo(dx + 0.032, 0.05 - tall * 0.6);
      c.lineTo(dx + 0.032, 0.06);
      c.fillStyle = petal;
      c.fill();
    }
  } else if (kind === 'drift') {
    oval(c, 0, 0.02, 0.13, 0.045, 'rgba(150,175,215,.55)');
    oval(c, 0, 0, 0.12, 0.042, '#ffffff');
  } else if (kind === 'star') {
    c.beginPath();
    for (let k = 0; k < 8; k++) c.lineTo(Math.cos((k / 8) * TAU) * (k % 2 ? 0.025 : 0.085), Math.sin((k / 8) * TAU) * (k % 2 ? 0.025 : 0.085));
    c.fillStyle = petal;
    c.fill();
  } else {
    oval(c, 0, 0.012, 0.045, 0.032, 'rgba(40,30,70,.25)');
    oval(c, 0, 0, 0.042, 0.03, g.rock[1]);
  }
  c.restore();
}

function rock(c: Ctx, g: Garden, random: () => number) {
  const [body, shine, cap] = g.rock;
  oval(c, 0, 0.27, 0.4, 0.12, 'rgba(20,14,50,.35)');
  if (random() < 0.5) c.scale(-1, 1);
  const outline = () => {
    c.beginPath();
    c.moveTo(-0.36, 0.26);
    c.bezierCurveTo(-0.46, 0.02, -0.3, -0.16, -0.14, -0.2);
    c.bezierCurveTo(0, -0.36, 0.22, -0.3, 0.28, -0.12);
    c.bezierCurveTo(0.44, -0.04, 0.42, 0.18, 0.36, 0.26);
    c.quadraticCurveTo(0, 0.36, -0.36, 0.26);
    c.closePath();
  };
  outline();
  c.fillStyle = body;
  c.fill();
  c.save();
  c.clip();
  oval(c, -0.14, -0.02, 0.2, 0.14, shine, -0.5);
  // Moss, leaves or snow on top
  c.beginPath();
  c.moveTo(-0.3, -0.12);
  c.quadraticCurveTo(-0.16, 0.02, -0.04, -0.13);
  c.quadraticCurveTo(0.08, 0.02, 0.18, -0.1);
  c.quadraticCurveTo(0.28, 0.02, 0.4, -0.06);
  c.lineTo(0.4, -0.5);
  c.lineTo(-0.4, -0.5);
  c.fillStyle = cap;
  c.fill();
  c.restore();
  outline();
  c.strokeStyle = mix(body, INK, 0.65);
  c.lineWidth = 0.035;
  c.lineJoin = 'round';
  c.stroke();
}

// ---- the light
/** Part of a beam, from `from` to `to` (0 to 1) along its step, fading as it goes out. */
export interface Ray extends Beam { from: number; to: number; alpha: number }
function rays(c: Ctx, list: Ray[], tint: Tint, x: number, y: number, cell: number) {
  c.beginPath();
  for (const b of list) {
    if (b.tint !== tint || b.to <= b.from) continue;
    const [dx, dy] = [b.x2 - b.x1, b.y2 - b.y1];
    c.moveTo(x + (b.x1 + 0.5 + dx * b.from) * cell, y + (b.y1 + 0.5 + dy * b.from) * cell);
    c.lineTo(x + (b.x1 + 0.5 + dx * b.to) * cell, y + (b.y1 + 0.5 + dy * b.to) * cell);
  }
}

export interface View {
  level: number;
  cells: string;
  time: number;
  /** For each cell: which way a mirror leans (in turns of 90 degrees), how brightly it is lit (0 to 1), and how much it is bouncing. */
  lean: Map<number, number>; lit: Map<number, number>; bounce: Map<number, number>;
  rays: Ray[];
  /** From 0 to 1 as the garden wakes up at the end of a level. */
  day: number;
  hint: number | undefined;
  calm: boolean;
  /** Set while nothing is changing, to name the picture so it can be kept instead of painted again. */
  still: string | undefined;
}

/** The dark over the garden, with holes in it where there's light. It's small and blurry on purpose. */
const dark = document.createElement('canvas');
function nightfall(c: Ctx, p: Place, v: View, g: Garden) {
  const k = 9;
  const size = p.n * k;
  if (dark.width !== size) dark.width = dark.height = size;
  const to = dark.getContext('2d')!;
  to.globalCompositeOperation = 'source-over';
  to.fillStyle = mix(g.night, '#fff6e4', v.day);
  to.fillRect(0, 0, size, size);
  to.globalCompositeOperation = 'lighter';
  to.lineCap = 'round';
  for (const [tint, [light]] of TINTS.entries()) {
    const mine = v.rays.filter((r) => r.tint === tint);
    if (!mine.length) continue;
    to.strokeStyle = light;
    rays(to, mine, tint as Tint, 0, 0, k);
    for (const [wide, a] of [[2.3, 0.05], [1.9, 0.06], [1.5, 0.07], [1.15, 0.08], [0.85, 0.1], [0.55, 0.12]]) {
      to.lineWidth = wide * k;
      to.globalAlpha = a;
      to.stroke();
    }
  }
  for (const [id, f] of v.lit) {
    const cell = v.cells[id];
    if (!isLantern(cell) && !isLamp(cell)) continue;
    glow(to, ((id % p.n) + 0.5) * k, (Math.floor(id / p.n) + 0.5) * k, k * (isLamp(cell) ? 1.3 : 2.3) * f, TINTS[cell === 'R' ? 1 : cell === 'U' ? 2 : 0][0], f * (isLamp(cell) ? 0.45 : 0.85));
  }
  c.save();
  c.beginPath();
  c.roundRect(p.x, p.y, p.cell * p.n, p.cell * p.n, p.cell * 0.22);
  c.clip();
  c.globalCompositeOperation = 'multiply';
  c.imageSmoothingQuality = 'high';
  c.drawImage(dark, p.x, p.y, p.cell * p.n, p.cell * p.n);
  c.restore();
}

/** The mark shared by rose or blue glass and the lanterns that need it: a flower, or a drop. */
function mark(c: Ctx, tint: number, r: number, fill: string) {
  if (tint === 1) {
    for (let k = 0; k < 5; k++) circle(c, Math.cos((k / 5) * TAU - TAU / 4) * r * 0.6, Math.sin((k / 5) * TAU - TAU / 4) * r * 0.6, r * 0.46, fill);
    return;
  }
  c.beginPath();
  c.moveTo(0, -r * 1.15);
  c.bezierCurveTo(r * 0.95, -r * 0.1, r * 0.85, r, 0, r);
  c.bezierCurveTo(-r * 0.85, r, -r * 0.95, -r * 0.1, 0, -r * 1.15);
  c.fillStyle = fill;
  c.fill();
}

/** What a mirror stands on: a brass turntable if it turns, or a block of stone if it's stuck. */
function stand(c: Ctx, kind: string, lit: number, day: number) {
  oval(c, 0, 0.05, 0.43, 0.41, 'rgba(10,6,35,.35)');
  if (kind === 'fixed') {
    box(c, -0.36, -0.36, 0.72, 0.74, 0.1, '#4e4c68');
    box(c, -0.36, -0.36, 0.72, 0.68, 0.1, mix('#77758f', '#b5b2c4', Math.max(lit, day) * 0.8));
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) circle(c, x * 0.27, y * 0.25 - 0.02, 0.035, '#4e4c68');
    return;
  }
  const glass = kind === 'glass';
  circle(c, 0, 0.015, 0.42, glass ? '#1f7f74' : '#9a6a1f');
  circle(c, 0, -0.01, 0.42, glass ? '#6fe0c8' : '#f2c25a');
  const plate = c.createRadialGradient(0, -0.1, 0.04, 0, 0, 0.37);
  const bright = Math.max(lit * 0.75, day * 0.4);
  plate.addColorStop(0, mix(glass ? '#1d6f78' : '#4a55b0', glass ? '#d6fff0' : '#fff0bd', bright));
  plate.addColorStop(1, mix(glass ? '#114450' : '#2a2f78', glass ? '#4db9ab' : '#d99a3c', bright));
  circle(c, 0, -0.01, 0.355, plate);
  // Four studs show the two ways it can point
  for (let k = 0; k < 4; k++) circle(c, Math.cos((k + 0.5) * TAU / 4) * 0.387, Math.sin((k + 0.5) * TAU / 4) * 0.387 - 0.01, 0.02, glass ? '#e9fff8' : '#fff3cf');
}
function mirror(c: Ctx, kind: string, lean: number, lit: number) {
  c.rotate(-TAU / 8 + (lean * TAU) / 4);
  c.translate(0, -0.005);
  box(c, -0.36, -0.05, 0.72, 0.15, 0.06, 'rgba(10,6,35,.45)');
  const metal = c.createLinearGradient(0, -0.08, 0, 0.08);
  const [top, middle, low] = kind === 'fixed' ? ['#d9d7e6', '#a5a2ba', '#7d7a95'] : kind === 'glass' ? ['#e4fff6', '#7ff0d6', '#35b8a4'] : ['#ffffff', '#bcd4ff', '#7ba0ee'];
  metal.addColorStop(0, top);
  metal.addColorStop(0.5, mix(middle, '#ffffff', lit * 0.6));
  metal.addColorStop(1, low);
  box(c, -0.36, -0.075, 0.72, 0.15, 0.055, INK);
  box(c, -0.335, -0.052, 0.67, 0.104, 0.04, metal);
  if (kind === 'glass') for (const x of [-0.18, 0, 0.18]) box(c, x - 0.012, -0.052, 0.024, 0.104, 0, 'rgba(20,90,90,.55)'); // cut glass
  else box(c, -0.29, -0.036, 0.4, 0.026, 0.013, 'rgba(255,255,255,.85)');
  for (const x of [-0.34, 0.34]) {
    circle(c, x, 0, 0.062, INK);
    circle(c, x, 0, 0.042, kind === 'fixed' ? '#8f8ca6' : kind === 'glass' ? '#b6ffe9' : '#ffd76e');
  }
}

function lantern(c: Ctx, kind: string, f: number, time: number, calm: boolean) {
  const tint = kind === 'R' ? 1 : kind === 'U' ? 2 : 0;
  const [cold, edge, warm, hot] = [['#7d7bb0', '#565389', '#ffd45c', '#ff8f2e'], ['#a5648f', '#74406b', '#ff9cc2', '#f23f82'], ['#5f86bd', '#3d5d94', '#a8deff', '#2b8ff5']][tint];
  oval(c, 0, 0.4, 0.2, 0.05, 'rgba(10,6,35,.35)');
  if (!calm) c.rotate(Math.sin(time * 1.6 + kind.charCodeAt(0)) * 0.03 * f);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 0.045;
  c.beginPath();
  c.arc(0, -0.34, 0.09, Math.PI, 0);
  c.moveTo(0, 0.3);
  c.lineTo(0, 0.42);
  c.stroke();
  circle(c, 0, 0.36, 0.035, mix('#8a5a78', '#ff6a4d', f));
  const paper = c.createRadialGradient(0, 0.02, 0.02, 0, 0, 0.34);
  paper.addColorStop(0, mix(cold, '#fffbe0', f));
  paper.addColorStop(0.45, mix(cold, warm, f));
  paper.addColorStop(1, mix(edge, hot, f));
  c.beginPath();
  c.moveTo(-0.15, -0.28);
  c.bezierCurveTo(-0.38, -0.22, -0.38, 0.2, -0.15, 0.26);
  c.lineTo(0.15, 0.26);
  c.bezierCurveTo(0.38, 0.2, 0.38, -0.22, 0.15, -0.28);
  c.closePath();
  c.fillStyle = paper;
  c.fill();
  c.stroke();
  // The ribs in the paper
  c.strokeStyle = mix(edge, hot, f);
  c.globalAlpha = 0.55;
  c.lineWidth = 0.02;
  c.beginPath();
  for (const [y, half] of [[-0.16, 0.25], [-0.01, 0.29], [0.14, 0.25]]) {
    c.moveTo(-half, y);
    c.quadraticCurveTo(0, y + 0.045, half, y);
  }
  c.stroke();
  c.globalAlpha = 1;
  if (tint) mark(c, tint, 0.115, mix(['', '#ffc4e0', '#c0e2ff'][tint], '#ffffff', f));
  else {
    // A little flame, asleep until the light arrives
    const wave = calm ? 0 : Math.sin(time * 9) * 0.012 * f;
    c.beginPath();
    c.moveTo(wave, -0.13);
    c.quadraticCurveTo(0.12, 0.03, 0, 0.12);
    c.quadraticCurveTo(-0.12, 0.03, wave, -0.13);
    c.fillStyle = mix('#5b588e', '#ff7a1f', f);
    c.fill();
    if (f > 0.3) oval(c, 0, 0.055, 0.03, 0.05, '#fff3b0');
  }
  for (const [y, tall] of [[-0.345, 0.085], [0.24, 0.075]]) {
    box(c, -0.18, y, 0.36, tall, 0.03, INK);
    box(c, -0.155, y + 0.02, 0.31, tall - 0.042, 0.018, mix('#8d7f9e', '#ffc94d', f));
  }
}

function lamp(c: Ctx, way: number) {
  oval(c, 0, 0.05, 0.42, 0.4, 'rgba(10,6,35,.35)');
  circle(c, 0, 0.02, 0.39, '#3b3a66');
  circle(c, 0, -0.01, 0.39, '#7a78a8');
  circle(c, 0, -0.01, 0.31, '#5a588a');
  c.rotate((way * TAU) / 4);
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 0.04;
  const brass = c.createLinearGradient(0, -0.26, 0, 0.26);
  for (const [stop, colour] of [[0, '#ffe39a'], [0.45, '#f0a93a'], [1, '#b06a1c']] as const) brass.addColorStop(stop, colour);
  c.fillStyle = brass;
  c.beginPath();
  c.moveTo(0, -0.14);
  c.lineTo(0.3, -0.27);
  c.lineTo(0.3, 0.27);
  c.lineTo(0, 0.14);
  c.closePath();
  c.fill();
  c.stroke();
  c.beginPath();
  c.roundRect(-0.3, -0.18, 0.36, 0.36, 0.14);
  c.fillStyle = '#e2583a';
  c.fill();
  c.stroke();
  box(c, -0.22, -0.13, 0.2, 0.06, 0.03, '#ff9a7a');
  oval(c, 0.31, 0, 0.065, 0.26, INK);
  oval(c, 0.315, 0, 0.042, 0.225, '#fffbe0');
}

const DOORS: Record<string, string[]> = { 1: ['#d3a6ff', '#4a1f9a', '#a79fd0'], 2: ['#8ff5b4', '#0d6a50', '#a3c2b8'] };
function door(c: Ctx, kind: string, lit: number) {
  const [glowing, deep, stone] = DOORS[kind];
  oval(c, 0, 0.05, 0.44, 0.42, 'rgba(10,6,35,.35)');
  circle(c, 0, 0, 0.43, INK);
  for (let k = 0; k < 9; k++) {
    // A ring of stones
    c.beginPath();
    c.arc(0, 0, 0.355, (k / 9) * TAU + 0.05, ((k + 1) / 9) * TAU - 0.05);
    c.strokeStyle = k % 2 ? stone : mix(stone.slice(0, 7), '#ffffff', 0.25);
    c.lineWidth = 0.11;
    c.lineCap = 'butt';
    c.stroke();
  }
  const pool = c.createRadialGradient(0, 0, 0.02, 0, 0, 0.29);
  pool.addColorStop(0, mix(glowing, '#ffffff', 0.4 + lit * 0.4));
  pool.addColorStop(0.5, mix(deep, glowing, 0.35 + lit * 0.5));
  pool.addColorStop(1, deep);
  circle(c, 0, 0, 0.29, pool);
}
function swirl(c: Ctx, kind: string, time: number, calm: boolean) {
  const glowing = DOORS[kind][0];
  c.save();
  if (!calm) c.rotate(time * 1.3);
  c.strokeStyle = glowing;
  c.lineWidth = 0.028;
  c.lineCap = 'round';
  c.globalAlpha = 0.8;
  for (let k = 0; k < 3; k++) {
    c.rotate(TAU / 3);
    c.beginPath();
    c.moveTo(0.09, 0);
    c.bezierCurveTo(0.16, 0.08, 0.13, 0.19, -0.02, 0.24);
    c.stroke();
  }
  c.restore();
  // A moon for one pair, a star for the other
  c.beginPath();
  if (kind === '1') {
    c.arc(0, 0, 0.095, 0.9, TAU - 0.9);
    c.quadraticCurveTo(-0.03, 0, Math.cos(0.9) * 0.095, Math.sin(0.9) * 0.095);
  } else for (let k = 0; k < 10; k++) c.lineTo(Math.cos((k / 10) * TAU - TAU / 4) * (k % 2 ? 0.05 : 0.115), Math.sin((k / 10) * TAU - TAU / 4) * (k % 2 ? 0.05 : 0.115));
  c.fillStyle = '#fffbe6';
  c.fill();
}

function pane(c: Ctx, tint: number, lit: number) {
  const [pale, colour] = [TINTS[tint][0], TINTS[tint][1]];
  oval(c, 0, 0.36, 0.34, 0.08, 'rgba(10,6,35,.35)');
  c.beginPath();
  c.roundRect(-0.34, -0.36, 0.68, 0.72, 0.13);
  c.globalAlpha = 0.72;
  c.fillStyle = mix(colour, pale, 0.15 + lit * 0.6);
  c.fill();
  c.globalAlpha = 0.5;
  c.strokeStyle = '#ffffff';
  c.lineWidth = 0.02;
  c.beginPath();
  for (const [a, b] of [[-0.34, 0], [0, -0.36], [0.34, 0], [0, 0.36], [-0.34, 0]]) c.lineTo(a, b);
  c.stroke();
  c.globalAlpha = 1;
  c.lineWidth = 0.1;
  c.strokeStyle = INK;
  c.beginPath();
  c.roundRect(-0.34, -0.36, 0.68, 0.72, 0.13);
  c.stroke();
  c.lineWidth = 0.055;
  c.strokeStyle = '#e8b04a';
  c.stroke();
  mark(c, tint, 0.13, '#ffffff');
}

const kindOf = (cell: string) => (isGlass(cell) ? 'glass' : isTurnable(cell) ? 'mirror' : 'fixed');
const isMirror = (cell: string) => 'abszfg'.includes(cell);
const tintOf = (cell: string) => TINTS[cell === 'R' ? 1 : cell === 'U' ? 2 : 0][0];
const middle = (p: Place, id: number) => [p.x + ((id % p.n) + 0.5) * p.cell, p.y + (Math.floor(id / p.n) + 0.5) * p.cell] as const;
function each(v: View, draw: (id: number, cell: string, lit: number) => void) {
  for (let id = 0; id < v.cells.length; id++) if (v.cells[id] !== '.' && v.cells[id] !== '#') draw(id, v.cells[id], v.lit.get(id) ?? 0);
}

/** Everything that keeps still between turns: the garden, its light, the beams and the mirrors. */
function paintGarden(c: Ctx, p: Place, v: View) {
  const garden = GARDENS[Math.floor(v.level / 15)];
  const size = (id: number) => 1 + (v.bounce.get(id) ?? 0) * 0.12;
  paintScene(c, p, v.cells, v.level, garden);
  nightfall(c, p, v, garden);
  // The name of the garden, if there's room above it
  if (p.y > 44) {
    c.font = `800 ${Math.min(30, p.y * 0.38, p.w * 0.07)}px Grandstander, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(10,6,35,.45)';
    c.fillText(garden.name, p.w / 2, p.y * 0.48 + 2);
    c.fillStyle = '#ffeebf';
    c.fillText(garden.name, p.w / 2, p.y * 0.48);
    c.textBaseline = 'alphabetic';
  }
  each(v, (id, cell, lit) => isMirror(cell) && at(c, p, id, () => stand(c, kindOf(cell), lit, v.day), size(id)));

  c.save();
  c.beginPath();
  c.rect(p.x, p.y, p.cell * p.n, p.cell * p.n);
  c.clip();
  c.lineCap = 'round';
  for (const [tint, [light, colour, pale]] of TINTS.entries()) for (const going of [false, true]) {
    const mine = v.rays.filter((r) => r.tint === tint && r.alpha < 1 === going);
    if (!mine.length) continue;
    const strength = going ? mine[0].alpha : 1;
    rays(c, mine, tint as Tint, p.x, p.y, p.cell);
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = light;
    for (const [wide, a] of [[0.42, 0.05], [0.27, 0.1]]) {
      c.lineWidth = wide * p.cell;
      c.globalAlpha = a * strength;
      c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
    for (const [wide, ink, a] of [[0.15, colour, 0.9], [0.07, pale, 1]] as const) {
      c.lineWidth = wide * p.cell;
      c.strokeStyle = ink;
      c.globalAlpha = a * strength;
      c.stroke();
    }
  }
  c.globalCompositeOperation = 'lighter';
  for (const r of v.rays) if ((r.x2 - r.x1) % 1 || (r.y2 - r.y1) % 1) {
    // Where the light lands on something it can't get through
    if (r.to > 0.95) glow(c, p.x + (r.x2 + 0.5) * p.cell, p.y + (r.y2 + 0.5) * p.cell, p.cell * 0.3, TINTS[r.tint][0], 0.55 * r.alpha);
  }
  c.restore();

  each(v, (id, cell, lit) => at(c, p, id, () => {
    if (isMirror(cell)) mirror(c, kindOf(cell), v.lean.get(id) ?? (cell === 'g' ? 1 : 0), lit);
    else if (cell === 'r' || cell === 'u') pane(c, cell === 'r' ? 1 : 2, lit);
    else if (cell === '1' || cell === '2') door(c, cell, lit);
  }, size(id)));
  c.globalCompositeOperation = 'lighter';
  each(v, (id, cell, lit) => {
    if (isMirror(cell)) glow(c, ...middle(p, id), p.cell * 0.26, '#ffffff', lit * 0.45);
    else if (isLantern(cell)) glow(c, ...middle(p, id), p.cell * 1.05, tintOf(cell), lit * 0.4);
  });
  c.globalCompositeOperation = 'source-over';
}

const kept = document.createElement('canvas');
let keptAs = '';
export function drawGarden(c: Ctx, p: Place, v: View) {
  if (v.still === undefined) {
    keptAs = '';
    paintGarden(c, p, v);
  } else {
    const key = [v.still, p.w, p.h, p.x, p.y, p.cell, c.canvas.width, document.fonts.status].join();
    if (key !== keptAs) {
      keptAs = key;
      kept.width = c.canvas.width;
      kept.height = c.canvas.height;
      const to = kept.getContext('2d')!;
      to.setTransform(c.getTransform());
      paintGarden(to, p, v);
    }
    c.drawImage(kept, 0, 0, p.w, p.h);
  }

  // Sparkles running along the light
  if (!v.calm) for (const tint of [0, 1, 2] as const) {
    if (!v.rays.some((r) => r.tint === tint)) continue;
    rays(c, v.rays, tint, p.x, p.y, p.cell);
    c.lineCap = 'round';
    c.setLineDash([p.cell * 0.03, p.cell * 0.47]);
    c.lineDashOffset = -((v.time * 1.6) % 0.5) * p.cell;
    c.lineWidth = p.cell * 0.13;
    c.strokeStyle = 'rgba(255,255,255,.8)';
    c.stroke();
    c.setLineDash([]);
  }
  each(v, (id, cell, lit) => {
    if (isLantern(cell)) at(c, p, id, () => lantern(c, cell, lit, v.time + id, v.calm));
    else if (isLamp(cell)) at(c, p, id, () => lamp(c, lampWay(cell)));
    else if (cell === '1' || cell === '2') at(c, p, id, () => swirl(c, cell, v.time, v.calm));
  });
  // The shine around everything that's lit
  c.globalCompositeOperation = 'lighter';
  each(v, (id, cell, lit) => {
    const [x, y] = middle(p, id);
    const flicker = v.calm ? 1 : 1 + Math.sin(v.time * 7 + id * 1.7) * 0.06;
    if (isLantern(cell)) glow(c, x, y, p.cell * 0.72 * flicker, tintOf(cell), lit * 0.4);
    else if (isLamp(cell)) {
      const way = (lampWay(cell) * TAU) / 4;
      glow(c, x + Math.cos(way) * p.cell * 0.33, y + Math.sin(way) * p.cell * 0.33, p.cell * 0.42 * flicker, TINTS[0][0], 0.7);
    }
  });
  if (v.hint !== undefined) glow(c, ...middle(p, v.hint), p.cell * 0.95, '#ffd34d', v.calm ? 0.6 : 0.5 + Math.sin(v.time * 5) * 0.2);
  c.globalCompositeOperation = 'source-over';
  if (v.hint !== undefined) {
    const [x, y] = middle(p, v.hint);
    c.beginPath();
    c.arc(x, y, p.cell * (0.45 + (v.calm ? 0 : Math.sin(v.time * 5) * 0.03)), 0, TAU);
    c.strokeStyle = '#fff6c8';
    c.lineWidth = Math.max(3, p.cell * 0.07);
    c.stroke();
  }
}

/** Fireflies that wander about, and dart up when the garden wakes. */
export interface Fly { x: number; y: number; vx: number; vy: number; phase: number; colour: string; life?: number }
export function drawFlies(c: Ctx, flies: Fly[], time: number, scale: number) {
  c.globalCompositeOperation = 'lighter';
  for (const f of flies) {
    const blink = f.life === undefined ? 0.35 + 0.65 * Math.max(0, Math.sin(time * 1.3 + f.phase)) : Math.min(0.7, f.life);
    glow(c, f.x, f.y, scale * 0.2, f.colour, blink);
    c.globalAlpha = blink;
    circle(c, f.x, f.y, Math.max(1.2, scale * 0.022), '#fffde8');
    c.globalAlpha = 1;
  }
  c.globalCompositeOperation = 'source-over';
}
