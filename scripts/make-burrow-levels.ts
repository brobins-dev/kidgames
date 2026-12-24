// Makes the 24 Burrow Builders levels: node scripts/make-burrow-levels.ts
// The fewest digs for each level is worked out exactly.
import { writeFileSync } from 'node:fs';
import { cheapest, wayHome } from '../src/games/burrow-core.ts';
import { randomFrom } from './random.ts';

const { int, rand } = randomFrom(41);
const levels = [];
for (let n = 1; n <= 24; n++) {
  const size = n < 4 ? 5 : n < 9 ? 6 : n < 16 ? 7 : 8;
  const moles = n < 3 ? 1 : n < 9 ? 2 : n < 17 ? 3 : 4;
  const rocks = Math.round(size * size * (n < 3 ? 0.16 : 0.2));
  const clay = n < 5 ? 0 : Math.round(size * size * 0.14);
  const old = n < 7 ? 0 : 2 + int(3);
  let best = { score: -1, cells: '', digs: 0 };
  for (let i = 0; i < 260; i++) {
    const cells: string[] = Array(size * size).fill('.');
    const put = (c: string, low = 0, high = cells.length) => {
      let at = low + int(high - low);
      while (cells[at] !== '.') at = low + int(high - low);
      cells[at] = c;
    };
    if (rand() < 0.5) put('H', cells.length - size);
    else put('H');
    for (let k = 0; k < moles; k++) put('M', 0, n < 9 ? size * 2 : cells.length);
    for (let k = 0; k < rocks; k++) put('#');
    for (let k = 0; k < clay; k++) put('c');
    for (let k = 0; k < old; k++) put('t');
    const text = cells.join('');
    const { digs, used } = cheapest(text, size);
    if (digs === Infinity || digs < size - 2) continue;
    // Prefer levels where digging a separate tunnel for each mole wastes digs.
    let apart = 0;
    for (const m of cells.keys()) if (text[m] === 'M') apart += cheapest(text.replaceAll('M', 't').slice(0, m) + 'M' + text.replaceAll('M', 't').slice(m + 1), size).digs;
    const score = n < 3 ? 20 - digs : digs + (apart - digs) * 1.5; // the first two are gentle
    for (const m of cells.keys()) if (text[m] === 'M' && !wayHome(text, size, used, m)) throw new Error('Bad answer');
    if (score > best.score) best = { score, cells: text, digs };
  }
  if (!best.cells) throw new Error(`No level ${n}`);
  levels.push({ cells: best.cells, par: best.digs, digs: best.digs + (n < 7 ? 3 : n < 13 ? 2 : 1) });
}
levels.sort((a, b) => a.cells.length - b.cells.length || a.par - b.par);
writeFileSync(new URL('../src/games/burrow-levels.json', import.meta.url), JSON.stringify(levels, null, 1) + '\n');
console.log('burrow', levels.map((l) => l.par).join(' '));
