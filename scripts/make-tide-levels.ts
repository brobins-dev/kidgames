// Makes the 30 Tidy Tides levels: node scripts/make-tide-levels.ts
import { writeFileSync } from 'node:fs';
import { pour, solve, SPACE, tidy } from '../src/games/tide-core.ts';
import { randomFrom } from './random.ts';

const { int } = randomFrom(77);
const levels = [];
for (let n = 1; n <= 30; n++) {
  const kinds = n < 2 ? 2 : n < 5 ? 3 : n < 10 ? 4 : n < 16 ? 5 : n < 23 ? 6 : 7;
  let best: { jars: string[]; par: number } | null = null;
  for (let i = 0; i < 12; i++) {
    const bag = [...Array(kinds * SPACE).keys()].map((k) => String(k % kinds));
    for (let k = bag.length - 1; k > 0; k--) {
      const j = int(k + 1);
      [bag[k], bag[j]] = [bag[j], bag[k]];
    }
    const jars = [...Array.from({ length: kinds }, (_, k) => bag.slice(k * SPACE, k * SPACE + SPACE).join('')), '', ...(kinds > 2 ? [''] : [])];
    const moves = solve(jars);
    if (!moves) continue;
    let now = jars;
    for (const [a, b] of moves) now = pour(now, a, b)!;
    if (!tidy(now)) throw new Error('Bad answer');
    if (!best || moves.length > best.par) best = { jars, par: moves.length };
  }
  if (!best) throw new Error(`No level ${n}`);
  levels.push(best);
}
writeFileSync(new URL('../src/games/tide-levels.json', import.meta.url), JSON.stringify(levels, null, 1) + '\n');
console.log('tide', levels.map((l) => l.par).join(' '));
