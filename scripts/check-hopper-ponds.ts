// Checks that Puddle Hopper is always fair, and how far different players get:
//   node scripts/check-hopper-ponds.ts
import { choose, HOP_TIME, makeRow, padX, POND, REACH, type Pad, type Row } from '../src/games/hopper-core.ts';
import { randomFrom } from './random.ts';

const random = randomFrom(7).rand;
let bad = 0;

// From a sinker there must always be a pad (or the island) in reach, at any moment.
let sinkers = 0;
let rowsSeen = 0;
for (let game = 0; game < 300; game++) {
  let before: Row | undefined;
  for (let i = 0; i < 80; i++) {
    const row: Row = makeRow(i, before, random);
    if (!row.island) {
      rowsSeen++;
      if (row.pads.every((p) => p.sinker)) bad++;
    }
    for (const p of before?.pads.filter((q) => q.sinker) ?? []) {
      sinkers++;
      for (let t = 0; t < 12 && !row.island; t += 0.25) {
        const x = padX(before!, p, t);
        if (!row.pads.some((q) => Math.abs(padX(row, q, t) - x) <= REACH)) bad++;
      }
    }
    before = row;
  }
}
console.log(bad ? `${bad} unfair spots` : `Always a way off, in ${rowsSeen} rows with ${sinkers} sinking pads`);

/** Plays until out of hearts. Thinks for a while before each hop, and sometimes picks badly. */
function game(wait: number, slips: number, looks: boolean) {
  const rows: Row[] = [];
  const get = (i: number) => {
    while (rows.length <= i) rows.push(makeRow(rows.length, rows.at(-1), random));
    return rows[i];
  };
  let [time, at, x, hearts] = [0, 0, 300, 3];
  let pad = null as Pad | null;
  for (get(0); hearts > 0 && at < 300; ) {
    const row = get(at);
    const next = get(at + 1);
    const limit: number = pad ? (pad.sinker ? row.sinkerLasts : row.lasts) : Infinity;
    let spent = 0;
    let goal: Pad | null = null;
    let went = false;
    while (spent < Math.min(limit, 30)) {
      spent += 0.05;
      time += 0.05;
      if (pad) x = padX(row, pad, time);
      if (spent < wait * (0.7 + random() * 0.6)) continue;
      if (next.island) { went = true; break; }
      const near = next.pads.filter((p) => Math.abs(padX(next, p, time) - x) <= REACH);
      if (!looks) { goal = choose(next, time, x, x, 45); went = true; break; }
      const good = near.filter((p) => !p.sinker);
      const pick: Pad | undefined = (good.length ? good : pad?.sinker || spent > Math.min(2, limit * 0.6) ? near : [])[0];
      if (pick) { goal = random() < slips ? null : pick; went = true; break; }
    }
    if (!went || (!next.island && !goal)) {
      hearts--;
      if (pad) pad.sinker = false;
      continue;
    }
    time += HOP_TIME;
    at++;
    pad = goal;
    if (next.island) hearts = Math.min(3, hearts + 1);
  }
  return at;
}
const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
for (const [name, wait, slips, looks] of [['A beginner', 1, 0.1, true], ['A steady player', 0.65, 0.05, true], ['A quick player', 0.4, 0.02, true], ['Pressing up without looking', 0.25, 0, false]] as const) {
  const runs = Array.from({ length: 200 }, () => game(wait, slips, looks));
  console.log(`${name}: usually ${middle(runs)} hops, or ${Math.floor(middle(runs) / POND)} ponds (best ${Math.max(...runs)})`);
}
process.exit(bad ? 1 : 0);
