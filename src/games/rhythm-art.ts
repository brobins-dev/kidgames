// All the drawing for Rhythm Road: the night stage, the band of little monsters, the road and its bars.
import { BEND, LIVES, type Lives, type Tile } from './rhythm-core';
import { circle, oval } from './shared';

type Ctx = CanvasRenderingContext2D;
export const LANES = [
  { fill: '#ff5f8f', light: '#ffa3bf', dark: '#a81f51' },
  { fill: '#ffc83d', light: '#ffe79a', dark: '#a86a00' },
  { fill: '#2fd3c6', light: '#a0f3ea', dark: '#0a7d78' },
];
const TAU = Math.PI * 2;
const FAR = 0.62; // how wide the road is at the back, compared with at the line
const DEEP = (1 - FAR) / FAR;

/** `hit` is how far down the line across the road is. `end` is where the road leaves the screen, as a `z`. */
export interface Place { w: number; h: number; wide: number; mid: number; hit: number; top: number; sky: number; low: number; end: number }
export function place(w: number, h: number): Place {
  const top = h * (h < 420 ? 0.22 : 0.25);
  const hit = top + (h - top) * 0.55;
  const sky = (top - FAR * hit) / (1 - FAR);
  const low = (h - sky) / (hit - sky);
  return { w, h, wide: Math.min(w * 0.96, Math.max(h * 0.9, 340), 660) / low, mid: w / 2, hit, top, sky, low, end: (1 / low - 1) / DEEP };
}
/** `z` is 0 on the line, 1 at the back of the road, and below 0 past the line. */
const size = (z: number) => 1 / (1 + DEEP * Math.max(z, -0.9));
const yAt = (p: Place, s: number) => p.sky + (p.hit - p.sky) * s;
const xAt = (p: Place, edge: number, s: number) => p.mid + (edge / 3 - 0.5) * p.wide * s;
export const yOf = (p: Place, z: number) => yAt(p, size(z));
/** The lane under a finger, and how far along the road it is. */
export function under(p: Place, x: number, y: number) {
  const s = Math.min(p.low, Math.max(FAR, (y - p.sky) / (p.hit - p.sky)));
  return { lane: Math.min(2, Math.max(0, Math.floor(((x - p.mid) / (p.wide * s) + 0.5) * 3))), z: (1 / s - 1) / DEEP };
}
export function spot(p: Place, lane: number, z: number) {
  const s = size(z);
  return { x: xAt(p, lane + 0.5, s), y: yAt(p, s), r: (p.wide / 6) * s };
}

/** A four-sided piece of road with rounded corners, from `z` = near to far. */
function slab(c: Ctx, p: Place, left: number, right: number, near: number, far: number, round: number, down = 0) {
  const a = size(near);
  const b = size(far);
  const points = [[xAt(p, left, b), yAt(p, b)], [xAt(p, right, b), yAt(p, b)], [xAt(p, right, a), yAt(p, a)], [xAt(p, left, a), yAt(p, a)]];
  const r = Math.min(round * a, (points[3][1] - points[0][1]) * 0.42, (points[1][0] - points[0][0]) * 0.4);
  c.beginPath();
  c.moveTo((points[0][0] + points[1][0]) / 2, points[0][1] + down);
  for (let k = 1; k < 5; k++) c.arcTo(points[k % 4][0], points[k % 4][1] + down, points[(k + 1) % 4][0], points[(k + 1) % 4][1] + down, Math.max(0, r));
  c.closePath();
}

/** The same, for a slide: `bend` gives how many lanes across the bar has moved at each `z`. */
function ribbon(c: Ctx, p: Place, left: number, right: number, near: number, far: number, round: number, down: number, bend: (z: number) => number) {
  const middle = (left + right) / 2;
  const half = (right - left) / 2;
  const depth = (s: number) => round / (DEEP * (p.hit - p.sky) * s); // the rounded ends, measured along the road
  const steps = 48;
  const points = Array.from({ length: steps + 1 }, (_, k) => {
    // More points near the ends, where the corners are
    const z = near + (far - near) * (0.5 - 0.5 * Math.cos((k / steps) * Math.PI));
    const s = size(z);
    const inset = (end: number, r: number) => (end < r ? (1 - Math.sqrt(Math.max(0, 1 - (1 - end / r) ** 2))) * (round / (p.wide / 3)) : 0);
    const narrow = Math.max(inset(z - near, depth(size(near))), inset(far - z, depth(size(far))));
    return { s, across: middle + bend(z), reach: half - narrow };
  });
  c.beginPath();
  for (const q of points) c.lineTo(xAt(p, q.across - q.reach, q.s), yAt(p, q.s) + down);
  for (const q of points.reverse()) c.lineTo(xAt(p, q.across + q.reach, q.s), yAt(p, q.s) + down);
  c.closePath();
}

/** Star, circle or diamond, so the lanes aren't told apart by colour alone. */
function badge(c: Ctx, lane: number, x: number, y: number, r: number, flat: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  if (lane === 1) c.ellipse(x, y, r * 0.78, r * 0.78 * flat, 0, 0, TAU);
  else {
    const n = lane ? 4 : 10;
    for (let k = 0; k < n; k++) {
      const far = lane ? 1 : k % 2 ? 0.46 : 1.05;
      const a = (k / n) * TAU - Math.PI / 2;
      c.lineTo(x + Math.cos(a) * r * far, y + Math.sin(a) * r * far * flat);
    }
    c.closePath();
  }
  c.fill();
}

/** Where each life is, along the top left. */
export const lifeAt = (p: Place, i: number) => {
  const r = Math.min(15, Math.max(11, p.w * 0.032));
  return { x: 14 + r + i * r * 2.15, y: 16 + r, r };
};
/** The five stars. The next one to win back fills up a little with every hit. `change` fades from 1 to 0 after a star is lost or won. */
export function drawLives(c: Ctx, p: Place, lives: Lives, change: number, pulse: number) {
  for (let i = 0; i < LIVES.most; i++) {
    const { x, y, r } = lifeAt(p, i);
    const have = i < lives.stars;
    const big = (have && i === lives.stars - 1 ? 1 + Math.max(0, change) * 0.6 : 1) * (lives.stars === 1 && !i ? 1 + pulse * 0.15 : 1);
    badge(c, 0, x, y, r * 1.32 * big, 1, '#1b1030');
    badge(c, 0, x, y, r * big, 1, have ? '#ffc83d' : '#6d5f96');
    if (i !== lives.stars) continue;
    if (lives.run) {
      c.save();
      c.beginPath();
      c.rect(x - r * 1.1, y + r - 1.9 * r * (lives.run / LIVES.hits), r * 2.2, r * 2);
      c.clip();
      badge(c, 0, x, y, r, 1, '#ffe89b');
      c.restore();
    }
    if (change < 0) {
      // The one just lost swells and fades away
      c.globalAlpha = -change;
      badge(c, 0, x, y, r * (1.9 + change * 0.9), 1, '#ff5d73');
      c.globalAlpha = 1;
    }
  }
}

// ---- the stage behind the road, painted once for each song and screen size
let stage: { key: string; picture: HTMLCanvasElement } | undefined;
function drawStage(c: Ctx, p: Place, sky: readonly [string, string]) {
  const ratio = c.getTransform().a;
  const key = [p.w, p.h, ratio, ...sky].join();
  if (stage?.key !== key) {
    const picture = document.createElement('canvas');
    picture.width = Math.round(p.w * ratio);
    picture.height = Math.round(p.h * ratio);
    const to = picture.getContext('2d')!;
    to.scale(ratio, ratio);
    const fade = to.createLinearGradient(0, 0, 0, p.h);
    fade.addColorStop(0, sky[0]);
    fade.addColorStop(p.top / p.h, sky[1]);
    fade.addColorStop(p.top / p.h + 0.002, '#1c1330');
    fade.addColorStop(1, '#3b2458');
    to.fillStyle = fade;
    to.fillRect(0, 0, p.w, p.h);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 40; k++) circle(to, random() * p.w, random() * p.top * 0.7, 0.8 + random() * 1.2, 'rgba(255,255,255,.7)');
    // The town behind the stage
    to.fillStyle = 'rgba(20,12,40,.42)';
    for (let x = -10; x < p.w; ) {
      const wide = 18 + random() * 34;
      const tall = p.top * (0.14 + random() * 0.34);
      to.fillRect(x, p.top - tall, wide, tall);
      x += wide + 2;
    }
    // Stage floor boards
    to.strokeStyle = 'rgba(255,255,255,.05)';
    to.lineWidth = 2;
    for (let k = -14; k <= 17; k++) {
      to.beginPath();
      to.moveTo(xAt(p, k, FAR), p.top);
      to.lineTo(xAt(p, k, p.low), p.h);
      to.stroke();
    }
    stage = { key, picture };
  }
  c.drawImage(stage.picture, 0, 0, p.w, p.h);
}

function speakers(c: Ctx, p: Place, bump: number) {
  const room = (p.w - p.wide * p.low) / 2;
  if (room < 90) return;
  const wide = Math.min(room * 0.62, 150);
  const tall = Math.min(wide * 1.75, p.h * 0.6);
  for (const side of [-1, 1]) {
    const x = p.mid + side * ((p.wide * p.low) / 2 + room * 0.52);
    const y = p.h - tall * 0.62 - p.h * 0.04;
    c.fillStyle = 'rgba(0,0,0,.3)';
    c.beginPath();
    c.ellipse(x, y + tall / 2, wide * 0.62, wide * 0.14, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#120c22';
    c.beginPath();
    c.roundRect(x - wide / 2, y - tall / 2, wide, tall, wide * 0.12);
    c.fill();
    c.strokeStyle = '#6a4aa8';
    c.lineWidth = 3;
    c.stroke();
    for (const [dy, r] of [[-0.27, 0.24], [0.18, 0.38]]) {
      const big = wide * r * (1 + bump * 0.07);
      circle(c, x, y + dy * tall, big, '#4a3a74');
      circle(c, x, y + dy * tall, big * 0.82, '#241a40');
      circle(c, x, y + dy * tall, big * 0.36, '#8a6fd0');
    }
  }
}

function beams(c: Ctx, p: Place, time: number, bright: number) {
  for (let k = 0; k < 3; k++) {
    const from = p.w * (0.2 + k * 0.3);
    const to = p.mid + Math.sin(time * 0.5 + k * 2.1) * p.w * 0.3 + (k - 1) * p.wide * 0.25;
    const spread = p.w * 0.09 + 20;
    const fade = c.createLinearGradient(0, 0, 0, p.top * 1.3);
    fade.addColorStop(0, LANES[k].light);
    fade.addColorStop(1, LANES[k].light + '00');
    c.fillStyle = fade;
    c.globalAlpha = 0.2 + bright * 0.2;
    c.beginPath();
    c.moveTo(from - 4, 0);
    c.lineTo(from + 4, 0);
    c.lineTo(to + spread, p.top * 1.3);
    c.lineTo(to - spread, p.top * 1.3);
    c.fill();
  }
  c.globalAlpha = 1;
}

/** One of the three singers. `sing` is how wide its mouth is, from 0 to 1. */
function singer(c: Ctx, lane: number, x: number, y: number, u: number, hop: number, sing: number) {
  const { fill, light, dark } = LANES[lane];
  const line = '#24143c';
  oval(c, x, y, u * 0.46, u * 0.09, 'rgba(0,0,0,.35)');
  c.save();
  c.translate(x, y - hop * u * 0.16);
  c.scale(u * (1 + (1 - hop) * 0.035), u * (1 - (1 - hop) * 0.05));
  c.lineWidth = 0.045;
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = line;
  c.fillStyle = dark;
  // What's on top: horns, a tuft, or feelers
  c.beginPath();
  if (lane === 0) for (const s of [-1, 1]) {
    c.moveTo(s * 0.16, -0.86);
    c.quadraticCurveTo(s * 0.22, -1.08, s * 0.38, -1.1);
    c.quadraticCurveTo(s * 0.38, -0.88, s * 0.32, -0.74);
  } else if (lane === 1) {
    c.moveTo(-0.14, -1.0);
    c.lineTo(-0.2, -1.24);
    c.lineTo(-0.04, -1.1);
    c.lineTo(0.02, -1.32);
    c.lineTo(0.08, -1.1);
    c.lineTo(0.22, -1.22);
    c.lineTo(0.14, -1.0);
  } else for (const s of [-1, 1]) {
    c.moveTo(s * 0.14, -0.85);
    c.quadraticCurveTo(s * 0.18, -1.08, s * 0.3, -1.12);
  }
  if (lane < 2) c.fill();
  c.stroke();
  if (lane === 2) for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(s * 0.31, -1.13, 0.07, 0, TAU);
    c.fillStyle = light;
    c.fill();
    c.stroke();
  }
  // Feet and body
  c.fillStyle = dark;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 0.17, -0.04, 0.14, 0.07, 0, 0, TAU);
    c.fill();
    c.stroke();
  }
  const tall = [0.9, 1.06, 0.92][lane];
  c.beginPath();
  c.moveTo(-0.4, -0.12);
  c.bezierCurveTo(-0.46, -tall * 0.75, -0.3, -tall, 0, -tall);
  c.bezierCurveTo(0.3, -tall, 0.46, -tall * 0.75, 0.4, -0.12);
  c.quadraticCurveTo(0, 0.02, -0.4, -0.12);
  c.fillStyle = fill;
  c.fill();
  c.stroke();
  oval(c, 0, -0.22, 0.24, 0.15, light);
  // Eyes: one, two or three
  const eyes = [[[0, -0.62, 0.17]], [[-0.13, -0.78, 0.12], [0.13, -0.78, 0.12]], [[-0.19, -0.6, 0.09], [0, -0.7, 0.1], [0.19, -0.6, 0.09]]][lane];
  for (const [ex, ey, r] of eyes) {
    c.beginPath();
    c.arc(ex, ey, r, 0, TAU);
    c.fillStyle = '#fff';
    c.fill();
    c.stroke();
    circle(c, ex, ey + r * 0.2, r * 0.52, line);
    circle(c, ex + r * 0.18, ey - r * 0.02, r * 0.18, '#fff');
  }
  // Mouth
  c.beginPath();
  if (sing > 0.05) {
    c.ellipse(0, -0.36, 0.13, 0.04 + sing * 0.11, 0, 0, TAU);
    c.fillStyle = '#5c1030';
    c.fill();
    c.stroke();
    oval(c, 0, -0.31 + sing * 0.03, 0.07, 0.04 * sing + 0.01, '#ff7f9f');
  } else {
    c.arc(0, -0.44, 0.13, 0.35, Math.PI - 0.35);
    c.stroke();
  }
  c.restore();
}

export interface View {
  time: number; ahead: number; tiles: Tile[]; beats: number[];
  glow: number[]; sing: number[];
  beat: number; // how far through the current beat, 0 to 1
  power: number; // 0 to 3, from the streak
  calm: boolean; keys: boolean;
  sky: readonly [string, string];
}

export function drawRoad(c: Ctx, p: Place, v: View) {
  const thump = v.calm ? 0 : (1 - v.beat) ** 2;
  drawStage(c, p, v.sky);
  if (!v.calm) beams(c, p, v.time, v.power / 3);
  speakers(c, p, thump);

  // The road
  slab(c, p, -0.09, 3.09, -0.9, 1, 0);
  c.fillStyle = '#7d5cc9';
  c.fill();
  slab(c, p, 0, 3, -0.9, 1, 0);
  c.fillStyle = '#191030';
  c.fill();
  for (let lane = 0; lane < 3; lane++) {
    slab(c, p, lane, lane + 1, -0.9, 1, 0);
    c.fillStyle = LANES[lane].fill;
    c.globalAlpha = 0.09 + v.glow[lane] * 0.22;
    c.fill();
  }
  c.globalAlpha = 1;
  // Lines across the road on every beat, and between the lanes
  v.beats.forEach((at, i) => {
    const z = (at - v.time) / v.ahead;
    if (z < p.end || z > 1) return;
    const s = size(z);
    c.fillStyle = i % 4 ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.26)';
    c.fillRect(xAt(p, 0, s), yAt(p, s), p.wide * s, Math.max(1, 2.5 * s));
  });
  c.strokeStyle = 'rgba(255,255,255,.28)';
  c.lineWidth = 2;
  for (const edge of [1, 2]) {
    c.beginPath();
    c.moveTo(xAt(p, edge, FAR), p.top);
    c.lineTo(xAt(p, edge, p.low), p.h);
    c.stroke();
  }
  if (v.power) {
    // The edges light up as the streak grows
    c.strokeStyle = LANES[(v.power + 1) % 3].light;
    c.lineWidth = 2 + v.power * 2;
    for (const edge of [-0.045, 3.045]) {
      c.beginPath();
      c.moveTo(xAt(p, edge, FAR), p.top);
      c.lineTo(xAt(p, edge, p.low), p.h);
      c.stroke();
    }
  }

  // The band
  const u = Math.min((p.wide * FAR) / 3 * 1.05, p.top * 0.66);
  for (const lane of [0, 2, 1]) {
    const phase = (v.beat + (lane === 1 ? 0.5 : 0)) % 1;
    singer(c, lane, p.mid + (lane - 1) * u * 1.06, p.top + 3, u, v.calm ? 0 : Math.sin(phase * Math.PI), v.sing[lane]);
  }

  // The line: tap a bar as it crosses for the most points
  const lane3 = p.wide / 3;
  const thick = Math.min(0.068, (lane3 * 0.56) / (2 * DEEP * (p.hit - p.sky))); // never so deep that they touch
  const left = xAt(p, 0, 1);
  const bar = Math.max(8, lane3 * 0.11);
  c.fillStyle = 'rgba(255,255,255,.16)';
  c.fillRect(left, p.hit - bar * 1.5, p.wide, bar * 3);
  for (let lane = 0; lane < 3; lane++) {
    c.fillStyle = v.glow[lane] > 0.3 ? '#fff' : LANES[lane].light;
    c.fillRect(left + lane * lane3, p.hit - bar / 2, lane3, bar);
    if (!v.keys) continue;
    // An arrow just past the line, for people with a keyboard
    const { x, y } = spot(p, lane, -0.13);
    const r = lane3 * 0.11;
    c.save();
    c.translate(x, y);
    c.rotate(lane === 1 ? Math.PI / 2 : lane ? 0 : Math.PI);
    c.globalAlpha = 0.75;
    c.beginPath();
    c.moveTo(r, 0);
    c.lineTo(-r * 0.7, -r);
    c.lineTo(-r * 0.7, r);
    c.closePath();
    c.fillStyle = LANES[lane].light;
    c.fill();
    c.restore();
  }
  c.fillStyle = '#fff';
  for (const side of [-1, 1]) {
    // Pointers at each end
    const x = p.mid + side * (p.wide / 2 + bar * 0.6);
    c.beginPath();
    c.moveTo(x, p.hit);
    c.lineTo(x + side * bar * 1.7, p.hit - bar * 1.2);
    c.lineTo(x + side * bar * 1.7, p.hit + bar * 1.2);
    c.fill();
  }

  // The bars, far ones first
  for (let i = v.tiles.length - 1; i >= 0; i--) {
    const t = v.tiles[i];
    const z = (t.time - v.time) / v.ahead;
    const tail = z + t.hold / v.ahead;
    if (z > 1.02 || tail < p.end - 0.12) continue;
    const caught = t.state === 'hit';
    // A quick bar that was tapped early rides on to the line, then sings. Otherwise it's gone.
    if (caught && !t.hold && z <= 0) continue;
    const { fill, light, dark } = LANES[t.lane];
    const gone = t.state === 'missed';
    const dropped = t.hold > 0 && caught && (!t.by || t.off) && !t.done;
    const s = size(z);
    const near = z - thick / Math.sqrt(s);
    const far = Math.min(1.04, tail + thick / Math.sqrt(size(tail)));
    const alpha = (gone || dropped ? 0.45 : t.done ? 0.6 : 1) * Math.min(1, (1.02 - z) * 9);
    c.globalAlpha = alpha;
    const bent = z + t.turn / v.ahead;
    const bend = (at: number) => {
      const f = Math.min(1, Math.max(0, ((at - bent) * v.ahead) / BEND + 0.5));
      return (t.to - t.lane) * f * f * (3 - 2 * f);
    };
    const body = (l: number, r: number, from: number, to: number, round: number, down = 0) =>
      t.turn ? ribbon(c, p, t.lane + l, t.lane + r, from, to, round, down, bend) : slab(c, p, t.lane + l, t.lane + r, from, to, round, down);
    /** A slide changes from one lane's colour to the other's where it bends. */
    const paint = (one: string, two: string) => {
      if (!t.turn) return one;
      const [low, high] = [yOf(p, near), yOf(p, far)];
      const fade = c.createLinearGradient(0, low, 0, high);
      const at = (k: number) => Math.min(1, Math.max(0, (yOf(p, bent + (k * BEND) / 2 / v.ahead) - low) / (high - low || 1)));
      fade.addColorStop(at(-1), one);
      fade.addColorStop(at(1), two);
      return fade;
    };
    const next = LANES[t.to];
    body(0.08, 0.92, near, far, lane3 * 0.17, 8 * s);
    c.fillStyle = gone ? '#3f3a52' : paint(dark, next.dark);
    c.fill();
    body(0.08, 0.92, near, far, lane3 * 0.17);
    c.fillStyle = gone ? '#8a83a0' : caught && (!t.hold || t.by) ? paint(light, next.light) : paint(fill, next.fill);
    c.fill();
    c.strokeStyle = gone ? '#a9a3bb' : caught ? '#fff' : paint(light, next.light);
    c.lineWidth = (caught ? 5 : 3.5) * Math.min(1.2, s);
    c.stroke();
    if (t.hold) {
      // A stripe up the middle shows it's one to hold, and fills up while it is held
      const from = z + 0.1;
      const to = Math.min(1, tail);
      if (to > from) {
        body(0.42, 0.58, from, to, lane3 * 0.08);
        c.fillStyle = gone ? '#a9a3bb' : caught ? '#fff' : paint(dark, next.dark);
        c.globalAlpha = alpha * (caught ? 1 : 0.55);
        c.fill();
        c.globalAlpha = alpha;
      }
    }
    if (t.turn && bent > p.end && bent < 0.98) {
      // Arrowheads pointing the way to slide
      const at = size(bent);
      const r = lane3 * 0.17 * at;
      const way = t.to - t.lane;
      c.lineCap = c.lineJoin = 'round';
      const x = xAt(p, (t.lane + t.to) / 2 + 0.5, at);
      const y = yAt(p, at);
      c.lineWidth = r * 0.42 + 5 * at;
      for (const ink of [dark, gone ? '#cfc8e6' : '#fff']) {
        c.strokeStyle = ink;
        c.beginPath();
        for (const k of [-0.55, 0.55]) {
          c.moveTo(x + way * r * (k - 0.35), y - r * 0.75);
          c.lineTo(x + way * r * (k + 0.35), y);
          c.lineTo(x + way * r * (k - 0.35), y + r * 0.75);
        }
        c.stroke();
        c.lineWidth = r * 0.42;
      }
    }
    if (z > -0.8) badge(c, t.lane, xAt(p, t.lane + 0.5, s), yAt(p, s), lane3 * 0.17 * s, 0.8, caught ? dark : '#fff');
  }
  c.globalAlpha = 1;
}
