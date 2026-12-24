import { $, drawingLoop, el, hud, onKeys, play, popup, popupOpen, say, store } from './shared';

const WORLD = 600; // pond width, in our own units
const STEP = 112; // distance between rows
const REACH = 150; // how far sideways a hop can go
const POND = 10; // rows per pond; every tenth row is an island
const HOP_TIME = 0.34;
const WATER = ['#2c9fb0', '#2a86b8', '#4a78c0', '#6a6bb8', '#2f8f8a'];

interface Pad { base: number; r: number; fly: boolean; age: number; flower: boolean }
interface Row { island: boolean; pads: Pad[]; sway: number; speed: number; phase: number; sinkAfter: number }

export default function start(root: HTMLElement) {
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A frog on a pond of drifting lily pads');
  root.append(canvas);

  let rows: Row[] = [];
  let time = 0;
  let row = 0;
  let pad: Pad | null = null;
  let offset = 0;
  let x = WORLD / 2;
  let hop: { from: number; to: number; t: number } | null = null;
  let splash = 0;
  let splashAt = { x: 0, row: 0 };
  let hearts = 3;
  let flies = 0;
  let camera = 0;
  let over = false;
  let view = { scale: 1, left: 0 };
  let best = store.get('puddle:best', 0);

  const makeRow = (i: number): Row => {
    const pond = Math.floor(i / POND);
    if (i % POND === 0) return { island: true, pads: [], sway: 0, speed: 0, phase: 0, sinkAfter: Infinity };
    const three = pond === 0 || Math.random() < 0.55 - pond * 0.06;
    const bases = three ? [110, 300, 490] : [170, 430];
    const r = Math.max(38, 54 - pond * 3);
    const sway = Math.min(three ? 60 : 115, 32 + pond * 12 + Math.random() * 20);
    return {
      island: false,
      pads: bases.map((base) => ({ base, r, fly: Math.random() < 0.16, age: 0, flower: Math.random() < 0.3 })),
      sway,
      speed: Math.min(165, 38 + pond * 20 + (i % POND) * 2) / sway,
      phase: Math.random() * 7,
      sinkAfter: pond === 0 ? Infinity : Math.max(2.4, 6.5 - pond * 0.8),
    };
  };
  const getRow = (i: number) => {
    while (rows.length <= i) rows.push(makeRow(rows.length));
    return rows[i];
  };
  const padX = (r: Row, p: Pad, at = time) => p.base + r.sway * Math.sin(at * r.speed + r.phase);

  const showScore = () => hud(`${'♥'.repeat(hearts)}${'♡'.repeat(3 - hearts)}`, `Hops ${row}`, `Best ${best}`);

  function reset() {
    rows = [];
    row = 0;
    pad = null;
    x = WORLD / 2;
    hop = null;
    splash = 0;
    hearts = 3;
    flies = 0;
    camera = 0;
    over = false;
    showScore();
  }

  function jump(target: number) {
    if (hop || splash > 0 || over) return;
    let to = Math.max(x - REACH, Math.min(x + REACH, target));
    const next = getRow(row + 1);
    // Aim for where a nearby pad will be when the frog lands, so taps feel fair.
    let near = Infinity;
    for (const p of next.pads) {
      const there = padX(next, p, time + HOP_TIME);
      const gap = Math.abs(there - to);
      if (gap < p.r + 22 && gap < near) {
        near = gap;
        const safe = p.r * 0.5;
        to = Math.max(there - safe, Math.min(there + safe, to));
        to = Math.max(x - REACH - 20, Math.min(x + REACH + 20, to));
      }
    }
    hop = { from: x, to: Math.max(28, Math.min(WORLD - 28, to)), t: 0 };
    play([330, 440], 0.09);
  }

  function land() {
    x = hop!.to;
    hop = null;
    const next = getRow(row + 1);
    const hit = next.pads.find((p) => Math.abs(padX(next, p) - x) < p.r + 8);
    if (!next.island && !hit) return fall(row + 1);
    row++;
    if (pad) pad.age = 0;
    pad = hit ?? null;
    if (hit) {
      offset = Math.max(-hit.r * 0.55, Math.min(hit.r * 0.55, x - padX(next, hit)));
      hit.age = 0;
      if (hit.fly) {
        hit.fly = false;
        flies++;
        play([700, 900, 1100], 0.08);
      }
    } else {
      hearts = Math.min(3, hearts + 1);
      play([523, 659, 784, 1047], 0.13);
      say(`Pond ${row / POND} crossed!`);
    }
    if (row > best) store.set('puddle:best', (best = row));
    showScore();
  }

  function fall(at: number) {
    splash = 0.9;
    splashAt = { x, row: at };
    hearts--;
    play([300, 220, 150], 0.14, 'sine');
    say(`Splash! ${hearts} hearts left.`);
    showScore();
  }

  function afterSplash() {
    if (hearts > 0) {
      // Climb back onto the last pad.
      if (pad) {
        pad.age = 0;
        offset = 0;
      }
      return;
    }
    over = true;
    const ponds = Math.floor(row / POND);
    popup(row >= best && row > 0 ? 'Your best yet!' : 'Splash!', [
      `You made ${row} ${row === 1 ? 'hop' : 'hops'}, crossed ${ponds} ${ponds === 1 ? 'pond' : 'ponds'} and caught ${flies} ${flies === 1 ? 'fly' : 'flies'}.`,
      `Your best is ${best} hops.`,
    ], [{ label: 'Play again', run: reset }, { label: 'All games', run: () => location.assign('/') }]);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (popupOpen()) return;
    jump((e.offsetX - view.left) / view.scale);
  });
  onKeys((key) => jump(x + (key === 'left' ? -125 : key === 'right' ? 125 : 0)));

  const circle = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string) => {
    c.beginPath();
    c.arc(cx, cy, r, 0, 7);
    c.fillStyle = fill;
    c.fill();
  };
  const oval = (c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, fill: string, turn = 0) => {
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, turn, 0, 7);
    c.fillStyle = fill;
    c.fill();
  };

  function drawPad(c: CanvasRenderingContext2D, px: number, py: number, p: Pad, sink: number) {
    c.save();
    c.translate(px, py);
    c.globalAlpha = 1 - sink * 0.6;
    c.scale(1 - sink * 0.25, 0.72 * (1 - sink * 0.25));
    oval(c, 0, 9, p.r, p.r, 'rgba(8,48,66,.28)');
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, p.r, -1.2, Math.PI * 2 - 1.65);
    c.closePath();
    c.fillStyle = sink > 0.02 ? '#c9b44a' : '#5cb85a';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.35)';
    c.lineWidth = 3;
    for (let a = 0; a < 5; a++) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a * 1.05 - 0.4) * p.r * 0.75, Math.sin(a * 1.05 - 0.4) * p.r * 0.75);
      c.stroke();
    }
    c.restore();
    if (p.flower) {
      for (let a = 0; a < 5; a++) oval(c, px - p.r * 0.72 + Math.cos(a * 1.26) * 8, py + 6 + Math.sin(a * 1.26) * 6, 7, 5, '#ffd3e2', a * 1.26);
      circle(c, px - p.r * 0.72, py + 6, 4.5, '#ffc83d');
    }
    if (p.fly) {
      const fy = py - 24 + Math.sin(time * 5 + p.base) * 5;
      oval(c, px - 7, fy - 6, 8, 5, 'rgba(255,255,255,.85)', 0.5);
      oval(c, px + 7, fy - 6, 8, 5, 'rgba(255,255,255,.85)', -0.5);
      oval(c, px, fy, 6, 8, '#3a2f4a');
    }
  }

  function drawFrog(c: CanvasRenderingContext2D, fx: number, fy: number, lift: number) {
    const s = 1 + lift * 0.18;
    oval(c, fx, fy + 6, 27 * (1 - lift * 0.3), 11, 'rgba(8,48,40,.3)');
    c.save();
    c.translate(fx, fy - 12 - lift * 46);
    c.scale(s, s);
    const kick = lift * 13;
    oval(c, -22, 8 + kick, 9, 15 + kick * 0.5, '#e8842c', 0.45);
    oval(c, 22, 8 + kick, 9, 15 + kick * 0.5, '#e8842c', -0.45);
    oval(c, 0, 0, 25, 21, '#ff9d3f');
    oval(c, 0, 8, 17, 11, '#ffe0ae');
    for (const side of [-1, 1]) {
      circle(c, side * 13, -17, 10, '#ff9d3f');
      circle(c, side * 13, -18, 7, '#fff');
      circle(c, side * 13, -19.5, 3.8, '#23202e');
      oval(c, side * 17, 0, 4.5, 3, '#ff7a59');
    }
    c.beginPath();
    c.arc(0, -4, 8, 0.35, Math.PI - 0.35);
    c.strokeStyle = '#7a3d10';
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    c.stroke();
    c.restore();
  }

  drawingLoop(canvas, (c, w, h, dt) => {
    if (!popupOpen()) time += dt;
    const here = getRow(row);
    if (hop) {
      hop.t += dt / HOP_TIME;
      if (hop.t >= 1) land();
    } else if (splash > 0) {
      splash -= dt;
      if (splash <= 0) afterSplash();
    } else if (pad && !over) {
      x = padX(here, pad) + offset;
      if (here.sinkAfter < Infinity) {
        pad.age += dt;
        if (pad.age > here.sinkAfter) fall(row);
      }
    }

    const scale = Math.min(w / WORLD, h / 600);
    const left = (w - WORLD * scale) / 2;
    view = { scale, left };
    const tall = h / scale;
    const progress = row + (hop ? hop.t : 0);
    camera += (progress - camera) * Math.min(1, dt * 7);
    const yOf = (i: number) => tall * 0.74 - (i - camera) * STEP;

    c.fillStyle = WATER[Math.floor(Math.max(0, camera) / POND) % WATER.length];
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(left, 0);
    c.scale(scale, scale);
    const edge = left / scale;

    // Ripples
    c.strokeStyle = 'rgba(255,255,255,.16)';
    c.lineWidth = 3;
    c.lineCap = 'round';
    const first = Math.floor(camera - (tall * 0.3) / STEP) - 1;
    const last = Math.ceil(camera + (tall * 0.8) / STEP) + 1;
    for (let i = first; i <= last; i++)
      for (let k = Math.floor(-edge / 190); k < (WORLD + edge) / 190; k++) {
        const rx = k * 190 + ((((i * 73) % 190) + 190) % 190) * 0.6 + Math.sin(time * 0.7 + i) * 8;
        c.beginPath();
        c.moveTo(rx, yOf(i) + 52);
        c.quadraticCurveTo(rx + 17, yOf(i) + 45, rx + 34, yOf(i) + 52);
        c.stroke();
      }

    for (let i = last; i >= Math.max(0, first); i--) {
      const r = getRow(i);
      const y = yOf(i);
      if (r.island) {
        c.fillStyle = 'rgba(8,48,66,.25)';
        c.fillRect(-edge, y - 22, WORLD + edge * 2, 70);
        c.fillStyle = '#e8cf8e';
        c.fillRect(-edge, y - 36, WORLD + edge * 2, 74);
        c.fillStyle = '#7cc65a';
        c.fillRect(-edge, y - 42, WORLD + edge * 2, 62);
        for (let k = Math.floor(-edge / 74); k < (WORLD + edge) / 74; k++) {
          const gx = k * 74 + ((k * k * 31) % 40);
          circle(c, gx, y - 24 + ((k * k * 17) % 32), 4, k % 2 ? '#fff3b8' : '#ffd3e2');
        }
        if (i > 0) {
          c.fillStyle = '#7a5230';
          c.fillRect(505, y - 62, 8, 52);
          c.fillStyle = '#fff6dd';
          c.fillRect(470, y - 88, 78, 36);
          c.fillStyle = '#3f2a17';
          c.font = '700 22px Grandstander, sans-serif';
          c.textAlign = 'center';
          c.fillText(String(i), 509, y - 62);
        }
      }
      for (const p of r.pads) {
        const on = p === pad && !hop;
        const sink = on && r.sinkAfter < Infinity ? Math.max(0, p.age / r.sinkAfter - 0.35) / 0.65 : 0;
        const wobble = sink > 0.5 ? Math.sin(time * 26) * 2 : 0;
        const px = padX(r, p);
        // On the first pond, a ring shows which pads are close enough.
        if (i === row + 1 && i < POND && !hop && splash <= 0 && Math.abs(px - x) < REACH + 25) {
          c.beginPath();
          c.ellipse(px, y, p.r + 10, (p.r + 10) * 0.72, 0, 0, 7);
          c.strokeStyle = 'rgba(255,246,200,.85)';
          c.lineWidth = 4;
          c.stroke();
        }
        drawPad(c, px + wobble, y, p, sink);
      }
    }

    if (splash > 0) {
      const t = 1 - splash / 0.9;
      c.strokeStyle = `rgba(255,255,255,${1 - t})`;
      c.lineWidth = 6;
      for (const k of [1, 0.6]) {
        c.beginPath();
        c.ellipse(splashAt.x, yOf(splashAt.row), 20 + t * 70 * k, 12 + t * 42 * k, 0, 0, 7);
        c.stroke();
      }
      for (let a = 0; a < 7; a++)
        circle(c, splashAt.x + Math.cos(a) * t * 60, yOf(splashAt.row) - Math.sin(t * 3.1) * (40 + a * 7), 6 * (1 - t), '#e7fbff');
    } else if (hop) {
      drawFrog(c, hop.from + (hop.to - hop.from) * hop.t, yOf(row + hop.t), Math.sin(hop.t * Math.PI));
    } else {
      drawFrog(c, x, yOf(row), 0);
    }
    c.restore();
  });
  reset();
  $('#howto').textContent = 'Tap a lily pad to hop to it, or use the arrow keys. Yellow pads are sinking!';
}
