// Lays out one level of Waterslide Whoosh in 3D: the bends, the slide, its tunnels, and the land around it.
import { LANE, random, speedAt, TUNNEL, type Level } from './slide-core';
import { add, clamp, cross, ease, lerp3, Mesh, mix, rgb, unit, type Part, type V3 } from './slide-gl';
import { PLACES } from './slide-models';

const { sin, cos } = Math;
const BEFORE = 260;
const AFTER = 400;
const WIDE = 1.75; // from one lane to the next
export const ROUND = WIDE / sin(LANE); // the slide is part of a circle this big
const DEEP = ROUND * (1 - cos(LANE));
const DROP = 9; // from the slide to the ground
export const POOL = 15; // from the end of the slide to the middle of the pool

export interface Prop { name: string; s: number; at: V3; turn: number; size: number }
export interface Spot { at: V3; right: V3; up: V3; back: V3 }

/** Smooth random hills: the same place always gets the same height, from 0 to 1. */
function hills(seed: number) {
  const pin = (x: number, z: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ seed;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (x: number, z: number, size: number) => {
    const [fx, fz] = [x / size, z / size];
    const [ix, iz] = [Math.floor(fx), Math.floor(fz)];
    const [tx, tz] = [ease(0, 1, fx - ix), ease(0, 1, fz - iz)];
    return mix(mix(pin(ix, iz), pin(ix + 1, iz), tx), mix(pin(ix, iz + 1), pin(ix + 1, iz + 1), tx), tz);
  };
}

export class Track {
  level: Level;
  props: Prop[] = [];
  slide = new Mesh();
  roof = new Mesh();
  glass = new Mesh();
  land = new Mesh();
  posts = new Mesh();
  /** Where in the piles each metre is, so only the part in view gets drawn. */
  slideRing = 0;
  slideFrom = -2;
  landRow = 0;
  roofs: (Part & { s: number; end: number })[] = [];
  tubes: (Part & { s: number; end: number })[] = [];
  postParts: (Part & { s: number })[] = [];
  pool: Part = { from: 0, count: 0 };
  private p: V3[] = [];
  private r: V3[] = [];
  private u: V3[] = [];
  private b: V3[] = [];

  constructor(level: Level) {
    this.level = level;
    const { length } = level;
    const r = random(level.seed + 7);
    const place = PLACES[level.world];
    const bendy = 0.36 + 0.4 * (level.n / 24);
    const [a, b, c] = [r() * 6, r() * 6, r() * 6];
    /** Straight at the top, at the bottom, and where the slide splits. */
    const straight = (s: number) => {
      let k = ease(8, 45, s) * (1 - ease(length - 60, length - 12, s));
      for (const f of level.forks) k *= 1 - ease(f.s - 90, f.s - 48, s) * (1 - ease(f.s + 12, f.s + 45, s));
      return k;
    };
    const yaw = (s: number) => bendy * straight(s) * (0.65 * sin(s / 28 + a) + 0.35 * sin(s / 14.5 + b));
    const pitch = (s: number) => -(0.1 + 0.035 * sin(s / 22 + c)) * ease(0, 20, s) * (1 - ease(length - 16, length + 2, s));
    let at: V3 = [0, 0, BEFORE];
    for (let i = 0; i <= BEFORE + length + AFTER; i++) {
      const s = i - BEFORE;
      const [y, p] = [yaw(s), pitch(s)];
      const ahead: V3 = [sin(y) * cos(p), sin(p), -cos(y) * cos(p)];
      const level0 = unit(cross(ahead, [0, 1, 0]));
      const up0 = cross(level0, ahead);
      const lean = clamp((yaw(s + 1) - yaw(s - 1)) * 4, -0.32, 0.32);
      const up = unit(add(up0, level0, lean));
      this.p.push(at);
      this.u.push(up);
      this.r.push(cross(ahead, up));
      this.b.push([-ahead[0], -ahead[1], -ahead[2]]);
      at = add(at, ahead);
    }
    this.buildSlide(place);
    this.buildLand(place, r);
  }

  /** The slide's middle at s metres along, and which way it faces. */
  frame(s: number): Spot {
    const f = clamp(s + BEFORE, 0, this.p.length - 1.001);
    const i = Math.floor(f);
    const t = f - i;
    return { at: lerp3(this.p[i], this.p[i + 1], t), right: lerp3(this.r[i], this.r[i + 1], t), up: lerp3(this.u[i], this.u[i + 1], t), back: lerp3(this.b[i], this.b[i + 1], t) };
  }
  /** The slide opens out before it splits, so the tunnels fit side by side. */
  shape(s: number) {
    let wide = 0;
    for (const f of this.level.forks) if (s <= f.s) wide = Math.max(wide, ease(f.s - 34, f.s - 5, s));
    return { w: mix(WIDE, 3.35, wide), h: mix(DEEP, 0.5, wide) };
  }
  /** A spot on the slide: s metres along, u lanes across, and `lift` above the surface. */
  spot(s: number, u: number, lift = 0): Spot {
    const { at, right, up, back } = this.frame(s);
    const { w, h } = this.shape(s);
    const a = u * LANE;
    const across = (w * cos(a)) / sin(LANE);
    const rise = (h * sin(a)) / (1 - cos(LANE));
    const side = unit(add([right[0] * across, right[1] * across, right[2] * across], up, rise));
    const top = unit(add([up[0] * across, up[1] * across, up[2] * across], right, -rise));
    return { at: add(add(add(at, right, (w * sin(a)) / sin(LANE)), up, (h * (1 - cos(a))) / (1 - cos(LANE))), top, lift), right: side, up: top, back };
  }
  /** How long the tunnel after each split is. */
  tunnel(i: number) {
    const f = this.level.forks[i];
    return f.s + speedAt(this.level, f.s) * TUNNEL;
  }

  /** Closes the slide over the top, all the way from one place to another. */
  private cover(m: Mesh, from: number, end: number, colour: (s: number) => V3) {
    const start = m.index.length;
    const steps = Math.ceil(end - from);
    const first = m.data.length / 12;
    for (let i = 0; i <= steps; i++) {
      const s = Math.min(end, from + i);
      const { at, right, up } = this.frame(s);
      const c = colour(s);
      for (let j = 0; j <= 16; j++) {
        const a = mix(1.3, 2 * Math.PI - 1.3, j / 16);
        const n: V3 = [-sin(a) * right[0] + cos(a) * up[0], -sin(a) * right[1] + cos(a) * up[1], -sin(a) * right[2] + cos(a) * up[2]];
        m.data.push(...add(add(at, up, ROUND), n, -ROUND), ...n, a, s, ...c, 0.2);
        if (i && j) {
          const k = first + i * 17 + j;
          m.index.push(k - 18, k - 17, k - 1, k - 17, k, k - 1);
        }
      }
    }
    return { s: from, end, from: start, count: m.index.length - start };
  }

  private buildSlide(place: (typeof PLACES)[number]) {
    const { level, slide, roof } = this;
    const across = 18;
    const EDGE = 1.7;
    const row = across + 7; // 19 across the slide, 3 for each rim
    const rim = rgb(place.rim);
    const colours = place.slide.map(rgb);
    const put = (m: Mesh, at: V3, n: V3, u: number, s: number, c: V3) => m.data.push(...at, ...n, u, s, ...c, 0.2);
    const rows = Math.ceil(level.length + 3 - this.slideFrom);
    const ring = (s: number) => {
      const c = colours[Math.floor((s + 1200) / 12) % 2];
      const lip = (k: number) => {
        const { at, right, up } = this.spot(s, EDGE * k);
        const out: V3 = [right[0] * k, right[1] * k, right[2] * k];
        const lips: [number, number, V3][] = [[0.02, 0.06, unit(add(out, up, 0.6))], [0.12, -0.05, out], [0.0, -0.2, unit(add([0, 0, 0], up, -1))]];
        for (const [a, b, n] of k < 0 ? lips.reverse() : lips) put(slide, add(add(at, out, a), up, b), n, 1.9 * k, s, rim);
      };
      lip(-1);
      for (let i = 0; i <= across; i++) {
        const u = ((i / across) * 2 - 1) * EDGE;
        const { at, up } = this.spot(s, u);
        put(slide, at, up, u, s, c);
      }
      lip(1);
    };
    // Where the slide splits, it jumps straight from wide to narrow, so there are two rings in the same place
    const list: number[] = [];
    for (let i = 0; i <= rows; i++) list.push(this.slideFrom + i);
    for (const f of level.forks) list[Math.round(f.s) - this.slideFrom] = f.s;
    list.forEach((s, i) => {
      ring(s);
      if (!i) return;
      const k = (i - 1) * row;
      for (let j = 0; j < row - 1; j++) slide.index.push(k + j, k + j + 1, k + j + row, k + j + 1, k + j + row + 1, k + j + row);
    });
    this.slideRing = (row - 1) * 6;

    level.forks.forEach((f, n) => {
      this.roofs.push(this.cover(roof, f.s + 0.02, this.tunnel(n), () => rgb(place.tunnel)));
    });
    // Clear tubes, tinted a new colour every few metres
    const tints = place.confetti.map(rgb);
    for (const t of level.tubes) this.tubes.push(this.cover(this.glass, t.s, t.end, (s) => {
      const k = Math.max(0, (s - t.s) / 9);
      return lerp3(tints[Math.floor(k) % tints.length], tints[(Math.floor(k) + 1) % tints.length], ease(0.6, 1, k % 1));
    }));
  }

  private buildLand(place: (typeof PLACES)[number], r: () => number) {
    const { level, land } = this;
    const { length } = level;
    const noise = hills(level.seed);
    const floor = (s: number) => this.frame(Math.max(s, 0)).at[1] - mix(DROP, 1.25, ease(length - 90, length - 6, s));
    const near = (s: number, d: number) => (s > length - 4 && s < length + 34 ? ease(15, 26, Math.abs(d)) : 1);
    if (place.land) {
      const out = [6, 11, 17, 24, 32, 42, 54, 70, 92, 122, 170, 260, 460];
      const columns = [...out.map((d) => -d).reverse(), 0, ...out];
      const n = columns.length;
      const STEP = 6;
      const rows = Math.floor((BEFORE - 6 + length + AFTER - 60) / STEP);
      for (let i = 0; i <= rows; i++) {
        const s = i * STEP - BEFORE + 4;
        const { at } = this.frame(s);
        const y = floor(s);
        for (const d of columns) {
          const spot = place.land(noise, at[0] + d, at[2], Math.abs(d));
          land.data.push(at[0] + d, y + spot.h * near(s, d), at[2], 0, 1, 0, spot.wet, 0, ...spot.paint, 0.1);
          }
      }
      const y = (i: number, j: number) => land.data[(clamp(i, 0, rows) * n + clamp(j, 0, n - 1)) * 12 + 1];
      for (let i = 0; i <= rows; i++) for (let j = 0; j < n; j++) {
        const [a, b] = [Math.max(0, j - 1), Math.min(n - 1, j + 1)];
        const normal = unit([-(y(i, b) - y(i, a)) / (columns[b] - columns[a]), 1, (y(i + 1, j) - y(i - 1, j)) / (2 * STEP)]);
        normal.forEach((v, k) => (land.data[(i * n + j) * 12 + 3 + k] = v));
        if (i < rows && j < n - 1) {
          const k = i * n + j;
          land.index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n);
        }
      }
      this.landRow = (n - 1) * 6;
    }
    // The pool at the bottom
    const from = land.index.length;
    const first = land.data.length / 12;
    const { at } = this.frame(length + POOL);
    const blue = rgb(place.water);
    land.data.push(at[0], at[1] - 0.45, at[2], 0, 1, 0, 1, 0, ...blue, 0.1);
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * 2 * Math.PI;
      land.data.push(at[0] + 13 * sin(a), at[1] - 0.45, at[2] + 13 * cos(a), 0, 1, 0, 0.62, 0, ...blue, 0.1);
      if (i) land.index.push(first, first + i, first + i + 1);
    }
    this.pool = { from, count: land.index.length - from };

    // Legs to hold it all up
    if (place.land)
      for (let s = 14; s < length - 20; s += 22) {
        const { at } = this.frame(s);
        const from = this.posts.index.length;
        this.posts.rod([[at[0], at[1] - 0.25, at[2]], [at[0], floor(s) - 1, at[2]]], 0.24, place.post, 0.2, 8, 2);
        this.posts.brick(at[0], at[1] - 0.3, at[2], 2.6, 0.3, 0.5, place.post, 0.2);
        this.postParts.push({ s, from, count: this.posts.index.length - from });
      }

    // Trees, sweets, planets and so on
    for (let s = -20; s < length + 150; s += 3.2) {
      const kind = place.props[Math.floor(r() * place.props.length)];
      const d = (kind.far[0] + (kind.far[1] - kind.far[0]) * r() ** 1.6) * (r() < 0.5 ? -1 : 1);
      const size = mix(kind.size[0], kind.size[1], r());
      const turn = r() * 6.3;
      const { at } = this.frame(s);
      if (s > length - 6 && s < length + 36 && Math.abs(d) < 22) continue;
      if (level.forks.some((f) => Math.abs(s - f.s) < 6) && Math.abs(d) < 12) continue;
      if (!place.land) {
        const high = kind.name === 'lamp' ? mix(-3, 5, r()) : mix(-16, 9, r());
        this.props.push({ name: kind.name, s, turn, size, at: [at[0] + d + Math.sign(d) * size * 2, at[1] + high, at[2]] });
        continue;
      }
      const spot = place.land(noise, at[0] + d, at[2], Math.abs(d));
      if (kind.sea ? spot.wet < 0.85 : spot.wet > 0.35) continue;
      this.props.push({ name: kind.name, s, turn, size, at: [at[0] + d, floor(s) + spot.h * near(s, d) - (kind.sea ? 0.25 : 0), at[2]] });
    }
  }
}
