// Checks that every Pixel Patch picture can be worked out from its clues with no guessing:
//   node scripts/check-pixel-pictures.ts
import { clue, pictures } from '../src/games/pixel-pictures.ts';

type Cell = boolean | null;
/** Every way to fit a clue into a line, given what is already known. */
function ways(runs: number[], known: Cell[]): boolean[][] {
  const out: boolean[][] = [];
  const go = (at: number, k: number, line: boolean[]) => {
    if (k === runs.length) {
      const full = [...line, ...Array(known.length - line.length).fill(false)];
      if (full.every((v, i) => known[i] === null || known[i] === v)) out.push(full);
      return;
    }
    const room = known.length - runs.slice(k).reduce((a, b) => a + b + 1, -1);
    for (let s = at; s <= room; s++) go(s + runs[k] + 1, k + 1, [...line, ...Array(s - line.length).fill(false), ...Array(runs[k]).fill(true), ...(k < runs.length - 1 ? [false] : [])]);
  };
  go(0, 0, []);
  return out;
}
let bad = 0;
pictures.forEach(({ name, rows }, n) => {
  const size = rows.length;
  if (rows.some((r) => r.length !== size)) return void (bad++, console.log(`${n + 1} ${name}: rows are ${rows.map((r) => r.length)}`));
  const real = rows.map((r) => [...r].map((c) => c !== '.'));
  const grid: Cell[][] = rows.map(() => Array(size).fill(null));
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < size; i++)
      for (const down of [false, true]) {
        const line = down ? grid.map((r) => r[i]) : grid[i];
        const all = ways(clue(down ? real.map((r) => r[i]) : real[i]), line);
        for (let k = 0; k < size; k++)
          if (line[k] === null && all.every((w) => w[k] === all[0][k])) {
            if (down) grid[k][i] = all[0][k];
            else grid[i][k] = all[0][k];
            changed = true;
          }
      }
  }
  const stuck = grid.flat().filter((c) => c === null).length;
  if (stuck) {
    bad++;
    console.log(`${n + 1} ${name}: ${stuck} squares need a guess\n${grid.map((r, y) => r.map((c, x) => (c === null ? '?' : rows[y][x])).join('')).join('\n')}`);
  }
});
console.log(bad ? `${bad} need fixing` : `All ${pictures.length} pictures work`);
process.exit(bad ? 1 : 0);
