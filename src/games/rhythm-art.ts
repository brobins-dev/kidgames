// All the drawing for Rhythm Road: the night stage, the band of little monsters, the road and its squares.
import type { Tile } from './rhythm-core';
import { circle, oval } from './shared';

type Ctx = CanvasRenderingContext2D;
export const LANES = [
  { fill: '#ff5f8f', light: '#ffa3bf', dark: '#a81f51' },
  { fill: '#ffc83d', light: '#ffe79a', dark: '#a86a00' },
  { fill: '#2fd3c6', light: '#a0f3ea', dark: '#0a7d78' },
];
const TAU = Math.PI * 2;
const FAR = 0.44; // how wide the road is at the back, compared with the front
const DEEP = (1 - FAR) / FAR;

export interface Place { w: number; h: number; wide: number; mid: number; hit: number; top: number; sky: number }
export function place(w: number, h: number): Place {
  const hit = h - Math.min(112, Math.max(48, h * 0.17));
  const top = h * (h < 420 ? 0.22 : 0.25);
  return { w, h, wide: Math.min(w * 0.97, Math.max(h * 0.78, 320), 580), mid: w / 2, hit, top, sky: (top - FAR * hit) / (1 - FAR) };
}
/** `z` is 0 on the line and 1 at the back of the road. */
const size = (z: number) => 1 / (1 + DEEP * Math.max(z, -0.42));
const yAt = (p: Place, s: number) => p.sky + (p.hit - p.sky) * s;
const xAt = (p: Place, edge: number, s: number) => p.mid + (edge / 3 - 0.5) * p.wide * s;
export function laneAt(p: Place, x: number, y: number) {
  const s = Math.min(1.3, Math.max(FAR, (y - p.sky) / (p.hit - p.sky)));
  return Math.min(2, Math.max(0, Math.floor(((x - p.mid) / (p.wide * s) + 0.5) * 3)));
}
export const padAt = (p: Place, lane: number) => ({ x: xAt(p, lane + 0.5, 1), y: p.hit, r: p.wide / 6 });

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
      to.lineTo(xAt(p, k, 1.35), yAt(p, 1.35));
      to.stroke();
    }
    stage = { key, picture };
  }
  c.drawImage(stage.picture, 0, 0, p.w, p.h);
}

function speakers(c: Ctx, p: Place, bump: number) {
  const room = (p.w - p.wide) / 2;
  if (room < 90) return;
  const wide = Math.min(room * 0.62, 150);
  const tall = Math.min(wide * 1.75, p.h * 0.6);
  for (const side of [-1, 1]) {
    const x = p.mid + side * (p.wide / 2 + room * 0.52);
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
  down: boolean[]; glow: number[]; sing: number[];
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
  slab(c, p, -0.09, 3.09, -0.6, 1, 0);
  c.fillStyle = '#7d5cc9';
  c.fill();
  slab(c, p, 0, 3, -0.6, 1, 0);
  c.fillStyle = '#191030';
  c.fill();
  for (let lane = 0; lane < 3; lane++) {
    slab(c, p, lane, lane + 1, -0.6, 1, 0);
    c.fillStyle = LANES[lane].fill;
    c.globalAlpha = 0.09 + v.glow[lane] * 0.2 + (v.down[lane] ? 0.1 : 0);
    c.fill();
  }
  c.globalAlpha = 1;
  // Lines across the road on every beat, and between the lanes
  v.beats.forEach((at, i) => {
    const z = (at - v.time) / v.ahead;
    if (z < -0.5 || z > 1) return;
    const s = size(z);
    c.fillStyle = i % 4 ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.26)';
    c.fillRect(xAt(p, 0, s), yAt(p, s), p.wide * s, Math.max(1, 2.5 * s));
  });
  c.strokeStyle = 'rgba(255,255,255,.28)';
  c.lineWidth = 2;
  for (const edge of [1, 2]) {
    c.beginPath();
    c.moveTo(xAt(p, edge, FAR), p.top);
    c.lineTo(xAt(p, edge, 1.7), yAt(p, 1.7));
    c.stroke();
  }
  if (v.power) {
    // The edges light up as the streak grows
    c.strokeStyle = LANES[(v.power + 1) % 3].light;
    c.lineWidth = 2 + v.power * 2;
    for (const edge of [-0.045, 3.045]) {
      c.beginPath();
      c.moveTo(xAt(p, edge, FAR), p.top);
      c.lineTo(xAt(p, edge, 1.7), yAt(p, 1.7));
      c.stroke();
    }
  }

  // The band
  const u = Math.min((p.wide * FAR) / 3 * 1.12, p.top * 0.66);
  for (const lane of [0, 2, 1]) {
    const phase = (v.beat + (lane === 1 ? 0.5 : 0)) % 1;
    singer(c, lane, p.mid + (lane - 1) * u * 1.06, p.top + 3, u, v.calm ? 0 : Math.sin(phase * Math.PI), v.sing[lane]);
  }

  // The places to press
  const lane3 = p.wide / 3;
  const thick = (lane3 * 0.66) / (2 * DEEP * (p.hit - p.sky));
  for (let lane = 0; lane < 3; lane++) {
    slab(c, p, lane + 0.05, lane + 0.95, -thick * 1.05, thick * 1.05, lane3 * 0.17);
    c.fillStyle = v.down[lane] ? LANES[lane].fill : '#2a1d4a';
    c.fill();
    c.strokeStyle = LANES[lane].light;
    c.lineWidth = v.down[lane] ? 6 : 4;
    c.stroke();
    const { x, y } = padAt(p, lane);
    const ink = v.down[lane] ? '#fff' : LANES[lane].fill;
    if (v.keys) {
      // An arrow for people with a keyboard
      const r = lane3 * 0.14;
      c.save();
      c.translate(x, y);
      c.rotate(lane === 1 ? Math.PI / 2 : lane ? 0 : Math.PI);
      c.beginPath();
      c.moveTo(r, 0);
      c.lineTo(-r * 0.7, -r);
      c.lineTo(-r * 0.7, r);
      c.closePath();
      c.fillStyle = ink;
      c.fill();
      c.restore();
    } else badge(c, lane, x, y, lane3 * 0.16, 0.8, ink);
  }

  // The squares, far ones first
  for (let i = v.tiles.length - 1; i >= 0; i--) {
    const t = v.tiles[i];
    const z = (t.time - v.time) / v.ahead;
    const tail = t.hold ? (t.time + t.hold - v.time) / v.ahead : z;
    if (z > 1.02 || tail < -0.42 || (t.state === 'hit' && tail <= 0)) continue;
    const { fill, light, dark } = LANES[t.lane];
    const gone = t.state === 'missed';
    c.globalAlpha = gone ? 0.35 : Math.min(1, (1.02 - z) * 9);
    if (t.hold && tail > -0.4) {
      slab(c, p, t.lane + 0.32, t.lane + 0.68, t.state === 'hit' ? 0 : z, Math.min(1, tail), lane3 * 0.12);
      c.fillStyle = gone ? '#8a83a0' : t.state === 'hit' && v.down[t.lane] ? light : fill;
      c.fill();
      c.strokeStyle = dark;
      c.lineWidth = 2;
      c.stroke();
    }
    if (t.state === 'hit' || z < -0.42) continue;
    const s = size(z);
    const deep = thick / Math.sqrt(s); // a little deeper far away, so they stay easy to see
    const near = z - deep;
    const far = Math.min(1.05, z + deep);
    slab(c, p, t.lane + 0.08, t.lane + 0.92, near, far, lane3 * 0.17, 8 * s);
    c.fillStyle = gone ? '#3f3a52' : dark;
    c.fill();
    slab(c, p, t.lane + 0.08, t.lane + 0.92, near, far, lane3 * 0.17);
    c.fillStyle = gone ? '#8a83a0' : fill;
    c.fill();
    c.strokeStyle = gone ? '#a9a3bb' : light;
    c.lineWidth = 3.5 * s;
    c.stroke();
    badge(c, t.lane, xAt(p, t.lane + 0.5, s), yAt(p, s), lane3 * 0.19 * s, 0.8, '#fff');
  }
  c.globalAlpha = 1;
}
