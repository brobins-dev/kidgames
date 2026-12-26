// The rules of Waterslide Whoosh and its 25 levels, with no drawing. scripts/check-slide-levels.ts plays every level to prove it can be done.

export const WORLDS = ['Sunny Lagoon', 'Jungle Falls', 'Sweet Shores', 'Frosty Flume', 'Starlight Slide'];
export const NAMES = [
  'First Splash', 'Duck Alley', 'Beach Ball Bounce', 'Lift Off', 'Two Tunnels',
  'Follow the Fish', 'Log Jam', 'Zigzag Vines', 'Bubble Bend', 'Jungle Rush',
  'Three Tunnels', 'Gumdrop Drop', 'Magnet Mile', 'Sprinkle Slalom', 'Sugar Rush',
  'Not That One!', 'Snowball Run', 'Penguin Parade', 'Ice Breaker', 'Avalanche Alley',
  'Remember Me', 'Moonbeam Dash', 'Crystal Canyon', 'Comet Chute', 'The Big Whoosh',
];
/** What's new, said once before the level starts. */
export const TIPS: Record<number, string> = {
  0: 'Swipe left or right to steer. Go into the tunnel with the green arrow.',
  1: 'Sometimes only one side is clear.',
  2: 'Watch which way the beach balls roll.',
  3: 'Slide over a ramp to jump right over everything.',
  5: 'The sign shows a picture. Find the tunnel with the same one.',
  8: 'A bubble saves you from one bump.',
  10: 'Three tunnels now! Only one matches the sign.',
  12: 'The magnet pulls in every shell.',
  15: 'A red line through a picture means: not that tunnel!',
  20: 'The sign comes early now. Remember the picture!',
};
export const PICTURES = ['fish', 'turtle', 'star', 'crab', 'whale', 'octopus'];

export const LANE = 0.8; // how far up the side of the slide the outer lanes are, in radians
export const TUNNEL = 1.9; // seconds spent in a tunnel
const SPEED_UP = 0.12; // how much faster the end of a level is than the start
const AIR = 0.95; // seconds in the air after a ramp
const HIGH = 1.9;

export interface Block { kind: 'block'; s: number; lane: number; from: number; near: number; look: number }
export interface Item { kind: 'shell' | 'ramp' | 'bubble' | 'magnet'; s: number; lane: number; y: number }
export type Thing = Block | Item;
export interface Fork {
  s: number;
  sign: number; // where the sign is
  ways: number[]; // which lanes have a tunnel
  right: number; // the lane of the correct one
  clue: 'arrow' | 'same' | 'not';
  shown: number; // the picture on the sign
  pictures: Record<number, number>; // the picture over each tunnel
  easy: boolean; // green arrow and red crosses over the tunnels as well
  early: boolean; // the sign comes long before the tunnels
}
export interface Level { n: number; world: number; length: number; speed: number; things: Thing[]; forks: Fork[]; shells: number; route: [number, number][]; seed: number }

export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const speedAt = (l: { speed: number; length: number }, s: number) => l.speed * (1 + (SPEED_UP * Math.min(Math.max(s, 0), l.length)) / l.length);

export function makeLevel(n: number): Level {
  const seed = 4200 + n * 131;
  const r = random(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  const world = Math.floor(n / 5);
  const last = n % 5 === 4;
  const hard = n / 24;
  const speed = 13 + 9.5 * hard ** 0.9;
  const time = 40 + 20 * hard + (last ? 5 : 0);
  const gap = 1.5 - 0.72 * hard ** 0.75;
  const length = (SPEED_UP * speed * time) / Math.log(1 + SPEED_UP);
  const at = (t: number) => (length / SPEED_UP) * (Math.exp((SPEED_UP * speed * t) / length) - 1);

  // Where the slide splits
  const forkCount = [1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 2, 2, 2, 3, 3, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4][n];
  const forks: (Fork & { t: number; clear: number; signT: number })[] = [];
  let before = 9;
  for (let i = 0; i < forkCount; i++) {
    const t = 3 + ((i + 0.72) * (time - 4)) / forkCount;
    const ways = n >= 10 && (n === 10 || r() < 0.75) ? [-1, 0, 1] : [-1, 1];
    let right = pick(ways);
    if (right === before) right = pick(ways); // usually a change from last time
    before = right;
    const clue = n < 5 ? 'arrow' : n >= 15 && (n === 15 || r() < 0.45) ? 'not' : 'same';
    // Shuffled by hand, so every browser makes exactly the same level
    const deck = PICTURES.map((_, k) => k);
    for (let k = deck.length - 1; k > 0; k--) {
      const j = Math.floor(r() * (k + 1));
      [deck[k], deck[j]] = [deck[j], deck[k]];
    }
    const pictures: Record<number, number> = {};
    ways.forEach((w, k) => (pictures[w] = deck[k]));
    // "Not that one": every tunnel but the right one has the crossed-out picture
    const shown = clue === 'not' ? deck[3] : pictures[right];
    if (clue === 'not') for (const w of ways) if (w !== right) pictures[w] = shown;
    const early = n >= 20 && (n === 20 || r() < 0.6);
    const clear = 2.5 - 0.5 * hard;
    const signT = t - clear - (early ? 3.4 : 0.1);
    forks.push({ s: at(t), t, clear, signT, sign: at(signT), ways, right, clue, shown, pictures, easy: n < 3, early });
  }

  const things: Thing[] = [];
  const route: [number, number][] = [[0, 0]];
  let lane = 0;
  let free = 1.6; // when she's past the last thing, and can move
  let next = 0;
  const go = (t: number, to: number) => {
    if (to !== lane) route.push([at(t), to]);
    lane = to;
  };
  const shells = (from: number, to: number, y = 0) => {
    const each = Math.min(0.17, 2.7 / speed);
    for (let t = from; t <= to + 1e-6; t += each) things.push({ kind: 'shell', s: at(t), lane, y });
  };
  const block = (t: number, on: number, from = on, near = 9) => things.push({ kind: 'block', s: at(t), lane: on, from, near, look: Math.floor(r() * 3) });
  const others = () => [-1, 0, 1].filter((l) => l !== lane);
  const step = (far: boolean) => pick([-1, 0, 1].filter((l) => l !== lane && (far || Math.abs(l - lane) === 1)));

  const canMove = n >= 2;
  const canLeap = n >= 3;
  const treats: { kind: 'bubble' | 'magnet'; t: number }[] = [];
  if (n >= 8) treats.push({ kind: 'bubble', t: time * (n % 2 ? 0.3 : 0.6) });
  if (n >= 12) treats.push({ kind: 'magnet', t: time * (n % 2 ? 0.62 : 0.28) });

  /** One row to get past: get into a clear lane, then blocks in the others. */
  function row(t: number, kind: 'one' | 'two' | 'roll' | 'leap') {
    const room = t - free;
    if (kind === 'one' && r() < 0.45) {
      // Something straight ahead, so there's a reason to move
      const was = lane;
      go(free + 0.05, step(room > 1.1));
      block(t, was);
    } else {
      if (r() < 0.8) go(free + 0.05, step(room > 1.1));
      if (kind === 'two') others().forEach((l) => block(t, l));
      else if (kind === 'one') block(t, pick(others()));
      else if (kind === 'roll') {
        const to = pick(others());
        const from = pick([-1, 0, 1].filter((l) => l !== to));
        block(t, to, from, Math.max(9, speed * (0.95 - 0.4 * hard)));
        if (n > 12 && r() < 0.4) others().filter((l) => l !== to).forEach((l) => block(t, l));
      }
    }
    const lead = free + 0.34;
    if (kind === 'leap') {
      shells(lead, t - 0.3);
      things.push({ kind: 'ramp', s: at(t), lane, y: 0 });
      for (const x of [0.2, 0.35, 0.5, 0.65, 0.8]) things.push({ kind: 'shell', s: at(t + AIR * x), lane, y: 4 * HIGH * x * (1 - x) });
      for (const l of [-1, 0, 1]) block(t + AIR * 0.5, l);
      free = t + AIR + 0.1;
      return;
    }
    const treat = treats[0];
    if (treat && t > treat.t && t - 0.35 > lead) {
      treats.shift();
      things.push({ kind: treat.kind, s: at((lead + t) / 2), lane, y: 0 });
    } else if (r() < 0.85) shells(lead, t - 0.1);
    free = t + 0.1;
  }

  let t = 3.1;
  while (true) {
    const f = forks[next];
    const stop = f ? f.t - f.clear : time - 1.7;
    if (t > stop) {
      if (!f) break;
      go(f.t - Math.min(1.5, f.clear * 0.7), f.right);
      // Out of the tunnel's middle, with shells to weave through on the way
      lane = 0;
      route.push([f.s, 0]);
      free = f.t + 0.25;
      shells(f.t + 0.35, f.t + 0.8);
      go(f.t + 0.85, pick([-1, 1]));
      shells(f.t + 1.1, f.t + 1.6);
      free = f.t + TUNNEL - 0.2;
      t = free + Math.max(1.15, gap);
      next++;
      continue;
    }
    const x = r();
    if (canLeap && x < (n === 3 ? 0.4 : 0.17) && t + 1.1 < stop) {
      row(t, 'leap');
      t = free + gap;
    } else if (n >= 7 && x < 0.42 && t + gap * 2 < stop) {
      // Zigzag: one clear lane after another
      const rows = 3 + Math.floor(r() * (1 + hard * 2));
      for (let k = 0; k < rows && t < stop; k++, t += gap * 0.92) row(t, 'two');
      t += gap * 0.25;
    } else {
      row(t, canMove && x > (n === 2 || n === 16 || n === 17 ? 0.5 : 0.76) ? 'roll' : n >= 1 && r() < 0.3 + hard * 0.5 ? 'two' : 'one');
      t += gap * (0.95 + r() * 0.3);
    }
  }
  shells(free + 0.2, time - 0.5);
  things.sort((a, b) => a.s - b.s);
  return { n, world, length, speed, things, forks, shells: things.filter((x) => x.kind === 'shell').length, route, seed };
}

/** Where a block is across the slide when she's this far from it. Rolling ones stop in their final lane while there's still time to see it. */
export function laneOf(b: Block, distance: number) {
  if (b.from === b.lane) return b.lane;
  const x = Math.min(1, Math.max(0, (distance - b.near) / 34));
  return b.lane + (b.from - b.lane) * x * x * (3 - 2 * x);
}

export type Happening =
  | { what: 'shell' | 'bubble' | 'magnet' | 'ramp' | 'bump' | 'pop'; thing: Thing }
  | { what: 'sign' | 'right' | 'wrong' | 'missed' | 'enter' | 'leave'; fork: Fork; way: number }
  | { what: 'land' | 'end' | 'out' };

/** One go at a level. */
export class Ride {
  s = 0;
  lane = 0; // where she's steering to
  u = 0; // where she is, from -1 on the left to 1 on the right
  y = 0;
  air = 0; // how far through a jump, 0 when not jumping
  hearts = 3;
  bumps = 0;
  shells = 0;
  bubble = false;
  magnet = 0;
  safe = 0; // seconds left of not being bumped again
  pace = 1; // slows down after a bump
  over = false;
  fork = 0; // the next one
  way = 0;
  inside: Fork | null = null;
  gone = new Set<Thing>();
  private first = 0;
  private signed = -1;
  private locked = false;
  level: Level;
  constructor(level: Level) {
    this.level = level;
  }

  get speed() {
    return speedAt(this.level, this.s) * this.pace;
  }
  steer(by: number) {
    if (this.over || this.locked) return false;
    const to = Math.min(1, Math.max(-1, this.lane + by));
    if (to === this.lane) return false;
    this.lane = to;
    return true;
  }
  private hurt() {
    this.hearts--;
    this.bumps++;
    this.pace = 0.6;
    this.safe = 1.7;
  }
  step(dt: number, tell: (h: Happening) => void) {
    if (this.over) return;
    const { level } = this;
    this.pace = Math.min(1, this.pace + dt * 0.45);
    this.safe = Math.max(0, this.safe - dt);
    this.magnet = Math.max(0, this.magnet - dt);
    const v = this.speed;
    this.s += v * dt;
    // Quick, and gone in a blink: one lane takes about a sixth of a second
    const gap = this.lane - this.u;
    this.u += Math.sign(gap) * Math.min(Math.abs(gap), dt * (3.2 + Math.abs(gap) * 7));
    if (this.air) {
      this.air += dt / AIR;
      this.y = 4 * HIGH * this.air * (1 - this.air);
      if (this.air >= 1) {
        this.air = this.y = 0;
        tell({ what: 'land' });
      }
    }

    const f = level.forks[this.fork];
    if (f) {
      if (this.signed < this.fork && this.s > f.sign - v * 1.5) {
        this.signed = this.fork;
        tell({ what: 'sign', fork: f, way: 0 });
      }
      if (!this.locked && this.s > f.s - v * 0.2) {
        this.locked = true;
        this.way = this.lane;
        if (!f.ways.includes(this.lane)) {
          this.way = this.lane = f.right;
          this.hurt();
          tell({ what: 'missed', fork: f, way: this.way });
        } else if (this.lane !== f.right) {
          this.hurt();
          tell({ what: 'wrong', fork: f, way: this.way });
        } else tell({ what: 'right', fork: f, way: this.way });
      }
      if (this.s >= f.s) {
        this.locked = false;
        this.lane = this.u = 0;
        this.inside = f;
        this.fork++;
        tell({ what: 'enter', fork: f, way: this.way });
      }
    }
    if (this.inside && this.s > this.inside.s + v * TUNNEL) {
      const fork = this.inside;
      this.inside = null;
      tell({ what: 'leave', fork, way: this.way });
    }

    const things = level.things;
    while (this.first < things.length && things[this.first].s < this.s - 3) this.first++;
    for (let i = this.first; i < things.length; i++) {
      const thing = things[i];
      const ahead = thing.s - this.s;
      if (ahead > (this.magnet ? 9 : 1.2)) break;
      if (this.gone.has(thing)) continue;
      if (thing.kind === 'shell' && this.magnet) {
        this.gone.add(thing);
        this.shells++;
        tell({ what: 'shell', thing });
        continue;
      }
      if (ahead > 1.2) continue;
      const side = Math.abs((thing.kind === 'block' ? laneOf(thing, ahead) : thing.lane) - this.u);
      if (thing.kind === 'block') {
        if (ahead > 0.9 || ahead < -0.5 || side > 0.52 || this.y > 0.85 || this.safe) continue;
        this.gone.add(thing);
        if (this.bubble) {
          this.bubble = false;
          this.safe = 1.2;
          tell({ what: 'pop', thing });
        } else {
          this.hurt();
          tell({ what: 'bump', thing });
        }
      } else if (thing.kind === 'ramp') {
        if (ahead > 0 || ahead < -1.5 || side > 0.55 || this.air) continue;
        this.gone.add(thing);
        this.air = 1e-6;
        tell({ what: 'ramp', thing });
      } else {
        if (Math.abs(ahead) > 1.2 || side > 0.62 || Math.abs(this.y - thing.y) > 1) continue;
        this.gone.add(thing);
        if (thing.kind === 'shell') this.shells++;
        else if (thing.kind === 'bubble') this.bubble = true;
        else this.magnet = 6;
        tell({ what: thing.kind, thing });
      }
    }
    if (this.hearts <= 0) {
      this.over = true;
      tell({ what: 'out' });
    } else if (this.s >= level.length) {
      this.over = true;
      tell({ what: 'end' });
    }
  }
  get needed() {
    return Math.ceil(this.level.shells * 0.8);
  }
  get stars() {
    return 1 + Number(!this.bumps) + Number(this.shells >= this.needed);
  }
}
