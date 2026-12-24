// The rules of Puddle Hopper's ponds, shared by the game and by
// scripts/check-hopper-ponds.ts.
export const WORLD = 600; // pond width, in our own units
export const REACH = 160; // how far sideways the frog can hop
export const POND = 10; // rows per pond; every tenth row is an island
export const HOP_TIME = 0.2;

export interface Pad {
  base: number;
  r: number;
  turn: number;
  /** Starts to sink the moment the frog lands. */
  sinker: boolean;
  touched: boolean;
  fly: boolean;
  flower: boolean;
  /** Seconds spent sinking so far. */
  age: number;
  /** How far the pad is still bouncing from a landing. */
  dip: number;
}
export interface Row { island: boolean; pads: Pad[]; sway: number; speed: number; phase: number; lasts: number; sinkerLasts: number }

export function makeRow(i: number, before?: Row, random = Math.random): Row {
  const pond = Math.floor(i / POND);
  if (i % POND === 0) return { island: true, pads: [], sway: 0, speed: 0, phase: 0, lasts: Infinity, sinkerLasts: Infinity };
  // A row with sinkers in it is always followed by three pads, so there is always a way off.
  const three = pond === 0 || before!.pads.some((p) => p.sinker) || random() < 0.55 - pond * 0.06;
  const bases = three ? [110, 300, 490] : [180, 420];
  const r = Math.max(40, 55 - pond * 3);
  const sway = Math.min(three ? 56 : 108, 30 + pond * 12 + random() * 20);
  // Never every pad in a row: there is always a safe one to pick.
  const sinkers = i < 3 || random() > Math.min(0.85, 0.4 + pond * 0.07) ? 0 : three && pond > 1 && random() < Math.min(0.75, 0.2 + pond * 0.08) ? 2 : 1;
  const order = bases.map((_, k) => k).sort(() => random() - 0.5);
  return {
    island: false,
    pads: bases.map((base, k) => ({
      base, r, turn: 0.3 + Math.floor(random() * 8) * (Math.PI / 4), sinker: order.indexOf(k) < sinkers, touched: false, fly: random() < 0.16, flower: random() < 0.3, age: 0, dip: 0,
    })),
    sway,
    speed: Math.min(165, 36 + pond * 20 + (i % POND) * 2) / sway,
    phase: random() * 7,
    lasts: pond === 0 ? Infinity : Math.max(0.9, 5 - pond * 0.5),
    sinkerLasts: Math.max(0.42, 1.05 - pond * 0.07),
  };
}

export const padX = (row: Row, pad: Pad, time: number) => pad.base + row.sway * Math.sin(time * row.speed + row.phase);

/** How far under the pad is: 0 floating, 1 gone. Ordinary pads only show it once a third of their time is up. */
export const sunk = (row: Row, pad: Pad) => (pad.sinker ? pad.age / row.sinkerLasts : Math.max(0, pad.age / row.lasts - 0.35) / 0.65);

/** The pad a press means, out of those the frog can reach. */
export function choose(row: Row, time: number, from: number, at: number, slack: number) {
  let found: Pad | null = null;
  let near = Infinity;
  for (const pad of row.pads) {
    const x = padX(row, pad, time);
    const gap = Math.abs(x - at);
    if (Math.abs(x - from) <= REACH && gap < pad.r + slack && gap < near) [found, near] = [pad, gap];
  }
  return found;
}
