// All the drawing for Rhythm Road: the night stage, the band of little monsters, the lanes and their bars.
import { BEND, LIVES, type Level, type Lives, type Tile } from './rhythm-core';
import { circle, oval } from './shared';

type Ctx = CanvasRenderingContext2D;
export const LANES = [
  { fill: '#ff5f8f', light: '#ffa3bf', dark: '#a81f51' },
  { fill: '#ffc83d', light: '#ffe79a', dark: '#a86a00' },
  { fill: '#2fd3c6', light: '#a0f3ea', dark: '#0a7d78' },
  { fill: '#a68bff', light: '#dccfff', dark: '#5435b0' },
];
const TAU = Math.PI * 2;

/** Where everything goes. The lanes run straight down from `top` to the bottom of the screen.
 * Along them, `z` is 1 at the top and 0 at `due`, where a bar is when its note is due; `end` is the bottom.
 * `due` isn't drawn, because a bar can be tapped anywhere. */
export interface Place { w: number; h: number; lanes: number; lane: number; left: number; top: number; due: number; end: number; tall: number }
export function place(w: number, h: number, level: Level): Place {
  const top = h * (h < 420 ? 0.22 : 0.24);
  const due = top + (h - top) * 0.7;
  const lane = Math.min((w - 10) / level.lanes, Math.max(110, Math.min(165, h * 0.3)));
  // Short enough that two bars close together never touch
  const tall = Math.min(lane * 0.62, 88, ((due - top) / level.ahead) * level.gap * 0.9);
  return { w, h, lanes: level.lanes, lane, left: (w - lane * level.lanes) / 2, top, due, end: -(h - due) / (due - top), tall };
}
const xAt = (p: Place, edge: number) => p.left + edge * p.lane;
export const yOf = (p: Place, z: number) => p.due - z * (p.due - p.top);
/** The lane under a finger, and how far along it is. */
export function under(p: Place, x: number, y: number) {
  const lane = Math.min(p.lanes - 1, Math.max(0, Math.floor((x - p.left) / p.lane)));
  return { lane, z: Math.min(1, Math.max(p.end, (p.due - y) / (p.due - p.top))) };
}
export const spot = (p: Place, lane: number, z: number) => ({ x: xAt(p, lane + 0.5), y: yOf(p, z), r: p.lane / 2 });

/** A bar with rounded corners, between two heights. For a slide, `bend` gives how many lanes across it has moved at each height. */
function bar(c: Ctx, p: Place, left: number, right: number, high: number, low: number, round: number, bend?: (y: number) => number) {
  const r = Math.max(0, Math.min(round, (low - high) / 2, ((right - left) * p.lane) / 2));
  c.beginPath();
  if (!bend) return c.roundRect(xAt(p, left), high, (right - left) * p.lane, low - high, r);
  const steps = 48;
  const points = Array.from({ length: steps + 1 }, (_, k) => {
    const y = high + (low - high) * (0.5 - 0.5 * Math.cos((k / steps) * Math.PI)); // more points near the ends, where the corners are
    const corner = Math.max(0, r - Math.min(y - high, low - y));
    return { y, over: bend(y), inset: r - Math.sqrt(r * r - corner * corner) };
  });
  for (const q of points) c.lineTo(xAt(p, left + q.over) + q.inset, q.y);
  for (const q of points.reverse()) c.lineTo(xAt(p, right + q.over) - q.inset, q.y);
  c.closePath();
}

/** Star, circle, diamond or triangle, so the lanes aren't told apart by colour alone. */
function badge(c: Ctx, lane: number, x: number, y: number, r: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  if (lane === 1) c.arc(x, y, r * 0.78, 0, TAU);
  else {
    const points = [10, 0, 4, 3][lane];
    for (let k = 0; k < points; k++) {
      const far = lane ? 1 : k % 2 ? 0.46 : 1.05;
      const a = (k / points) * TAU - Math.PI / 2;
      c.lineTo(x + Math.cos(a) * r * far, y + (lane === 3 ? r * 0.2 : 0) + Math.sin(a) * r * far);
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
    badge(c, 0, x, y, r * 1.32 * big, '#1b1030');
    badge(c, 0, x, y, r * big, have ? '#ffc83d' : '#6d5f96');
    if (i !== lives.stars) continue;
    if (lives.run) {
      c.save();
      c.beginPath();
      c.rect(x - r * 1.1, y + r - 1.9 * r * (lives.run / LIVES.hits), r * 2.2, r * 2);
      c.clip();
      badge(c, 0, x, y, r, '#ffe89b');
      c.restore();
    }
    if (change < 0) {
      // The one just lost swells and fades away
      c.globalAlpha = -change;
      badge(c, 0, x, y, r * (1.9 + change * 0.9), '#ff5d73');
      c.globalAlpha = 1;
    }
  }
}

// ---- the stage behind the lanes, painted once for each song and screen size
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
    stage = { key, picture };
  }
  c.drawImage(stage.picture, 0, 0, p.w, p.h);
}

function speakers(c: Ctx, p: Place, bump: number) {
  const room = p.left;
  if (room < 90) return;
  const wide = Math.min(room * 0.62, 150);
  const tall = Math.min(wide * 1.75, p.h * 0.6);
  for (const side of [-1, 1]) {
    const x = p.w / 2 + side * (p.w / 2 - room * 0.48);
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
    const to = p.w / 2 + Math.sin(time * 0.5 + k * 2.1) * p.w * 0.3 + (k - 1) * p.lane * 0.6;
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

/** One of the singers. `sing` is how wide its mouth is, from 0 to 1. */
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
  // What's on top: horns, a tuft, feelers or ears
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
  } else if (lane === 3) for (const s of [-1, 1]) {
    c.moveTo(s * 0.26 + 0.14, -0.88);
    c.arc(s * 0.26, -0.88, 0.14, 0, TAU);
  } else for (const s of [-1, 1]) {
    c.moveTo(s * 0.14, -0.85);
    c.quadraticCurveTo(s * 0.18, -1.08, s * 0.3, -1.12);
  }
  if (lane !== 2) c.fill();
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
  const tall = [0.9, 1.06, 0.92, 0.98][lane];
  c.beginPath();
  c.moveTo(-0.4, -0.12);
  c.bezierCurveTo(-0.46, -tall * 0.75, -0.3, -tall, 0, -tall);
  c.bezierCurveTo(0.3, -tall, 0.46, -tall * 0.75, 0.4, -0.12);
  c.quadraticCurveTo(0, 0.02, -0.4, -0.12);
  c.fillStyle = fill;
  c.fill();
  c.stroke();
  oval(c, 0, -0.22, 0.24, 0.15, light);
  // Eyes: one, two, three, or a big one and a small one
  const eyes = [[[0, -0.62, 0.17]], [[-0.13, -0.78, 0.12], [0.13, -0.78, 0.12]], [[-0.19, -0.6, 0.09], [0, -0.7, 0.1], [0.19, -0.6, 0.09]], [[-0.12, -0.66, 0.15], [0.17, -0.68, 0.09]]][lane];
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
  time: number; ahead: number; tiles: Tile[];
  glow: number[]; sing: number[];
  /** Where a finger or key is holding a long bar. */
  grips: { lane: number; z: number }[];
  beat: number; // how far through the current beat, 0 to 1
  power: number; // 0 to 3, from the streak
  calm: boolean; keys: boolean;
  sky: readonly [string, string];
}
/** How long a bar takes to pop once it's tapped. */
const POP = 0.2;

export function drawRoad(c: Ctx, p: Place, v: View) {
  const { lanes } = p;
  const wide = p.lane * lanes;
  drawStage(c, p, v.sky);
  if (!v.calm) beams(c, p, v.time, v.power / 3);
  speakers(c, p, v.calm ? 0 : (1 - v.beat) ** 2);

  // The lanes, with edges that light up as the streak grows
  const edge = 4 + v.power;
  c.fillStyle = v.power ? LANES[(v.power + 1) % 3].light : '#7d5cc9';
  c.fillRect(p.left - edge, p.top, wide + edge * 2, p.h - p.top);
  c.fillStyle = '#191030';
  c.fillRect(p.left, p.top, wide, p.h - p.top);
  for (let lane = 0; lane < lanes; lane++) {
    c.fillStyle = LANES[lane].fill;
    c.globalAlpha = 0.09 + v.glow[lane] * 0.2;
    c.fillRect(xAt(p, lane), p.top, p.lane, p.h - p.top);
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,.2)';
    if (lane) c.fillRect(xAt(p, lane) - 1, p.top, 2, p.h - p.top);
    if (!v.keys) continue;
    // Which arrow key goes with this lane
    const r = Math.min(13, p.lane * 0.1);
    c.save();
    c.translate(xAt(p, lane + 0.5), p.h - r * 2.2);
    c.rotate(lane === 0 ? Math.PI : lane === lanes - 1 ? 0 : lane === 1 ? Math.PI / 2 : -Math.PI / 2);
    c.beginPath();
    c.moveTo(r, 0);
    c.lineTo(-r * 0.7, -r);
    c.lineTo(-r * 0.7, r);
    c.closePath();
    c.fillStyle = LANES[lane].light;
    c.globalAlpha = 0.7;
    c.fill();
    c.restore();
  }

  // The band
  const u = Math.min(p.lane * 0.9, p.top * (p.w > 600 ? 0.66 : 0.5), (p.w - 130) / lanes / 1.06);
  for (let lane = 0; lane < lanes; lane++) {
    const phase = (v.beat + (lane % 2 ? 0.5 : 0)) % 1;
    singer(c, lane, p.w / 2 + (lane - (lanes - 1) / 2) * u * 1.06, p.top + 1, u, v.calm ? 0 : Math.sin(phase * Math.PI), v.sing[lane]);
  }

  // The bars, which come out from under the stage
  c.save();
  c.beginPath();
  c.rect(0, p.top + u * 0.05, p.w, p.h);
  c.clip();
  c.lineJoin = c.lineCap = 'round';
  const speed = (p.due - p.top) / v.ahead;
  const round = Math.min(p.lane * 0.16, p.tall * 0.4);
  for (const t of v.tiles) {
    const y = p.due - (t.time - v.time) * speed;
    const low = y + p.tall / 2;
    const high = y - t.hold * speed - p.tall / 2;
    if (low < p.top || high > p.h) continue;
    const { fill, light, dark } = LANES[t.lane];
    const next = LANES[t.to];
    const caught = t.state === 'hit';
    if (caught && !t.hold) {
      // Pop! It swells and fades where it was tapped.
      const f = (v.time - t.at!) / POP;
      if (f >= 1 || f < 0) continue;
      const grow = v.calm ? 0 : f * 0.09;
      const still = y - (v.time - t.at!) * speed;
      c.globalAlpha = 1 - f;
      bar(c, p, t.lane + 0.04 - grow, t.lane + 0.96 + grow, still - p.tall * (0.5 + grow), still + p.tall * (0.5 + grow), round);
      c.fillStyle = light;
      c.fill();
      c.strokeStyle = '#fff';
      c.lineWidth = 5;
      c.stroke();
      c.globalAlpha = 1;
      continue;
    }
    const held = caught && !!t.by && !t.off;
    const alpha = t.done ? 0.55 : caught && !held ? 0.45 : 1;
    const bent = y - t.turn * speed;
    const reach = (BEND * speed) / 2;
    const bend = t.turn ? (at: number) => {
      const f = Math.min(1, Math.max(0, (bent + reach - at) / (2 * reach)));
      return (t.to - t.lane) * f * f * (3 - 2 * f);
    } : undefined;
    /** A slide changes from one lane's colour to the other's where it bends. */
    const paint = (one: string, two: string) => {
      if (!t.turn) return one;
      const fade = c.createLinearGradient(0, bent + reach, 0, bent - reach);
      fade.addColorStop(0, one);
      fade.addColorStop(1, two);
      return fade;
    };
    c.globalAlpha = alpha;
    bar(c, p, t.lane + 0.04, t.lane + 0.96, high, low, round, bend);
    c.fillStyle = held ? paint(light, next.light) : paint(fill, next.fill);
    c.fill();
    c.strokeStyle = caught ? '#fff' : paint(light, next.light);
    c.lineWidth = caught ? 5 : 3;
    c.stroke();
    if (t.hold) {
      // A stripe up the middle shows it's one to hold
      bar(c, p, t.lane + 0.43, t.lane + 0.57, high + p.tall * 0.4, y - p.tall * 0.42, p.lane * 0.07, bend);
      c.fillStyle = caught ? '#fff' : paint(dark, next.dark);
      c.globalAlpha = alpha * (caught ? 1 : 0.5);
      c.fill();
      c.globalAlpha = alpha;
    }
    if (t.turn) {
      // Arrowheads pointing the way to slide
      const r = p.lane * 0.16;
      const way = t.to - t.lane;
      const x = xAt(p, (t.lane + t.to) / 2 + 0.5);
      for (const [ink, width] of [[dark, r * 0.42 + 5], ['#fff', r * 0.42]] as const) {
        c.strokeStyle = ink;
        c.lineWidth = width;
        c.beginPath();
        for (const k of [-0.55, 0.55]) {
          c.moveTo(x + way * r * (k - 0.35), bent - r * 0.75);
          c.lineTo(x + way * r * (k + 0.35), bent);
          c.lineTo(x + way * r * (k - 0.35), bent + r * 0.75);
        }
        c.stroke();
      }
    }
    badge(c, t.lane, xAt(p, t.lane + 0.5), y, Math.min(p.tall * 0.3, p.lane * 0.18), caught ? dark : '#fff');
  }
  c.globalAlpha = 1;
  // A ring where each long bar is being held
  for (const g of v.grips) {
    c.beginPath();
    c.arc(xAt(p, g.lane + 0.5), yOf(p, g.z), p.lane * (0.3 + (v.calm ? 0 : 0.03 * Math.sin(v.beat * TAU))), 0, TAU);
    c.strokeStyle = LANES[g.lane].dark;
    c.lineWidth = 9;
    c.stroke();
    c.strokeStyle = '#fff';
    c.lineWidth = 5;
    c.stroke();
  }
  c.restore();
}
