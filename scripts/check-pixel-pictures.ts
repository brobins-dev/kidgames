// Checks that every Pixel Patch picture can be worked out from its clues with no guessing:
//   node scripts/check-pixel-pictures.ts
import { certain, clue, type Cell } from '../src/games/pixel-core.ts';
import { pictures } from '../src/games/pixel-pictures.ts';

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
        for (const { at, fill } of certain(clue(down ? real.map((r) => r[i]) : real[i]), line)) {
          if (down) grid[at][i] = fill;
          else grid[i][at] = fill;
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
