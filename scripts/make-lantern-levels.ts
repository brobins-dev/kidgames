// Makes the 90 Lantern Path levels, and checks them: node scripts/make-lantern-levels.ts
// Players' stars are saved by level number, so once levels are out they should stay as they are.
// Output is the same on every run.
import { writeFileSync } from 'node:fs';
import { isLamp, lanterns, needs, solve, startTurns, trace, type Turn } from '../src/games/lantern-core.ts';
import { randomFrom } from './random.ts';

interface Plan { size: number; turnable: number; glass: number; fixed: number; goals: number; rocks: number; lamps: number; doors: number; panes: string; par: number }
interface Level { grid: string[]; par: number }

const MIRRORS = [
  [1, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6],
  [2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8],
  [3, 4, 4, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8],
  [2, 3, 4, 4, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 8],
  [2, 3, 4, 5, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 8],
  [5, 6, 6, 7, 7, 7, 8, 8, 8, 8, 8, 9, 9, 9, 9],
];
/** What goes into each level. Every garden of 15 starts gently with something new, then builds up. */
function plan(n: number): Plan {
  const garden = Math.floor((n - 1) / 15); // 0: mirrors, 1: glass mirrors, 2: two lamps, 3: moon doors, 4: coloured glass, 5: everything
  const k = (n - 1) % 15; // 0 to 14 within the garden
  const turnable = MIRRORS[garden][k];
  const size = garden === 0 ? (k < 3 ? 4 : k < 9 ? 5 : 6) : garden === 5 ? (k < 5 ? 7 : 8) : k < 2 ? 5 : k < 7 ? 6 : 7;
  return {
    size,
    turnable,
    glass: garden === 0 ? 0 : garden === 1 ? (k < 4 ? 1 : k < 11 ? 2 : 3) : garden === 5 ? 1 + (k % 2) : k < 5 ? 0 : k < 10 ? 1 : 2,
    fixed: garden === 0 ? (k < 6 ? 0 : k < 11 ? 1 : 2) : k < 4 ? 0 : k < 10 ? 1 : 2,
    goals: garden === 0 ? (k < 3 ? 1 : k < 9 ? 2 : 3) : garden === 5 ? (k < 6 ? 4 : 5) : k < 1 ? 2 : k < 6 ? 3 : k < 11 ? 4 : 5,
    rocks: garden === 0 && k < 2 ? 0 : Math.round(size * size * (0.06 + k * 0.002)),
    lamps: garden === 2 ? 2 : garden === 5 ? 1 + (k % 3 === 1 ? 1 : 0) : 1,
    doors: garden === 3 ? (k < 8 ? 1 : 2) : garden === 5 ? (k % 3 === 2 && k > 6 ? 2 : 1) : 0,
    panes: garden === 4 ? (k < 2 ? 'r' : k < 4 ? 'u' : 'ru') : garden === 5 ? ['r', 'u', 'ru'][k % 3] : '',
    par: turnable < 4 ? turnable : Math.max(3, Math.ceil(turnable * 0.65)),
  };
}

function attempt({ size, turnable, glass, fixed, goals, rocks, lamps, doors, panes, par }: Plan, int: (n: number) => number) {
  const cells: string[] = Array(size * size).fill('.');
  const put = (c: string) => {
    let i = int(cells.length);
    while (cells[i] !== '.') i = int(cells.length);
    cells[i] = c;
    return i;
  };
  const sides = [0, 1, 2, 3].sort(() => int(3) - 1);
  const lampsAt: number[] = [];
  for (let k = 0; k < lamps; k++) {
    const at = int(size);
    const lamp = [at * size, at * size + size - 1, at + size * (size - 1), at][sides[k]];
    if (cells[lamp] !== '.') return null;
    cells[lamp] = '><^v'[sides[k]];
    lampsAt.push(lamp);
  }
  const ids: number[] = [];
  for (let i = 0; i < turnable; i++) ids.push(put(i < glass ? 's' : 'a'));
  for (let i = 0; i < fixed; i++) put('fg'[int(2)]);
  for (let i = 0; i < doors; i++) for (let k = 0; k < 2; k++) put('12'[i]);
  for (const c of panes) put(c);
  for (let i = 0; i < rocks; i++) put('#');
  const rowsOf = (from = cells) => Array.from({ length: size }, (_, y) => from.slice(y * size, y * size + size).join(''));
  const turnsOf = (mask: number) => new Map(ids.map((id, i) => [id, ((mask >> i) & 1) as Turn]));
  const grid = rowsOf();

  // Pick an answer first. It has to use nearly every mirror, and everything that's special about the level.
  const answer = int(1 << turnable);
  const { light } = trace(grid, turnsOf(answer));
  const used = ids.filter((id) => light[id]).length;
  if (used < Math.max(1, turnable - (panes.length + doors > 1 ? 2 : turnable < 4 ? 0 : 1))) return null;
  if (cells.some((c, id) => '12ru'.includes(c) && !light[id]) || ids.slice(0, glass).some((id) => !light[id])) return null;

  // Then choose the lanterns that rule out as many wrong answers as possible.
  const all = Array.from({ length: 1 << turnable }, (_, mask) => trace(grid, turnsOf(mask)).light);
  let left = all.map((_, i) => i);
  const picked: number[] = [];
  const near = (a: number, b: number) => Math.abs((a % size) - (b % size)) + Math.abs(Math.floor(a / size) - Math.floor(b / size)) === 1;
  for (let g = 0; g < goals; g++) {
    const options = cells.flatMap((c, id) => {
      if (c !== '.' || !light[id] || picked.some((p) => near(p, id))) return [];
      const kind = light[id] === 2 ? 'R' : light[id] === 4 ? 'U' : 'L';
      return [{ id, kind, rest: left.filter((m) => all[m][id] & needs(kind)) }];
    });
    // The first ones match the coloured glass
    const wanted = panes[g] === 'r' ? 'R' : panes[g] === 'u' ? 'U' : '';
    const fit = wanted ? options.filter((o) => o.kind === wanted) : options;
    if (!fit.length) return null;
    fit.sort((a, b) => a.rest.length - b.rest.length || a.id - b.id);
    const pick = fit[int(Math.min(2, fit.length))];
    cells[pick.id] = pick.kind;
    picked.push(pick.id);
    left = pick.rest;
  }
  // With two lamps, both must be needed.
  if (lamps > 1 && lampsAt.some((lamp) => trace(rowsOf(cells.map((c, id) => (id === lamp ? '#' : c))), turnsOf(answer)).lit.size === goals)) return null;

  // Start as far from any answer as wanted, with most of the lanterns dark.
  const distance = (m: number) => Math.min(...left.map((s) => (m ^ s).toString(2).replaceAll('0', '').length));
  const starts = all.flatMap((lights, m) => (picked.filter((id) => lights[id] & needs(cells[id])).length <= goals / 3 && distance(m) === par ? [m] : []));
  if (!starts.length) return null;
  const start = starts[int(starts.length)];
  ids.forEach((id, i) => {
    const turn = (start >> i) & 1;
    cells[id] = i < glass ? 'sz'[turn] : 'ab'[turn];
  });
  return { grid: rowsOf(), par, score: used * 3 - Math.log2(left.length) * 2.5 + trace(rowsOf(), turnsOf(answer)).beams.length * 0.08 };
}

const [from = 1, to = 90] = process.argv.slice(2).map(Number); // to try out just a few
const levels: Level[] = [];
for (let n = from; n <= to; n++) {
  const wanted = plan(n);
  const { int } = randomFrom(9000 + n);
  let best: ReturnType<typeof attempt> = null;
  for (let good = 0, tries = 0; good < 40 && tries < (best ? 60000 : 1e6); tries++) {
    const level = attempt(wanted, int);
    if (level) good++;
    if (level && (!best || level.score > best.score) && !levels.some((l) => l.grid.join() === level.grid.join())) best = level;
  }
  if (!best) throw new Error(`No level ${n}`);
  levels.push({ grid: best.grid, par: best.par });
  console.log(`Level ${n}, ${best.par} turns, score ${best.score.toFixed(1)}\n${best.grid.join('\n')}`);
}

levels.forEach(({ grid, par }, i) => {
  const text = grid.join('');
  const wrong = (why: string) => {
    throw new Error(`Level ${from + i} ${why}`);
  };
  const start = startTurns(grid);
  if (solve(grid, start)?.length !== par) wrong(`can't be done in ${par} turns`);
  if (grid.some((row) => row.length !== grid.length)) wrong('is not square');
  if (![...text].some(isLamp) || !lanterns(grid).length) wrong('has no lamp or no lantern');
  for (const door of '12') if (![0, 2].includes(text.split(door).length - 1)) wrong(`has half a pair of doors`);
  if (trace(grid, start).lit.size === lanterns(grid).length) wrong('is solved before it starts');
  if (levels.findIndex((l) => l.grid.join('') === text) !== i) wrong('is in there twice');
});
if (levels.length === 90) writeFileSync(new URL('../src/games/lantern-levels.json', import.meta.url), JSON.stringify(levels, null, 1) + '\n');
console.log(`All ${levels.length} levels can be solved`);
