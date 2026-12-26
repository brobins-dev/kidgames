import { $, el, goHome, hud, onKeys, play, plural, popupOpen, say, store } from './shared';
import { fromText, toText, trace, unpack, type Picture, type Piece } from './paint-core';
import list from './paint/pictures.json';

interface Info { slug: string; name: string; level: number; pieces: number; paints: number; w: number; h: number; from: string }
const PICTURES: Info[] = list;
const LEVELS = ['Easy', 'Medium', 'Tricky', 'Hard', 'Expert'];
const EACH = PICTURES.length / LEVELS.length;
const files = (all: Record<string, string>) => Object.fromEntries(Object.entries(all).map(([path, url]) => [path.replace(/^.*\/|\.\w+$/g, ''), url]));
const SHAPES = files(import.meta.glob<string>('./paint/*.bin', { query: '?url', import: 'default', eager: true }));
const PHOTOS = files(import.meta.glob<string>('./paint/*.webp', { query: '?url', import: 'default', eager: true }));

const MOST_ZOOM = 6; // screen pixels to one step of the picture
const SMALLEST_NUMBER = 7;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TUNE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880];

// What has been painted, kept on this device
const saved = (info: Info) => {
  const was = store.get<{ n: number; b: string } | null>(`painted-planet:${info.slug}`, null);
  return was && was.n === info.pieces ? fromText(was.b, info.pieces) : new Uint8Array(info.pieces);
};
const count = (painted: Uint8Array) => painted.reduce((sum, v) => sum + v, 0);
const opened = new Map<string, Promise<Picture>>();
function open(info: Info) {
  let picture = opened.get(info.slug);
  if (!picture) {
    picture = fetch(SHAPES[info.slug]).then(async (r) => {
      if (!r.ok) throw new Error('missing');
      return unpack(new Uint8Array(await r.arrayBuffer()));
    });
    picture.catch(() => opened.delete(info.slug));
    if (opened.size > 11) opened.delete(opened.keys().next().value!); // don't fill up the device's memory
    opened.set(info.slug, picture);
  }
  return picture;
}

const LINE = '#8b90a8';
/** Thin lines round these pieces, wherever at least one side is still blank. */
function drawLines(c: CanvasRenderingContext2D, pic: Picture, painted: Uint8Array, width: number, only?: Iterable<number>) {
  const blank = (i: number) => i >= 0 && !painted[i];
  c.beginPath();
  for (const k of only ?? pic.borders.keys()) {
    const b = pic.borders[k];
    if (blank(b.a) || blank(b.b)) trace(c, b.line, false, true);
  }
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.strokeStyle = LINE;
  c.stroke();
}
/** One piece in its own paint. The outline closes the hairline gaps between neighbours. */
function drawPaint(c: CanvasRenderingContext2D, pic: Picture, p: Piece, width: number) {
  c.fillStyle = c.strokeStyle = pic.paints[p.paint];
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.fill(p.path, 'evenodd');
  c.stroke(p.path);
}
/** The whole picture so far. The canvas must already be scaled to it. */
function drawPicture(c: CanvasRenderingContext2D, pic: Picture, painted: Uint8Array, width: number, seen: (p: Piece) => boolean = () => true) {
  c.fillStyle = '#fff';
  c.fillRect(0, 0, pic.w, pic.h);
  const lines = new Set<number>();
  pic.pieces.forEach((p, i) => {
    if (!seen(p)) return;
    if (painted[i]) drawPaint(c, pic, p, width);
    else for (const k of p.borders) lines.add(k);
  });
  drawLines(c, pic, painted, width, lines);
}

export default function paintedPlanet(root: HTMLElement) {
  const howto = $('#howto');
  let leave = () => {};

  // ---------------------------------------------------------------- the gallery
  function gallery(level = store.get('painted-planet:tab', 0)) {
    leave();
    let here = true;
    leave = () => (here = false);
    const page = el('div', 'gallery');
    const tabs = el('div', 'shelf');
    const wall = el('div', 'wall');
    page.append(tabs, wall);
    root.replaceChildren(page);
    const totals = PICTURES.map((info) => count(saved(info)));
    const finished = PICTURES.map((info, i) => totals[i] === info.pieces);
    hud(`${finished.filter(Boolean).length} of ${PICTURES.length} painted`);
    howto.textContent = 'Pick a picture, then paint it by number. Every one is a real photo.';

    LEVELS.forEach((name, i) => {
      const b = el('button', '', name);
      const done = finished.slice(i * EACH, i * EACH + EACH).filter(Boolean).length;
      b.append(el('small', '', done === EACH ? '✓ all 10' : `${done} of ${EACH}`));
      b.addEventListener('click', () => show(i));
      tabs.append(b);
    });
    async function show(at: number) {
      level = at;
      store.set('painted-planet:tab', level);
      [...tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === level)));
      const started: [HTMLElement, Info][] = [];
      wall.replaceChildren(
        ...PICTURES.slice(level * EACH, level * EACH + EACH).map((info, k) => {
          const i = level * EACH + k;
          const part = totals[i] / info.pieces;
          const frame = el('button', finished[i] ? 'frame done' : 'frame');
          const window = el('span', 'window');
          const img = el('img');
          img.src = PHOTOS[info.slug];
          img.alt = '';
          img.draggable = false;
          window.append(img);
          const label = el('span', 'label');
          label.append(el('strong', '', info.name), el('small', '', finished[i] ? '✓ Painted' : totals[i] ? `${Math.max(1, Math.floor(part * 100))}% painted` : `${info.pieces} pieces`));
          frame.append(window, label);
          if (totals[i] && !finished[i]) started.push([window, info]);
          frame.addEventListener('click', () => studio(info));
          return frame;
        }),
      );
      wall.scrollTop = 0;
      // Pictures in progress show how far you've got
      for (const [window, info] of started) {
        const pic = await open(info).catch(() => null);
        if (!here || level !== at) return;
        if (!pic) continue;
        const canvas = el('canvas');
        const scale = 420 / Math.max(pic.w, pic.h);
        canvas.width = pic.w * scale;
        canvas.height = pic.h * scale;
        const c = canvas.getContext('2d')!;
        c.scale(scale, scale);
        drawPicture(c, pic, saved(info), 0.9);
        window.append(canvas);
        await new Promise((r) => setTimeout(r));
      }
    }
    void show(Math.min(Math.max(level, 0), LEVELS.length - 1));
  }

  // ---------------------------------------------------------------- painting
  async function studio(info: Info) {
    leave();
    let here = true;
    const stops: (() => void)[] = [];
    leave = () => {
      here = false;
      stops.forEach((stop) => stop());
    };
    const page = el('div', 'studio');
    const easel = el('div', 'easel');
    const canvas = el('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', `${info.name}, a picture to paint by number`);
    const ring = el('i', 'ring');
    ring.hidden = true;
    const zoom = el('div', 'zoom');
    const bench = el('div', 'bench');
    easel.append(canvas, ring, zoom);
    page.append(easel, bench);
    root.replaceChildren(page);
    hud('');
    howto.textContent = 'Getting the picture ready…';

    let pic: Picture;
    try {
      pic = await open(info);
      await document.fonts?.load('700 16px Grandstander').catch(() => {});
    } catch {
      if (!here) return;
      howto.textContent = 'That picture didn’t load. Check the internet and try again.';
      bench.append(tool('Pictures', () => gallery()));
      return;
    }
    if (!here) return;

    const c = canvas.getContext('2d')!;
    const probe = el('canvas').getContext('2d')!; // only for asking "is this point inside that piece?"
    const painted = saved(info);
    const left = pic.paints.map(() => 0);
    const all = pic.paints.map(() => 0);
    pic.pieces.forEach((p, i) => {
      all[p.paint]++;
      if (!painted[i]) left[p.paint]++;
    });
    let paint = left.findIndex((n) => n > 0);
    let spot = -1; // the piece the ring is on
    let streak = 0;
    let done = paint < 0;

    // The view: how big, and where the picture's corner is
    let w = 0;
    let h = 0;
    let ratio = 1;
    const view = { s: 1, x: 0, y: 0 };
    let dirty = true; // needs drawing again, sharp
    let moved = 0; // when the view last changed
    let flight: { from: typeof view; to: typeof view; at: number; ms: number } | null = null;
    const base = el('canvas'); // the whole picture at the size that fits the screen
    const shot = el('canvas'); // the last sharp drawing
    let shotView = { s: 1, x: 0, y: 0 };
    const splashes: { i: number; x: number; y: number; at: number; far: number }[] = [];

    const fit = () => {
      const s = Math.min((w - 16) / pic.w, (h - 16) / pic.h);
      return { s, x: (w - pic.w * s) / 2, y: (h - pic.h * s) / 2 };
    };
    const isFit = () => view.s <= fit().s * 1.02;
    function settle(v: typeof view) {
      const home = fit();
      v.s = Math.min(Math.max(v.s, home.s), Math.max(MOST_ZOOM, home.s));
      const keep = (at: number, size: number, room: number) => (size <= room ? (room - size) / 2 : Math.min(room * 0.3, Math.max(room * 0.7 - size, at)));
      v.x = keep(v.x, pic.w * v.s, w);
      v.y = keep(v.y, pic.h * v.s, h);
      if (v.s <= home.s * 1.001) Object.assign(v, home);
      return v;
    }
    function moveTo(to: typeof view, ms = 320) {
      settle(to);
      if (calm.matches || !ms) {
        slide(to);
        flight = null;
      } else flight = { from: { ...view }, to, at: performance.now(), ms };
    }
    /** Changes the view. While it's moving we stretch a copy of the last sharp drawing, which is quick even for a huge picture. */
    function slide(to: typeof view) {
      if (!moved) {
        shot.width = canvas.width;
        shot.height = canvas.height;
        shot.getContext('2d')!.drawImage(canvas, 0, 0);
        shotView = { ...view };
      }
      Object.assign(view, to);
      moved = performance.now();
    }
    function zoomAt(x: number, y: number, by: number, ms = 0) {
      const was = flight ? flight.to : view;
      const s = Math.min(Math.max(was.s * by, fit().s), Math.max(MOST_ZOOM, fit().s));
      const k = s / was.s;
      moveTo({ s, x: x - (x - was.x) * k, y: y - (y - was.y) * k }, ms);
    }

    // Small checks under the pieces to paint next, always the same size on screen
    const tile = el('canvas');
    let checks: CanvasPattern;
    function makeChecks() {
      const n = Math.round(4 * ratio);
      tile.width = tile.height = n * 2;
      const t = tile.getContext('2d')!;
      t.fillStyle = '#dfe4f2';
      t.fillRect(0, 0, n * 2, n * 2);
      t.fillStyle = '#b3bdd9';
      t.fillRect(0, 0, n, n);
      t.fillRect(n, n, n, n);
      checks = c.createPattern(tile, 'repeat')!;
    }

    const onScreen = (p: Piece) => p.box[2] * view.s + view.x > -2 && p.box[0] * view.s + view.x < w + 2 && p.box[3] * view.s + view.y > -2 && p.box[1] * view.s + view.y < h + 2;
    const numberSize = (p: Piece) => Math.min(26, p.r * view.s * (p.paint > 8 ? 1.05 : 1.3));
    function numbers(only: Iterable<number> = pic.pieces.keys()) {
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      let size = 0;
      for (const i of only) {
        const p = pic.pieces[i];
        if (painted[i] || !onScreen(p)) continue;
        const want = Math.floor(numberSize(p));
        if (want < SMALLEST_NUMBER) continue;
        if (want !== size) c.font = `700 ${(size = want)}px Grandstander, sans-serif`;
        c.fillStyle = p.paint === paint ? '#161c3d' : '#5b6180';
        c.fillText(String(p.paint + 1), p.x * view.s + view.x, p.y * view.s + view.y + want * 0.06);
      }
    }
    const zoomed = () => c.setTransform(ratio * view.s, 0, 0, ratio * view.s, ratio * view.x, ratio * view.y);
    const width = (scale = view.s) => Math.min(1.1, 0.3 + 0.4 * scale) / scale;
    function drawBase() {
      const { s } = fit();
      base.width = Math.ceil(pic.w * s * ratio);
      base.height = Math.ceil(pic.h * s * ratio);
      const b = base.getContext('2d')!;
      b.setTransform(s * ratio, 0, 0, s * ratio, 0, 0);
      drawPicture(b, pic, painted, width(s));
    }
    function clear() {
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.fillStyle = '#20343f';
      c.fillRect(0, 0, w, h);
    }
    const drawBaseOn = () => c.drawImage(base, 0, 0, base.width / (fit().s * ratio), base.height / (fit().s * ratio));
    function draw() {
      clear();
      zoomed();
      if (isFit()) drawBaseOn();
      else drawPicture(c, pic, painted, width(), onScreen);
      if (!done) {
        const next: number[] = [];
        pic.pieces.forEach((p, i) => wanted(i) && next.push(i));
        repaint(next, false);
        numbers();
      }
      place();
      moved = 0;
    }
    /** Redraws just these blank pieces, for when the chosen number changes. */
    function repaint(ids: number[], label = true) {
      const some = ids.filter((i) => onScreen(pic.pieces[i]));
      if (!some.length) return;
      zoomed();
      checks.setTransform(new DOMMatrix([1 / (ratio * view.s), 0, 0, 1 / (ratio * view.s), 0, 0]));
      const lines = new Set<number>();
      for (const i of some) {
        c.fillStyle = pic.pieces[i].paint === paint ? checks : '#fff';
        c.fill(pic.pieces[i].path, 'evenodd');
        for (const k of pic.pieces[i].borders) lines.add(k);
      }
      drawLines(c, pic, painted, width(), lines);
      if (label) numbers(some);
    }
    /** Quick and a little blurry, for while the picture is moving. */
    function drawMoving() {
      clear();
      zoomed();
      drawBaseOn();
      const k = view.s / shotView.s;
      c.setTransform(k, 0, 0, k, ratio * (view.x - shotView.x * k), ratio * (view.y - shotView.y * k));
      // Only the part of the copy that shows the picture, so its background doesn't cover anything
      const x0 = Math.max(0, shotView.x * ratio);
      const y0 = Math.max(0, shotView.y * ratio);
      const x1 = Math.min(shot.width, (shotView.x + pic.w * shotView.s) * ratio);
      const y1 = Math.min(shot.height, (shotView.y + pic.h * shotView.s) * ratio);
      if (x1 > x0 && y1 > y0) c.drawImage(shot, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      place();
    }
    function place() {
      if (spot >= 0) {
        const p = pic.pieces[spot];
        const size = Math.max(38, p.r * view.s * 2.8);
        ring.style.width = ring.style.height = `${size}px`;
        ring.style.transform = `translate(${p.x * view.s + view.x - size / 2}px, ${p.y * view.s + view.y - size / 2}px)`;
      }
      ring.hidden = spot < 0;
      if (photo) {
        photo.style.width = `${pic.w * view.s}px`;
        photo.style.height = `${pic.h * view.s}px`;
        photo.style.transform = `translate(${view.x}px, ${view.y}px)`;
      }
    }
    let photo: HTMLImageElement | undefined;

    function frame(now: number) {
      if (!here) return;
      if (flight) {
        const t = Math.min(1, Math.max(0, now - flight.at) / flight.ms);
        const e = 1 - (1 - t) ** 3;
        // Zoom by a steady ratio, keeping the same point still
        const s = flight.from.s * (flight.to.s / flight.from.s) ** e;
        const k = Math.abs(flight.to.s - flight.from.s) < 1e-6 ? e : (s - flight.from.s) / (flight.to.s - flight.from.s);
        slide({ s, x: flight.from.x + (flight.to.x - flight.from.x) * k, y: flight.from.y + (flight.to.y - flight.from.y) * k });
        if (t >= 1) {
          flight = null;
          dirty = true;
        }
      }
      if (w && (dirty || (moved && !flight && now - moved > 110))) {
        dirty = false;
        draw();
      } else if (w && moved) drawMoving();
      // Fresh paint spreads out from your finger
      for (let k = splashes.length - 1; k >= 0; k--) {
        const drop = splashes[k];
        const p = pic.pieces[drop.i];
        const t = calm.matches ? 1 : Math.min(1, Math.max(0, now - drop.at) / 260);
        zoomed();
        if (t < 1) {
          c.save();
          c.fillStyle = pic.paints[p.paint];
          c.clip(p.path, 'evenodd');
          c.beginPath();
          c.arc(drop.x, drop.y, drop.far * (0.15 + 0.85 * t), 0, 7);
          c.fill();
          c.restore();
        } else {
          drawPaint(c, pic, p, width());
          drawLines(c, pic, painted, width(), p.borders);
          splashes.splice(k, 1);
        }
      }
      requestAnimationFrame(frame);
    }

    const watch = new ResizeObserver(() => {
      const was = { w, h, home: w ? isFit() : true };
      ratio = Math.min(devicePixelRatio || 1, 2);
      w = easel.clientWidth;
      h = easel.clientHeight;
      if (!w || !h) return;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      makeChecks();
      flight = null;
      if (was.home) Object.assign(view, fit());
      else settle(Object.assign(view, { x: view.x + (w - was.w) / 2, y: view.y + (h - was.h) / 2 }));
      drawBase();
      draw();
      dirty = false;
    });
    watch.observe(easel);
    stops.push(() => watch.disconnect(), () => [canvas, base, shot].forEach((big) => (big.width = 0))); // hand the memory back

    // ------------------------------------------------ finding and painting pieces
    const wanted = (i: number) => i >= 0 && !painted[i] && pic.pieces[i].paint === paint;
    const inside = (p: Piece, x: number, y: number) => x >= p.box[0] && x <= p.box[2] && y >= p.box[1] && y <= p.box[3] && probe.isPointInPath(p.path, x, y, 'evenodd');
    const pieceAt = (sx: number, sy: number) => {
      const x = (sx - view.x) / view.s;
      const y = (sy - view.y) / view.s;
      return pic.pieces.findIndex((p) => inside(p, x, y));
    };
    /** Small pieces are hard to hit, so a near miss still counts. */
    function near(sx: number, sy: number, reach: number) {
      const at = pieceAt(sx, sy);
      if (wanted(at)) return at;
      for (let r = 4; r <= reach; r += 4) {
        for (let k = 0; k < 12; k++) {
          const i = pieceAt(sx + Math.cos((k * Math.PI) / 6) * r, sy + Math.sin((k * Math.PI) / 6) * r);
          if (wanted(i)) return i;
        }
      }
      return at;
    }
    let lastNote = 0;
    function fill(i: number, sx?: number, sy?: number) {
      const p = pic.pieces[i];
      const x = sx === undefined ? p.x : Math.min(p.box[2], Math.max(p.box[0], (sx - view.x) / view.s));
      const y = sy === undefined ? p.y : Math.min(p.box[3], Math.max(p.box[1], (sy - view.y) / view.s));
      const [x0, y0, x1, y1] = p.box;
      splashes.push({ i, x, y, at: performance.now(), far: Math.hypot(Math.max(x - x0, x1 - x), Math.max(y - y0, y1 - y)) });
      painted[i] = 1;
      const b = base.getContext('2d')!;
      drawPaint(b, pic, p, width(fit().s));
      drawLines(b, pic, painted, width(fit().s), p.borders);
      left[p.paint]--;
      if (spot === i) spot = -1;
      place();
      store.set(`painted-planet:${info.slug}`, { n: info.pieces, b: toText(painted) });
      const now = performance.now();
      if (left[p.paint]) {
        if (now - lastNote > 70) {
          play([TUNE[streak % TUNE.length]], 0.14, 'sine');
          lastNote = now;
          streak++;
        }
        showProgress();
        return;
      }
      // That number is finished: on to the next one
      streak = 0;
      const n = pic.paints.length;
      const next = [...Array(n).keys()].map((k) => (p.paint + 1 + k) % n).find((k) => left[k] > 0);
      if (next === undefined) return finish();
      play([523, 659, 784], 0.13);
      choose(next);
      say(`Number ${p.paint + 1} is finished. Now painting number ${next + 1}.`);
    }

    const chips = pic.paints.map((color, i) => {
      const b = el('button', pic.dark[i] ? 'paint dark' : 'paint', String(i + 1));
      b.style.setProperty('--c', color);
      b.addEventListener('click', () => {
        choose(i);
        canvas.focus({ preventScroll: true });
      });
      return b;
    });
    const tray = el('div', 'tray');
    tray.append(...chips);
    function showProgress() {
      const total = count(painted);
      hud(`${total === info.pieces ? 100 : Math.floor((total / info.pieces) * 100)}%`);
      chips.forEach((b, i) => {
        b.style.setProperty('--part', `${((all[i] - left[i]) / all[i]) * 360}deg`);
        b.classList.toggle('empty', !left[i]);
        b.setAttribute('aria-pressed', String(i === paint));
        b.setAttribute('aria-label', left[i] ? `Paint ${i + 1}, ${plural(left[i], 'piece')} left` : `Paint ${i + 1}, finished`);
      });
    }
    function choose(i: number) {
      const was = paint;
      paint = i;
      spot = -1;
      if (moved || !w) dirty = true;
      else {
        const change: number[] = [];
        pic.pieces.forEach((p, k) => !painted[k] && (p.paint === was || p.paint === i) && change.push(k));
        repaint(change);
      }
      place();
      showProgress();
      const chip = chips[i];
      const across = tray.scrollWidth > tray.clientWidth;
      tray.scrollTo({ left: across ? chip.offsetLeft - (tray.clientWidth - chip.offsetWidth) / 2 : 0, top: chip.offsetTop - (tray.clientHeight - chip.offsetHeight) / 2, behavior: calm.matches ? 'auto' : 'smooth' });
    }
    function wrong(i: number) {
      const number = pic.pieces[i].paint;
      const chip = chips[number];
      play([196], 0.12, 'sine');
      say(`That piece is number ${number + 1}. You are painting number ${paint + 1}.`);
      const tip = el('b', 'tip', `That’s ${[8, 11, 18].includes(number + 1) ? 'an' : 'a'} ${number + 1}`);
      const p = pic.pieces[i];
      tip.style.left = `${Math.min(w - 60, Math.max(60, p.x * view.s + view.x))}px`;
      tip.style.top = `${Math.min(h - 20, Math.max(50, p.y * view.s + view.y))}px`;
      easel.querySelector('.tip')?.remove();
      easel.append(tip);
      setTimeout(() => tip.remove(), 1100);
      chip.classList.remove('nudge');
      void chip.offsetWidth;
      chip.classList.add('nudge');
    }
    function tap(x: number, y: number) {
      if (done) return;
      const i = near(x, y, 16);
      if (wanted(i)) fill(i, x, y);
      else if (i >= 0 && !painted[i]) wrong(i);
    }

    /** Moves so a piece is on screen and big enough to read. */
    function lookAt(i: number) {
      const p = pic.pieces[i];
      spot = i;
      const s = Math.min(MOST_ZOOM, Math.max(view.s, 13 / (p.r * 1.05)));
      const x = p.x * view.s + view.x;
      const y = p.y * view.s + view.y;
      if (s > view.s * 1.01 || x < 50 || y < 50 || x > w - 80 || y > h - 50) moveTo({ s, x: w / 2 - p.x * s, y: h / 2 - p.y * s }, 420);
      else place();
      canvas.focus({ preventScroll: true });
    }
    const middle = () => ({ x: (w / 2 - view.x) / view.s, y: (h / 2 - view.y) / view.s });
    function nearest(from: { x: number; y: number }, skip = -1) {
      let best = -1;
      let gap = Infinity;
      pic.pieces.forEach((p, i) => {
        const d = Math.hypot(p.x - from.x, p.y - from.y);
        if (wanted(i) && i !== skip && d < gap) [best, gap] = [i, d];
      });
      return best;
    }
    function find() {
      const i = nearest(spot >= 0 ? pic.pieces[spot] : middle(), spot);
      if (i >= 0) lookAt(i);
      else if (spot >= 0) lookAt(spot);
    }

    // ------------------------------------------------ fingers, mouse and keys
    const fingers = new Map<number, { x: number; y: number }>();
    let doing: 'wait' | 'paint' | 'move' | 'pinch' | '' = '';
    let start = { x: 0, y: 0 };
    const pos = (e: PointerEvent | WheelEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const at = pos(e);
      fingers.set(e.pointerId, at);
      canvas.setPointerCapture(e.pointerId);
      flight = null;
      if (fingers.size > 1) {
        doing = 'pinch';
        return;
      }
      start = at;
      doing = 'wait';
      if (done) return;
      const i = pieceAt(at.x, at.y);
      if (wanted(i)) {
        doing = 'paint';
        fill(i, at.x, at.y);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const at = pos(e);
      if (doing === 'pinch') {
        const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
        if (other) {
          const by = Math.hypot(at.x - other.x, at.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y));
          const s = Math.min(Math.max(view.s * by, fit().s), Math.max(MOST_ZOOM, fit().s));
          const k = s / view.s;
          const from = { x: (was.x + other.x) / 2, y: (was.y + other.y) / 2 };
          const to = { x: (at.x + other.x) / 2, y: (at.y + other.y) / 2 };
          moveTo({ s, x: to.x - (from.x - view.x) * k, y: to.y - (from.y - view.y) * k }, 0);
        }
      } else if (doing === 'paint' && !done) {
        // Check along the way too, so a quick swipe doesn't skip pieces
        const steps = Math.max(1, Math.ceil(Math.hypot(at.x - was.x, at.y - was.y) / 6));
        for (let k = 1; k <= steps; k++) {
          const x = was.x + ((at.x - was.x) * k) / steps;
          const y = was.y + ((at.y - was.y) * k) / steps;
          const i = pieceAt(x, y);
          if (wanted(i)) {
            const number = paint;
            fill(i, x, y);
            if (paint !== number || done) {
              doing = ''; // that number is finished, so lift off before starting the next
              break;
            }
          }
        }
      } else if (doing === 'wait' && Math.hypot(at.x - start.x, at.y - start.y) > 8) doing = 'move';
      if (doing === 'move') moveTo({ s: view.s, x: view.x + at.x - was.x, y: view.y + at.y - was.y }, 0);
      fingers.set(e.pointerId, at);
    });
    for (const type of ['pointerup', 'pointercancel'] as const)
      canvas.addEventListener(type, (e) => {
        if (!fingers.delete(e.pointerId)) return;
        if (type === 'pointerup' && doing === 'wait' && !fingers.size) tap(start.x, start.y);
        doing = fingers.size === 1 ? 'move' : fingers.size ? 'pinch' : '';
      });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const at = pos(e);
        const turn = e.deltaY * (e.deltaMode ? 24 : 1);
        zoomAt(at.x, at.y, Math.exp(-Math.max(-150, Math.min(150, turn)) * (e.ctrlKey ? 0.012 : 0.0022)));
      },
      { passive: false },
    );

    keys = (key) => {
      if (done) return;
      const from = spot >= 0 ? pic.pieces[spot] : middle();
      if (key === 'go') {
        if (!wanted(spot)) return find();
        const p = pic.pieces[spot];
        fill(spot);
        if (!done) lookAt(nearest(p));
        return;
      }
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[key]!;
      let best = -1;
      let score = Infinity;
      pic.pieces.forEach((p, i) => {
        if (!wanted(i) || i === spot) return;
        const along = (p.x - from.x) * dx + (p.y - from.y) * dy;
        const off = Math.abs((p.x - from.x) * dy) + Math.abs((p.y - from.y) * dx);
        if (along > 0 && along + off * 2 < score) [best, score] = [i, along + off * 2];
      });
      if (best >= 0) lookAt(best);
      else if (spot < 0) find();
    };
    const more = (e: KeyboardEvent) => {
      if (popupOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '+' || e.key === '=') zoomAt(w / 2, h / 2, 1.6, 200);
      else if (e.key === '-' || e.key === '_') zoomAt(w / 2, h / 2, 1 / 1.6, 200);
      else if (e.key === '0') moveTo(fit());
      else if (e.key.toLowerCase() === 'n' && !done) {
        const n = left.length;
        const next = [...Array(n - 1).keys()].map((k) => (paint + 1 + k) % n).find((k) => left[k] > 0);
        if (next !== undefined) {
          choose(next);
          say(`Painting number ${next + 1}`);
        }
      }
    };
    addEventListener('keydown', more);
    stops.push(() => removeEventListener('keydown', more), () => (keys = () => {}));

    // ------------------------------------------------ buttons
    const round = (label: string, text: string, run: () => void) => {
      const b = el('button', '', text);
      b.setAttribute('aria-label', label);
      b.addEventListener('click', run);
      zoom.append(b);
    };
    round('Zoom in', '+', () => zoomAt(w / 2, h / 2, 1.8, 260));
    round('Zoom out', '−', () => zoomAt(w / 2, h / 2, 1 / 1.8, 260));
    round('See the whole picture', '⤢', () => moveTo(fit()));

    function painting() {
      howto.textContent = matchMedia('(pointer: coarse)').matches ? 'Pick a number, then tap its pieces. Pinch to zoom in and see the small ones.' : 'Pick a number, then click its pieces. Scroll to zoom in and see the small ones.';
      const tools = el('div', 'tools');
      tools.append(tool('Pictures', () => gallery()), tool('Find a piece', find));
      page.classList.remove('finished');
      bench.replaceChildren(tray, tools);
      choose(paint);
    }
    function finish() {
      done = true;
      spot = -1;
      doing = '';
      play([392, 523, 659, 784, 1047], 0.18);
      say(`You finished the picture: ${info.name}.`);
      hud('100%');
      drawBase();
      dirty = true;
      moveTo(fit(), 700);
      setTimeout(() => here && finished(true), calm.matches ? 0 : 750);
    }
    function finished(fresh: boolean) {
      page.classList.add('finished');
      hud('100%');
      howto.textContent = fresh ? 'You painted every piece!' : 'You’ve finished this one.';
      photo = el('img', 'photo');
      photo.alt = `The real photo: ${info.name}`;
      photo.src = PHOTOS[info.slug];
      photo.draggable = false;
      easel.insertBefore(photo, ring);
      place();
      const swap = tool('See the real photo', () => {
        const on = photo!.classList.toggle('on');
        swap.textContent = on ? 'See your painting' : 'See the real photo';
      });
      const at = PICTURES.indexOf(info);
      const next = [...PICTURES.slice(at + 1), ...PICTURES.slice(0, at)].find((other) => count(saved(other)) < other.pieces);
      const row = el('div', 'tools');
      const onward = next ? tool('Next picture', () => studio(next)) : tool(goHome.label, goHome.run);
      onward.className = 'big';
      row.append(onward, swap, tool('Pictures', () => gallery()), tool('Paint it again', again));
      bench.replaceChildren(el('h2', '', info.name), el('p', '', `Photo: ${info.from}`), row);
      if (fresh) onward.focus({ preventScroll: true });
      if (fresh && !calm.matches) confetti();
    }
    function again() {
      painted.fill(0);
      store.set(`painted-planet:${info.slug}`, { n: info.pieces, b: toText(painted) });
      studio(info);
    }
    function confetti() {
      const party = el('div', 'party');
      for (let i = 0; i < 48; i++) {
        const bit = el('i');
        bit.style.background = pic.paints[i % pic.paints.length];
        bit.style.left = `${(i * 37) % 100}%`;
        bit.style.animationDelay = `${((i * 53) % 60) / 100}s`;
        bit.style.setProperty('--sway', `${((i * 29) % 80) - 40}px`);
        party.append(bit);
      }
      easel.append(party);
      setTimeout(() => party.remove(), 3400);
    }

    if (done) finished(false);
    else painting();
    canvas.focus({ preventScroll: true });
    requestAnimationFrame(frame);
  }

  function tool(label: string, run: () => void) {
    const b = el('button', 'plain', label);
    b.addEventListener('click', run);
    return b;
  }
  let keys: (key: string) => void = () => {};
  onKeys((key) => keys(key));
  gallery();
}
