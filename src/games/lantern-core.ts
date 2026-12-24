// Rules for Lantern Path, shared by the game and by scripts/make-lantern-levels.ts.
//   . empty   # rock   > < ^ v  a lamp and which way it shines
//   L lantern, happy with any light    R U  lanterns that need rose light or blue light
//   a b  mirror you can turn ( / and \ )    f g  fixed mirror ( / and \ )
//   s z  glass mirror you can turn ( / and \ ): light bounces AND passes through
//   r u  coloured glass: light goes straight through and comes out rose or blue
//   1 2  moon doors, in pairs: light that goes in one comes out of the other, still going the same way
export type Turn = 0 | 1; // 0 is "/", 1 is "\"
/** 0 is plain lamplight, 1 is rose and 2 is blue. */
export type Tint = 0 | 1 | 2;
/** One step of light, from the middle of a cell. `far` is how many steps it is from the lamp. */
export interface Beam { x1: number; y1: number; x2: number; y2: number; tint: Tint; far: number; key: number }

const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const LAMPS = '>v<^';
const GLASS = '.ru';
export const isLamp = (c: string) => LAMPS.includes(c);
export const lampWay = (c: string) => LAMPS.indexOf(c);
export const isTurnable = (c: string) => 'absz'.includes(c);
export const isGlass = (c: string) => c === 's' || c === 'z';
export const isLantern = (c: string) => 'LRU'.includes(c);
export const startTurn = (c: string): Turn => ('bgz'.includes(c) ? 1 : 0);
/** Which light a lantern needs, as one bit for each tint. */
export const needs = (c: string) => (c === 'R' ? 2 : c === 'U' ? 4 : 7);

/** Follow the light. `turns` holds the state of every turnable cell, by y * width + x. */
export function trace(grid: string[], turns: Map<number, Turn>) {
  const h = grid.length;
  const w = grid[0].length;
  const beams: Beam[] = [];
  /** The tints of light that reach each cell, as bits. */
  const light = new Uint8Array(w * h);
  const seen = new Uint8Array(w * h * 12);
  const queue: [x: number, y: number, way: number, tint: Tint, far: number][] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isLamp(grid[y][x])) queue.push([x, y, lampWay(grid[y][x]), 0, 0]);
  for (let i = 0; i < queue.length; i++) {
    let [x, y, way, tint, far] = queue[i];
    const key = ((y * w + x) * 4 + way) * 3 + tint;
    if (seen[key]) continue;
    seen[key] = 1;
    const [dx, dy] = WAYS[way];
    const cell = grid[y + dy]?.[x + dx];
    if (cell === undefined || cell === '#' || isLamp(cell)) {
      beams.push({ x1: x, y1: y, x2: x + dx / 2, y2: y + dy / 2, tint, far, key });
      continue;
    }
    beams.push({ x1: x, y1: y, x2: x + dx, y2: y + dy, tint, far, key });
    x += dx;
    y += dy;
    far++;
    light[y * w + x] |= 1 << tint;
    if (cell === 'r' || cell === 'u') tint = GLASS.indexOf(cell) as Tint;
    else if (cell === '1' || cell === '2') {
      const here = y * w + x;
      const there = [...grid.join('')].findIndex((c, id) => c === cell && id !== here);
      light[there] |= 1 << tint;
      x = there % w;
      y = Math.floor(there / w);
    } else if ('abfgsz'.includes(cell)) {
      const turn = turns.get(y * w + x) ?? startTurn(cell);
      if (isGlass(cell)) queue.push([x, y, way, tint, far]);
      way = turn ? [1, 0, 3, 2][way] : [3, 2, 1, 0][way];
    }
    queue.push([x, y, way, tint, far]);
  }
  /** The lanterns that have the light they need. */
  const lit = new Set<number>(lanterns(grid).filter((id) => light[id] & needs(grid[Math.floor(id / w)][id % w])));
  return { light, lit, beams };
}

export const lanterns = (grid: string[]) => [...grid.join('')].flatMap((c, id) => (isLantern(c) ? [id] : []));

/** The fewest mirrors to turn from `turns` to light everything, or null. */
export function solve(grid: string[], turns: Map<number, Turn>): number[] | null {
  const ids = [...turns.keys()];
  const goals = lanterns(grid).length;
  let best: number[] | null = null;
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const flips = ids.filter((_, i) => mask & (1 << i));
    if (best && flips.length >= best.length) continue;
    const next = new Map(turns);
    for (const id of flips) next.set(id, turns.get(id) ? 0 : 1);
    if (trace(grid, next).lit.size === goals) best = flips;
  }
  return best;
}

/** Three stars for the fewest turns, two for getting close, and one for getting there. */
export const twoStars = (par: number) => par + Math.ceil(par / 2) + 1;
export const starsFor = (turns: number, par: number) => (turns <= par ? 3 : turns <= twoStars(par) ? 2 : 1);

export const startTurns = (grid: string[]) =>
  new Map<number, Turn>([...grid.join('')].flatMap((c, id) => (isTurnable(c) ? [[id, startTurn(c)] as [number, Turn]] : [])));
