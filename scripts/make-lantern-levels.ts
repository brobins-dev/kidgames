// Makes the 30 Lantern Path levels: node scripts/make-lantern-levels.ts
// Every level is checked to be solvable. Output is the same on every run.
import { writeFileSync } from 'node:fs';
import { lanterns, solve, startTurns, trace, type Turn } from '../src/games/lantern-core.ts';

let seed = 20261224;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (n: number) => Math.floor(rand() * n);

function attempt(size: number, turnable: number, fixed: number, glass: number, goals: number, rocks: number, par: number) {
  const cells: string[] = Array(size * size).fill('.');
  const put = (c: string) => {
    let i = int(cells.length);
    while (cells[i] !== '.') i = int(cells.length);
    cells[i] = c;
    return i;
  };
  const side = int(4);
  const at = int(size);
  const lamp = [at * size, at * size + size - 1, at + size * (size - 1), at][side];
  cells[lamp] = '><^v'[side];
  const ids: number[] = [];
  for (let i = 0; i < turnable; i++) ids.push(put(i < glass ? 's' : 'a'));
  for (let i = 0; i < fixed; i++) put('fg'[int(2)]);
  for (let i = 0; i < rocks; i++) put('#');
  const rowsOf = () => Array.from({ length: size }, (_, y) => cells.slice(y * size, y * size + size).join(''));
  const grid = rowsOf();
  const states = Array.from({ length: 1 << turnable }, (_, mask) =>
    trace(grid, new Map(ids.map((id, i) => [id, ((mask >> i) & 1) as Turn]))).lit);
  const goalMask = int(states.length);
  const used = ids.filter((id) => states[goalMask].has(id)).length;
  if (used < Math.max(1, turnable - 2)) return null;
  // Choose lanterns that rule out as many wrong answers as possible.
  let left = states.map((_, i) => i);
  for (let g = 0; g < goals; g++) {
    const options = [...states[goalMask]].filter((i) => cells[i] === '.');
    if (!options.length) return null;
    const scored = options.map((i) => ({ i, rest: left.filter((m) => states[m].has(i)) }));
    scored.sort((a, b) => a.rest.length - b.rest.length);
    const pick = scored[int(Math.min(2, scored.length))];
    cells[pick.i] = 'L';
    left = pick.rest;
  }
  // Start from the position furthest from any answer, up to the wanted number of turns.
  const distance = (m: number) => Math.min(...left.map((s) => (m ^ s).toString(2).replaceAll('0', '').length));
  const starts = states.map((_, m) => m).filter((m) => distance(m) === par);
  if (!starts.length) return null;
  const start = starts[int(starts.length)];
  ids.forEach((id, i) => {
    const turn = (start >> i) & 1;
    cells[id] = i < glass ? 'sz'[turn] : 'ab'[turn];
  });
  return { grid: rowsOf(), par, score: used * 3 - Math.log2(left.length) * 2 };
}

const levels: { grid: string[]; par: number }[] = [];
for (let n = 1; n <= 30; n++) {
  const size = n < 4 ? 4 : n < 9 ? 5 : n < 17 ? 6 : 7;
  const turnable = n < 2 ? 1 : n < 4 ? 2 : n < 7 ? 3 : n < 11 ? 4 : n < 16 ? 5 : n < 21 ? 6 : n < 26 ? 7 : 8;
  const glass = n < 12 ? 0 : n < 20 ? 1 : 2;
  const fixed = n < 8 ? 0 : n < 18 ? 1 : 2;
  const goals = n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : 4;
  const rocks = n < 3 ? 0 : 1 + Math.floor(n / 6);
  const par = Math.max(1, Math.min(turnable - (n > 6 ? 1 : 0), Math.ceil(turnable * 0.7)));
  let best: ReturnType<typeof attempt> = null;
  for (let i = 0; i < 4000; i++) {
    const level = attempt(size, turnable, fixed, glass, goals, rocks, par);
    if (level && (!best || level.score > best.score)) best = level;
  }
  if (!best) throw new Error(`No level ${n}`);
  const answer = solve(best.grid, startTurns(best.grid));
  if (answer?.length !== best.par || lanterns(best.grid).length !== goals) throw new Error(`Level ${n} is wrong`);
  levels.push({ grid: best.grid, par: best.par });
  console.log(`Level ${n}, ${best.par} turns, score ${best.score.toFixed(1)}\n${best.grid.join('\n')}`);
}
writeFileSync(new URL('../src/games/lantern-levels.json', import.meta.url), JSON.stringify(levels, null, 1) + '\n');
