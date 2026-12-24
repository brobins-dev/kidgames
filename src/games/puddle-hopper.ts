import { drawBanks, drawFly, drawFrog, drawIsland, drawNight, drawPad, drawRing, drawShore, drawTimer, drawWater, lookOf } from './hopper-art';
import { choose, HOP_TIME, makeRow, padX, POND, REACH, sunk, WORLD, type Pad, type Row } from './hopper-core';
import { $, circle, drawingLoop, el, goHome, hearts as heartRow, hud, onKeys, oval, play, plural, popup, popupOpen, say, store } from './shared';

const STEP = 112; // distance between rows
const SPLASH = 0.6;
const KEEP = 0.3; // a press this long before the frog can move still counts

/** Where the player wants to go: a pad, or a spot across the pond. */
interface Wish { pad: Pad | null; x: number }
interface Drop { x: number; y: number; vx: number; vy: number; life: number; size: number; fill: string }

export default function start(root: HTMLElement) {
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A frog on a pond of drifting lily pads');
  root.append(canvas);

  let rows: Row[] = [];
  let time = 0;
  let row = 0;
  let pad: Pad | null = null;
  let x = WORLD / 2;
  let hop: { from: number; x: number; pad: Pad | null; t: number } | null = null;
  let saved: { act: () => void; at: number } | null = null;
  let splash = 0;
  let splashAt = { x: 0, row: 0 };
  let face = 0;
  let squash = 0;
  let hearts = 3;
  let flies = 0;
  let camera = 0;
  let over = false;
  let drops: Drop[] = [];
  let rings: { x: number; row: number; t: number }[] = [];
  let notes: { text: string; x: number; row: number; t: number }[] = [];
  let view = { scale: 1, left: 0, tall: 600 };
  let best = store.get('puddle:best', 0);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const getRow = (i: number) => {
    while (rows.length <= i) rows.push(makeRow(rows.length, rows.at(-1)));
    return rows[i];
  };
  const yOf = (i: number) => view.tall * 0.74 - (i - camera) * STEP;
  const showScore = () => hud(heartRow(hearts), `Hops ${row}`, `Best ${best}`);
  const lastsFor = (r: Row, p: Pad) => (p.sinker ? r.sinkerLasts : r.lasts);

  function reset() {
    rows = [];
    row = 0;
    pad = null;
    x = WORLD / 2;
    hop = saved = null;
    splash = face = squash = 0;
    hearts = 3;
    flies = 0;
    camera = 0;
    over = false;
    drops = [];
    rings = [];
    notes = [];
    showScore();
  }

  // ---- moving
  function jump({ pad: target, x: at }: Wish) {
    const reached = Math.max(x - REACH, Math.min(x + REACH, at));
    hop = { from: x, x: Math.max(30, Math.min(WORLD - 30, reached)), pad: target, t: 0 };
    face = Math.atan2((target ? padX(getRow(row + 1), target, time + HOP_TIME) : hop.x) - x, STEP);
    play([420, 560], 0.05);
  }

  /** Go now if the frog can. If it's in the air, go the moment it lands. */
  function press(act: () => void) {
    if (over || popupOpen()) return;
    if (hop || splash > 0) saved = { act, at: time };
    else act();
  }
  function useSaved() {
    const next = saved;
    saved = null;
    if (next && time - next.at < KEEP && !over) next.act();
  }

  canvas.addEventListener('pointerdown', (e) => {
    const tapX = (e.offsetX - view.left) / view.scale;
    const tapY = e.offsetY / view.scale;
    // In the air, a tap means the row after the one the frog is about to land on.
    const aim = row + (hop ? 2 : 1);
    const next = getRow(aim);
    const onPad = next.pads.find((p) => Math.hypot(padX(next, p, time) - tapX, (yOf(aim) - tapY) / 0.8) < p.r + 26);
    press(() => {
      if (row + 1 !== aim) return;
      // A tap on a pad means that pad, even if it has just drifted a little too far.
      if (onPad && Math.abs(padX(next, onPad, time) - x) <= REACH + 26) jump({ pad: onPad, x: tapX });
      else jump({ pad: onPad ? null : choose(next, time, x, tapX, 34), x: onPad ? padX(next, onPad, time) : tapX });
    });
  });
  onKeys((key, held) => {
    if (held || key === 'down') return;
    press(() => {
      const next = getRow(row + 1);
      const side = key === 'left' ? -1 : key === 'right' ? 1 : 0;
      if (next.island || !side) return jump({ pad: choose(next, time, x, x, 45), x: x + side * 110 });
      // Left and right pick the nearest pad on that side.
      const there = next.pads.filter((p) => (padX(next, p, time) - x) * side > 8 && Math.abs(padX(next, p, time) - x) <= REACH);
      there.sort((a, b) => Math.abs(padX(next, a, time) - x) - Math.abs(padX(next, b, time) - x));
      jump({ pad: there[0] ?? null, x: x + side * 120 });
    });
  });

  function land() {
    const { pad: hit, x: at } = hop!;
    const next = getRow(row + 1);
    hop = null;
    x = hit ? padX(next, hit, time) : at;
    if (!next.island && !hit) return fall(row + 1);
    row++;
    pad = hit;
    squash = 1;
    if (hit) {
      hit.touched = true;
      hit.age = 0;
      hit.dip = 1;
      rings.push({ x, row, t: 0 });
      spray(5, 60, '#ffffff');
      if (hit.sinker) {
        play([392, 330], 0.06);
        say('This pad is sinking! Hop off!');
      } else play([240], 0.05, 'sine');
      if (hit.fly) {
        hit.fly = false;
        flies++;
        notes.push({ text: '+1 fly', x, row, t: 0 });
        play([784, 988, 1319], 0.07);
      }
    } else {
      hearts = Math.min(3, hearts + 1);
      notes.push({ text: `Pond ${row / POND} crossed!`, x, row, t: 0 });
      spray(14, 130, '#ffe27a');
      play([523, 659, 784, 1047], 0.11);
      say(`Pond ${row / POND} crossed!`);
    }
    if (row > best) store.set('puddle:best', (best = row));
    showScore();
    useSaved();
  }

  /** A few drops thrown up around the frog. */
  function spray(count: number, speed: number, fill: string, at = row) {
    for (let k = 0; k < count && !calm; k++) {
      const a = (k / count) * Math.PI * 2 + Math.random();
      drops.push({ x: x + Math.cos(a) * 26, y: -at * STEP + 8 + Math.sin(a) * 14, vx: Math.cos(a) * speed * (0.6 + Math.random() * 0.8), vy: Math.sin(a) * speed * 0.5 - speed * (0.8 + Math.random()), life: 1, size: 3 + Math.random() * 4, fill });
    }
  }

  function fall(at: number) {
    splash = SPLASH;
    splashAt = { x, row: at };
    hearts--;
    rings.push({ x, row: at, t: 0 });
    spray(16, 150, lookOf(at).shine, at);
    spray(8, 100, '#ffffff', at);
    play([300, 220, 150], 0.1, 'sine');
    say(`Splash! ${plural(hearts, 'heart')} left.`);
    showScore();
  }

  function afterSplash() {
    if (hearts > 0) {
      // Climb back onto the last pad, which holds as well as any other from now on.
      if (pad) {
        pad.sinker = false;
        pad.age = 0;
        pad.dip = 1;
      }
      face = 0;
      squash = 1;
      if (pad) x = padX(getRow(row), pad, time);
      useSaved();
      return;
    }
    over = true;
    const ponds = Math.floor(row / POND);
    popup(row >= best && row > 0 ? 'Your best yet!' : 'Splash!', [
      `You made ${plural(row, 'hop')}, crossed ${plural(ponds, 'pond')} and caught ${plural(flies, 'fly', 'flies')}.`,
      `Your best is ${plural(best, 'hop')}.`,
    ], [{ label: 'Play again', run: reset }, goHome]);
  }

  // ---- every frame
  function move(dt: number) {
    time += dt;
    if (hop) {
      hop.t += dt / HOP_TIME;
      if (hop.t >= 1) land();
    } else if (splash > 0) {
      splash -= dt;
      if (splash <= 0) afterSplash();
    }
    for (let i = Math.max(0, row - 4); i <= row + 1; i++) {
      const r = getRow(i);
      for (const p of r.pads) {
        const under = p === pad && !hop && splash <= 0;
        p.dip = Math.max(0, p.dip - dt * 6);
        if (under || (p.sinker && p.touched)) p.age += dt;
        else p.age = Math.max(0, p.age - dt * 4); // floats back up
        if (under && !over && p.age > lastsFor(r, p)) fall(row);
      }
    }
    if (pad && !hop && splash <= 0) x = padX(getRow(row), pad, time);
    squash = Math.max(0, squash - dt * 7);
    if (!hop) face *= Math.max(0, 1 - dt * 9);
    camera += (row + (hop ? hop.t : 0) - camera) * Math.min(1, dt * 11);
    for (const d of drops) {
      d.life -= dt * 1.9;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 620 * dt;
    }
    drops = drops.filter((d) => d.life > 0);
    for (const list of [rings, notes]) for (const r of list) r.t += dt * 1.5;
    rings = rings.filter((r) => r.t < 1);
    notes = notes.filter((n) => n.t < 1.4);
  }

  drawingLoop(canvas, (c, w, h, dt) => {
    const scale = Math.min(w / WORLD, h / 600);
    view = { scale, left: (w - WORLD * scale) / 2, tall: h / scale };
    if (!popupOpen()) move(dt);

    c.save();
    c.translate(view.left, 0);
    c.scale(scale, scale);
    const area = { edge: view.left / scale, top: 0, bottom: view.tall };
    drawWater(c, area, yOf, camera, time);
    const last = Math.ceil(camera + (view.tall * 0.74 + 60) / STEP);
    const first = Math.max(0, Math.floor(camera - (view.tall * 0.26 + 90) / STEP));

    for (const r of rings)
      for (const k of [1, 0.55]) {
        c.beginPath();
        c.ellipse(r.x, yOf(r.row) + 6, 46 + r.t * 62 * k, (46 + r.t * 62 * k) * 0.7, 0, 0, 7);
        c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - r.t)})`;
        c.lineWidth = 4 * (1 - r.t) + 1;
        c.stroke();
      }
    for (let i = last; i >= first; i--) if (getRow(i).island) drawShore(c, i, yOf(i), area.edge, time);
    drawBanks(c, area, yOf, camera, time);
    const ready = !hop && splash <= 0 && !over;
    for (let i = last; i >= first; i--) {
      const r = getRow(i);
      const y = yOf(i);
      if (r.island) drawIsland(c, i, y, area.edge);
      for (const p of r.pads) {
        const sink = sunk(r, p);
        const px = padX(r, p, time) + (sink > 0.55 && sink < 1 ? Math.sin(time * 40) * 1.6 : 0);
        if (sink >= 1 && p === pad && splash > 0) continue;
        drawPad(c, px, y, p, sink, lookOf(i), time);
        if (i === row + 1 && ready && Math.abs(px - x) <= REACH) drawRing(c, px, y, p.r, time, p.sinker);
        if (p === pad && ready && lastsFor(r, p) < Infinity) drawTimer(c, px, y, p.r, 1 - p.age / lastsFor(r, p));
        if (p.fly) drawFly(c, px, y, time);
      }
    }

    if (splash <= 0) {
      const t = hop ? Math.min(1, hop.t) : 0;
      // Quick off the mark, and straight onto the pad wherever it has drifted to
      const eased = 1 - (1 - t) ** 1.7;
      const to = hop ? (hop.pad ? padX(getRow(row + 1), hop.pad, time) : hop.x) : x;
      const fx = hop ? hop.from + (to - hop.from) * eased : x;
      const dip = pad && !hop ? pad.dip * 7 + Math.min(1, sunk(getRow(row), pad)) * 10 : 0;
      const air = Math.sin(t * Math.PI);
      drawFrog(c, fx, yOf(row + (hop ? eased : 0)) + dip, { air, squash, face, stretch: hop ? Math.sin(Math.min(1, t * 1.25) * Math.PI) : 0, blink: !hop && time % 3.4 > 3.25, look: Math.sin(time * 0.9) * 0.5 });
    } else if (splash > SPLASH * 0.55) {
      const t = (splash / SPLASH - 0.55) / 0.45;
      oval(c, splashAt.x, yOf(splashAt.row) + 6, 44 - t * 16, (44 - t * 16) * 0.7, `rgba(255,255,255,${t * 0.6})`);
    }
    for (const d of drops) {
      c.globalAlpha = Math.min(1, d.life * 1.6);
      circle(c, d.x, d.y + yOf(0), d.size * (0.5 + d.life / 2), d.fill);
    }
    c.globalAlpha = 1;
    for (let i = first; i <= last; i++) drawNight(c, area, yOf, i, time);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.font = '800 30px Grandstander, sans-serif';
    for (const n of notes) {
      const nx = Math.max(140, Math.min(WORLD - 140, n.x));
      const ny = yOf(n.row) - 66 - n.t * 34;
      c.globalAlpha = Math.min(1, (1.4 - n.t) * 2.5);
      c.strokeStyle = '#12302b';
      c.lineWidth = 7;
      c.strokeText(n.text, nx, ny);
      c.fillStyle = '#ffe27a';
      c.fillText(n.text, nx, ny);
    }
    c.globalAlpha = 1;
    c.restore();
  });
  reset();
  $('#howto').textContent = 'Tap a ringed pad, or use the arrow keys. Brown pads sink when you land, so hop off fast!';
}
