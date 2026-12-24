// Everything you see in Puddle Hopper, drawn for this site.
import { POND, WORLD, type Pad } from './hopper-core';
import { circle, oval } from './shared';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const FLAT = 0.74; // the pond is seen from above and a little in front

/** Each pond has its own time of day. */
export const PONDS = [
  { water: '#2fa9b8', deep: '#1f8799', shine: '#8fe3e0', leaf: '#4fb152', light: '#8ad46c', dark: '#2a7a41', petal: '#ffc4da', grass: '#79c552', tuft: '#4f9e3d' },
  { water: '#2f86cf', deep: '#2068ab', shine: '#9bd2ff', leaf: '#45ac5c', light: '#80d07a', dark: '#23764a', petal: '#ffffff', grass: '#6cc05a', tuft: '#43943f' },
  { water: '#8a63bd', deep: '#6a489c', shine: '#ffc9a3', leaf: '#4c9f63', light: '#8fc977', dark: '#2a6b4c', petal: '#ffb088', grass: '#9cbf55', tuft: '#6f9440' },
  { water: '#233f7c', deep: '#182d5c', shine: '#8fb4ff', leaf: '#2f8a68', light: '#5fbd8c', dark: '#19584a', petal: '#d9ccff', grass: '#3f8a5c', tuft: '#2a6847' },
  { water: '#2c8a78', deep: '#1d6a5c', shine: '#bff0c4', leaf: '#77a83a', light: '#b3d160', dark: '#4d7526', petal: '#ffd34d', grass: '#c2a545', tuft: '#93772a' },
];
export type Look = (typeof PONDS)[number];
export const lookOf = (row: number) => PONDS[Math.floor(Math.max(0, row) / POND) % PONDS.length];

/** The same "random" number every time for the same place, so scenery stays put. */
export const pick = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const leafShape = (() => {
  const path = new Path2D();
  path.moveTo(0.1, 0);
  for (let k = 0; k <= 72; k++) {
    const a = 0.2 + (k / 72) * (TAU - 0.4);
    const r = 1 + 0.018 * Math.sin(a * 11);
    path.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  path.closePath();
  return path;
})();
const curledShape = (() => {
  const path = new Path2D();
  path.moveTo(0.15, 0);
  for (let k = 0; k <= 72; k++) {
    const a = 0.28 + (k / 72) * (TAU - 0.56);
    const r = 0.96 + 0.05 * Math.sin(a * 7) + 0.035 * Math.sin(a * 13 + 1);
    path.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  path.closePath();
  return path;
})();

function flower(c: Ctx, x: number, y: number, size: number, petal: string) {
  c.save();
  c.translate(x, y);
  c.scale(size, size * 0.86);
  for (let k = 0; k < 8; k++) oval(c, Math.cos((k * TAU) / 8) * 9, Math.sin((k * TAU) / 8) * 9, 8.5, 4.6, 'rgba(40,20,60,.28)', (k * TAU) / 8);
  for (let k = 0; k < 8; k++) oval(c, Math.cos((k * TAU) / 8) * 8.5, Math.sin((k * TAU) / 8) * 8.5 - 1.5, 7.8, 4, petal, (k * TAU) / 8);
  for (let k = 0; k < 6; k++) oval(c, Math.cos((k * TAU) / 6 + 0.4) * 4.5, Math.sin((k * TAU) / 6 + 0.4) * 4.5 - 3, 5.5, 3, 'rgba(255,255,255,.75)', (k * TAU) / 6 + 0.4);
  circle(c, 0, -3, 3.6, '#ffc02e');
  c.restore();
}

/** Pictures that would be slow to paint every frame: painted once at the right size, then stamped. */
const stamps = new Map<string, HTMLCanvasElement>();
let stampScale = 0;
function stamp(c: Ctx, key: string, half: number, paint: (c: Ctx) => void) {
  const scale = c.getTransform().a;
  if (scale !== stampScale || stamps.size > 120) stamps.clear();
  stampScale = scale;
  let picture = stamps.get(key);
  if (!picture) {
    picture = document.createElement('canvas');
    picture.width = picture.height = Math.ceil(half * 2 * scale);
    const ctx = picture.getContext('2d')!;
    ctx.scale(picture.width / (half * 2), picture.height / (half * 2));
    ctx.translate(half, half);
    paint(ctx);
    stamps.set(key, picture);
  }
  return picture;
}

function leafLayer(c: Ctx, pad: Pad, dy: number, scale: number, fill: string) {
  c.save();
  c.translate(0, dy);
  c.scale(1, FLAT);
  c.rotate(pad.turn);
  c.scale(pad.r * scale, pad.r * scale);
  c.fillStyle = fill;
  c.fill(pad.sinker ? curledShape : leafShape);
  c.restore();
}

function paintPad(c: Ctx, pad: Pad, look: Look) {
  const { r, sinker, turn } = pad;
  const [top, light, dark] = sinker ? ['#b8763a', '#d9a05b', '#6d3f1b'] : [look.leaf, look.light, look.dark];
  oval(c, 0, 15, r * 1.02, r * FLAT, 'rgba(6,26,52,.26)');
  // A bright line where the water meets the leaf
  c.beginPath();
  c.ellipse(0, 4, r * 1.07, r * 1.07 * FLAT, 0, 0, TAU);
  c.strokeStyle = 'rgba(255,255,255,.28)';
  c.lineWidth = 2.5;
  c.stroke();
  leafLayer(c, pad, 6, 1, dark); // the edge of the leaf gives it some thickness
  leafLayer(c, pad, 0, 1, light);
  leafLayer(c, pad, 1, 0.945, top);

  c.save();
  c.scale(1, FLAT);
  c.rotate(turn);
  c.strokeStyle = dark;
  c.globalAlpha = 0.5;
  c.lineWidth = 2.4;
  c.lineCap = 'round';
  c.beginPath();
  for (let k = 1; k < 9; k++) {
    const a = 0.2 + (k / 9) * (TAU - 0.4);
    c.moveTo(r * 0.1, 0);
    c.lineTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78);
  }
  c.stroke();
  c.globalAlpha = 1;
  if (sinker)
    // Holes with the pond showing through
    for (const [hx, hy, hr] of [[-0.48, -0.3, 0.15], [-0.2, 0.52, 0.19], [0.36, -0.52, 0.12]]) {
      circle(c, hx * r, hy * r, hr * r + 2.5, dark);
      circle(c, hx * r, hy * r, hr * r, look.deep);
    }
  c.restore();
  if (sinker) return;
  c.beginPath();
  c.ellipse(0, 0, r * 0.86, r * 0.86 * FLAT, 0, 3.5, 4.5);
  c.strokeStyle = 'rgba(255,255,255,.45)';
  c.lineWidth = 3.4;
  c.lineCap = 'round';
  c.stroke();
  if (pad.flower) flower(c, -r * 0.62, -r * 0.2, 1.15, look.petal);
}

export function drawPad(c: Ctx, x: number, y: number, pad: Pad, sink: number, look: Look, time: number) {
  if (sink >= 1.5) return;
  const under = Math.min(1, sink);
  const half = pad.r * 1.07 + 18;
  const size = half * (1 - under * 0.14 + pad.dip * 0.03);
  const top = y + under * 10 + pad.dip * 7 - size;
  const key = `${look.water}${pad.r}${pad.turn.toFixed(1)}${pad.sinker}${pad.flower}`;
  const fade = sink > 1 ? Math.max(0, 1 - (sink - 1) * 2) : 1;
  c.globalAlpha = fade;
  c.drawImage(stamp(c, key, half, (to) => paintPad(to, pad, look)), x - size, top, size * 2, size * 2);
  if (under > 0) {
    // Water closing over it
    c.globalAlpha = fade * under * 0.75;
    const wet = stamp(c, key + 'wet', half, (to) => {
      leafLayer(to, pad, 6, 1, look.water);
      leafLayer(to, pad, 0, 1, look.water);
    });
    c.drawImage(wet, x - size, top, size * 2, size * 2);
  }
  c.globalAlpha = 1;
  if (pad.sinker && sink < 1.2)
    for (let k = 0; k < 4; k++) {
      const t = (time * (0.7 + under) + k * 0.27) % 1;
      const side = k % 2 ? 1 : -1;
      c.beginPath();
      c.arc(x + side * (pad.r * 0.98 + pick(k + pad.base) * 8), y + 14 - t * 22 + k * 3, 2.5 + t * 4, 0, TAU);
      c.strokeStyle = `rgba(255,255,255,${0.85 * (1 - t)})`;
      c.lineWidth = 2;
      c.stroke();
    }
}

/** A ring round each pad the frog can reach right now. */
export function drawRing(c: Ctx, x: number, y: number, r: number, time: number, sinker: boolean) {
  const size = r + 9 + Math.sin(time * 5) * 1.5;
  c.beginPath();
  c.ellipse(x, y + 3, size, size * FLAT, 0, 0, TAU);
  c.strokeStyle = sinker ? '#ffb35c' : '#fff6c9';
  c.lineWidth = 4;
  c.setLineDash(sinker ? [12, 9] : []);
  c.stroke();
  c.setLineDash([]);
}

/** How much longer the pad under the frog will hold. */
export function drawTimer(c: Ctx, x: number, y: number, r: number, left: number) {
  c.beginPath();
  c.ellipse(x, y + 5, r + 7, (r + 7) * FLAT, 0, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, left));
  c.strokeStyle = left > 0.5 ? '#ffffff' : left > 0.25 ? '#ffd257' : '#ff6b4a';
  c.lineWidth = 6;
  c.lineCap = 'round';
  c.stroke();
}

export function drawFly(c: Ctx, x: number, y: number, time: number) {
  const fy = y - 30 + Math.sin(time * 5 + x * 0.01) * 5;
  const flap = 0.55 + Math.abs(Math.sin(time * 34)) * 0.45;
  oval(c, x, y - 2, 7, 3.5, 'rgba(6,26,52,.28)');
  for (const side of [-1, 1]) {
    oval(c, x + side * 10, fy - 7, 11, 6 * flap, 'rgba(255,255,255,.92)', side * -0.55);
    oval(c, x + side * 8, fy + 1, 7, 4 * flap, 'rgba(255,255,255,.75)', side * 0.35);
  }
  oval(c, x, fy, 6.5, 9.5, '#2c2440');
  oval(c, x, fy + 3, 5.8, 1.8, '#ffc83d');
  circle(c, x - 3.6, fy - 7, 3.4, '#e8413c');
  circle(c, x + 3.6, fy - 7, 3.4, '#e8413c');
}

/**
 * The frog, from above. `air` is 0 on a pad and 1 at the top of a hop,
 * `squash` is 1 at the moment of landing, `face` is the way it points.
 */
export function drawFrog(c: Ctx, x: number, y: number, o: { air: number; squash: number; face: number; stretch: number; blink: boolean; look: number }) {
  const size = 1.08 * (1 + o.air * 0.2);
  oval(c, x + o.air * 8, y + 12 + o.air * 12, 33 * (1 - o.air * 0.22), 19 * (1 - o.air * 0.22), `rgba(6,26,52,${0.34 - o.air * 0.12})`);
  c.save();
  c.translate(x, y - 7 - o.air * 34);
  c.rotate(o.face);
  c.scale(size * (1 + o.squash * 0.2 - o.stretch * 0.1), size * (1 - o.squash * 0.2 + o.stretch * 0.14));
  const line = '#8a3a0c';
  const skin = '#ff9430';
  const shade = '#ee7618';
  const kick = o.stretch;
  const blob = (px: number, py: number, rx: number, ry: number, fill: string, turn = 0) => {
    oval(c, px, py, rx + 2.6, ry + 2.6, line, turn);
    oval(c, px, py, rx, ry, fill, turn);
  };
  for (const s of [-1, 1]) {
    // Back feet, then thighs: folded on a pad, stretched out behind in the air
    const fx = s * (29 - kick * 11);
    const fy = 19 + kick * 27;
    for (const t of [-0.55, 0, 0.55]) {
      const a = Math.PI / 2 * (kick > 0.4 ? 1 : -1) + t;
      blob(fx + Math.cos(a) * 8, fy + Math.sin(a) * 8, 3.4, 3.4, skin);
    }
    blob(fx, fy, 5.5, 7, skin);
    blob(s * (20 - kick * 4), 13 + kick * 13, 9.5, 15 + kick * 4, shade, s * (0.5 - kick * 0.42) * -1);
    // Hands
    const hx = s * (24 - kick * 6);
    const hy = -13 - kick * 17;
    blob((hx + s * 14) / 2, (hy - 3) / 2 - 1, 5, 9, shade, s * (kick > 0.4 ? 0.25 : 0.95));
    for (const t of [-0.6, 0, 0.6]) blob(hx + Math.sin(t) * 6.5, hy - Math.cos(t) * 6.5, 2.8, 2.8, skin);
    blob(hx, hy, 4.6, 4.6, skin);
  }
  // Body and head in one outline
  const body = new Path2D();
  body.moveTo(0, 28);
  body.bezierCurveTo(20, 28, 25, 14, 22, -2);
  body.bezierCurveTo(27, -18, 16, -32, 0, -32);
  body.bezierCurveTo(-16, -32, -27, -18, -22, -2);
  body.bezierCurveTo(-25, 14, -20, 28, 0, 28);
  c.fillStyle = skin;
  c.strokeStyle = line;
  c.lineWidth = 5.2;
  c.lineJoin = 'round';
  c.stroke(body);
  c.fill(body);
  c.save();
  c.clip(body);
  oval(c, 0, 26, 24, 14, shade);
  c.restore();
  c.lineCap = 'round';
  c.strokeStyle = '#ffc987';
  c.lineWidth = 4.5;
  c.beginPath();
  c.moveTo(-9, -3);
  c.quadraticCurveTo(-12, 8, -7, 19);
  c.moveTo(9, -3);
  c.quadraticCurveTo(12, 8, 7, 19);
  c.stroke();
  for (const [sx, sy, sr] of [[0, 3, 3.2], [-1, 12, 2.4], [1.5, 20, 1.8]]) circle(c, sx, sy, sr, shade);
  for (const s of [-1, 1]) {
    oval(c, s * 17.5, -11, 4.2, 3, '#ff6f52');
    circle(c, s * 13, -25, 12, line);
    circle(c, s * 13, -25, 9.6, skin);
    if (o.blink) {
      c.beginPath();
      c.arc(s * 13, -27, 6, 0.3, Math.PI - 0.3);
      c.strokeStyle = line;
      c.lineWidth = 3;
      c.stroke();
    } else {
      circle(c, s * 13, -26, 7.8, '#fff');
      circle(c, s * 13 + o.look * 2.4, -28, 4.6, '#1d1a2b');
      circle(c, s * 13 + o.look * 2.4 - 1.5, -29.8, 1.6, '#fff');
    }
  }
  // A small smile between the eyes
  c.beginPath();
  c.arc(0, -19, 6, 0.35, Math.PI - 0.35);
  c.strokeStyle = line;
  c.lineWidth = 2.4;
  c.stroke();
  c.restore();
}

/** The water of the ponds in view, with a hard edge hidden under each island. */
export function drawWater(c: Ctx, view: { edge: number; top: number; bottom: number }, yOf: (row: number) => number, camera: number, time: number) {
  const wide = WORLD + view.edge * 2;
  const first = Math.max(0, Math.floor((camera - 5) / POND));
  for (let pond = first; yOf(pond * POND) > view.top - 60; pond++) {
    const look = PONDS[pond % PONDS.length];
    const low = pond ? yOf(pond * POND) : view.bottom;
    const high = Math.max(view.top, yOf((pond + 1) * POND));
    if (high > view.bottom) continue;
    c.fillStyle = look.water;
    c.fillRect(-view.edge, high, wide, Math.min(low, view.bottom) - high + 1);
  }
  const from = Math.floor(camera) - 4;
  const till = Math.ceil(camera + (yOf(camera) - view.top) / 112) + 1;
  for (let i = from; i <= till; i++) {
    const look = lookOf(i - 0.5); // these all sit just below the row
    const y = yOf(i);
    // Darker patches of deep water, and a fish now and then
    for (let k = 0; k < 2; k++) {
      const n = i * 7 + k;
      const x = -view.edge + pick(n) * wide + Math.sin(time * 0.25 + n) * 14;
      oval(c, x, y + pick(n + 0.5) * 90 - 20, 60 + pick(n + 0.2) * 70, 16 + pick(n + 0.7) * 12, `${look.deep}4d`);
    }
    if (pick(i * 3.7) < 0.45) {
      const way = pick(i * 5.1) < 0.5 ? -1 : 1;
      const x = -view.edge + ((((pick(i * 9.3) * wide + way * time * 34) % (wide + 160)) + wide + 160) % (wide + 160)) - 80;
      const fy = y + 54 + Math.sin(time * 1.4 + i) * 6;
      const wag = Math.sin(time * 7 + i) * 5;
      c.fillStyle = `${look.deep}cc`;
      c.beginPath();
      c.ellipse(x, fy, 21, 9, 0, 0, TAU);
      c.moveTo(x - way * 16, fy);
      c.lineTo(x - way * 33, fy - 9 + wag);
      c.lineTo(x - way * 33, fy + 9 + wag);
      c.closePath();
      c.fill();
    }
    // Crisp little highlights
    c.strokeStyle = look.shine;
    c.lineCap = 'round';
    c.lineWidth = 3;
    for (let k = 0; k < Math.ceil(wide / 210); k++) {
      const n = i * 13 + k;
      const x = -view.edge + (k + pick(n)) * 210 + Math.sin(time * 0.8 + n) * 7;
      const ly = y + 40 + pick(n + 0.3) * 34;
      const w = 12 + pick(n + 0.6) * 14;
      c.globalAlpha = 0.3 + 0.25 * Math.sin(time * 1.5 + n * 2);
      c.beginPath();
      c.moveTo(x - w, ly);
      c.quadraticCurveTo(x, ly - 6, x + w, ly);
      c.moveTo(x - w * 0.3, ly + 9);
      c.quadraticCurveTo(x + w * 0.3, ly + 5, x + w * 0.9, ly + 9);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
}

function reeds(c: Ctx, x: number, y: number, n: number, time: number, look: Look) {
  for (let k = 0; k < 4; k++) {
    const bend = Math.sin(time * 1.1 + n + k) * 4 + (k - 1.5) * 7;
    const tall = 46 + pick(n + k) * 34;
    c.beginPath();
    c.moveTo(x + k * 8, y);
    c.quadraticCurveTo(x + k * 8, y - tall * 0.6, x + k * 8 + bend, y - tall);
    c.strokeStyle = look.tuft;
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.stroke();
    if (k % 2) oval(c, x + k * 8 + bend, y - tall - 5, 5, 13, '#7b4a24', bend * 0.02);
  }
}

/** Grass banks down each side, on screens wider than the pond. */
export function drawBanks(c: Ctx, view: { edge: number; top: number; bottom: number }, yOf: (row: number) => number, camera: number, time: number) {
  if (view.edge < 24) return;
  const rowAt = (y: number) => camera + (yOf(camera) - y) / 112;
  const wave = (r: number, s: number) => Math.sin(r * 2.3 + s) * 9 + Math.sin(r * 5.1 + s * 2) * 5;
  for (const s of [-1, 1]) {
    const side = (r: number) => (s < 0 ? -20 : WORLD + 20) - s * -wave(r, s);
    const band = (out: number, fill: string) => {
      c.beginPath();
      c.moveTo(s < 0 ? -view.edge - 5 : WORLD + view.edge + 5, view.top - 5);
      for (let y = view.top - 5; y <= view.bottom + 20; y += 16) c.lineTo(side(rowAt(y)) + s * out, y);
      c.lineTo(s < 0 ? -view.edge - 5 : WORLD + view.edge + 5, view.bottom + 20);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    };
    band(-9, 'rgba(255,255,255,.3)');
    band(0, '#e9d199');
    // The grass changes with the pond beside it.
    for (let pond = Math.max(0, Math.floor(rowAt(view.bottom) / POND)); yOf(pond * POND) > view.top; pond++) {
      const low = pond ? yOf(pond * POND) : view.bottom;
      const high = yOf((pond + 1) * POND);
      c.save();
      c.beginPath();
      c.rect(-view.edge, high, WORLD + view.edge * 2, low - high);
      c.clip();
      band(14, PONDS[pond % PONDS.length].grass);
      c.restore();
    }
    const room = view.edge - 40;
    if (room < 10) continue;
    for (let i = Math.floor(rowAt(view.bottom)) - 1; i <= rowAt(view.top) + 1; i++)
      for (let k = 0; k < Math.min(9, Math.ceil(room / 70)); k++) {
        const n = i * 17 + k * 3.3 + s;
        const look = lookOf(i);
        const x = side(i) + s * (34 + (k + pick(n)) * 70);
        const y = yOf(i) + pick(n + 0.4) * 100;
        const kind = pick(n + 0.8);
        if (!k && kind < 0.5) reeds(c, side(i) + s * 8 - 12, y, n, time, look);
        else if (kind < 0.3) {
          oval(c, x, y + 6, 21, 11, 'rgba(6,40,30,.22)');
          oval(c, x, y, 20, 14, '#9aa3ad');
          oval(c, x - 4, y - 5, 11, 6, '#c3cbd2');
        } else if (kind < 0.62) tuft(c, x, y, look);
        else if (kind < 0.85) bloom(c, x, y, pick(n + 0.1) < 0.5 ? '#fff' : look.petal);
      }
  }
}

function tuft(c: Ctx, x: number, y: number, look: Look) {
  c.beginPath();
  for (const lean of [-9, 0, 9]) {
    c.moveTo(x + lean * 0.4, y);
    c.lineTo(x + lean, y - 13 + Math.abs(lean) * 0.4);
  }
  c.strokeStyle = look.tuft;
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.stroke();
}
function bloom(c: Ctx, x: number, y: number, petal: string) {
  const picture = stamp(c, 'bloom' + petal, 10, (to) => {
    for (let k = 0; k < 5; k++) circle(to, Math.cos(k * 1.257) * 5, Math.sin(k * 1.257) * 4.4, 3.6, petal);
    circle(to, 0, 0, 2.8, '#ffc02e');
  });
  c.drawImage(picture, x - 10, y - 10, 20, 20);
}

/** A wavy strip of land right across the pond. */
function strip(c: Ctx, i: number, y: number, edge: number) {
  return (up: number, down: number, fill: string, n = i) => {
    c.beginPath();
    c.moveTo(-edge - 5, y + down);
    for (let x = -edge - 5; x <= WORLD + edge + 20; x += 20) c.lineTo(x, y - up + Math.sin(x * 0.021 + n) * 4 + Math.sin(x * 0.057 + n) * 3);
    for (let x = WORLD + edge + 20; x >= -edge - 20; x -= 20) c.lineTo(x, y + down + Math.sin(x * 0.024 + n * 2) * 4 + Math.sin(x * 0.051 + n) * 3);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
}

/** The island's beach. Drawn first, so the banks can cover its ends. */
export function drawShore(c: Ctx, i: number, y: number, edge: number, time: number) {
  const band = strip(c, i, y, edge);
  const lap = Math.sin(time * 1.6) * 2;
  band(48, 56, 'rgba(6,26,52,.22)');
  band(54 + lap, 47 + lap, 'rgba(255,255,255,.45)');
  band(48, 41, '#d9b877');
  band(48, 34, '#f0dba4');
}

/** The island between two ponds, with a sign to say how far you've come. */
export function drawIsland(c: Ctx, i: number, y: number, edge: number) {
  const look = lookOf(i);
  const band = strip(c, i, y, edge);
  band(38, 23, look.tuft);
  band(38, 18, look.grass);
  for (let k = Math.floor(-edge / 58); k < (WORLD + edge) / 58; k++) {
    const n = i * 31 + k;
    const x = (k + 0.2 + pick(n) * 0.6) * 58;
    const gy = y - 22 + pick(n + 0.5) * 30;
    if (pick(n + 0.2) < 0.5) tuft(c, x, gy, look);
    else bloom(c, x, gy, pick(n + 0.9) < 0.5 ? '#fff' : look.petal);
  }
  if (!i) return;
  const x = 528;
  oval(c, x, y + 11, 24, 6, 'rgba(6,40,30,.25)');
  c.fillStyle = '#6d3f1b';
  c.fillRect(x - 5, y - 20, 10, 31);
  const board = (dy: number, fill: string) => {
    c.beginPath();
    c.roundRect(x - 34, y - 56 + dy, 68, 40, 9);
    c.fillStyle = fill;
    c.fill();
  };
  board(5, '#6d3f1b');
  board(0, '#c98a4b');
  c.strokeStyle = '#a96d33';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(x - 27, y - 44);
  c.lineTo(x + 27, y - 44);
  c.moveTo(x - 27, y - 28);
  c.lineTo(x + 27, y - 28);
  c.stroke();
  c.fillStyle = '#fff';
  c.font = '800 28px Grandstander, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.strokeStyle = '#6d3f1b';
  c.lineWidth = 6;
  c.lineJoin = 'round';
  c.strokeText(String(i), x, y - 34);
  c.fillText(String(i), x, y - 34);
}

/** Fireflies over the night pond. */
export function drawNight(c: Ctx, view: { edge: number }, yOf: (row: number) => number, row: number, time: number) {
  if (lookOf(row) !== PONDS[3]) return;
  for (let k = 0; k < 2; k++) {
    const n = row * 5 + k;
    const x = pick(n) * WORLD + Math.sin(time * 0.6 + n) * 40;
    const y = yOf(row) + Math.cos(time * 0.8 + n * 2) * 30 - 40;
    const glow = 0.5 + 0.5 * Math.sin(time * 2 + n * 3);
    circle(c, x, y, 13, `rgba(255,236,130,${0.18 * glow})`);
    circle(c, x, y, 3.5, `rgba(255,244,170,${0.35 + 0.65 * glow})`);
  }
}
