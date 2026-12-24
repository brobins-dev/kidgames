// Rules for Lantern Path, shared by the game and by scripts/make-lantern-levels.ts.
//   . empty   # rock   L lantern   > < ^ v  the lamp and which way it shines
//   a b  mirror you can turn ( / and \ )    f g  fixed mirror ( / and \ )
//   s z  glass mirror you can turn ( / and \ ): light bounces AND passes through
export type Turn = 0 | 1; // 0 is "/", 1 is "\"
export interface Beam { x1: number; y1: number; x2: number; y2: number }

const LAMPS: Record<string, [number, number]> = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };
export const isTurnable = (c: string) => 'absz'.includes(c);
export const isGlass = (c: string) => c === 's' || c === 'z';
export const startTurn = (c: string): Turn => ('bgz'.includes(c) ? 1 : 0);

/** Follow the light. `turns` holds the state of every turnable cell, by y * width + x. */
export function trace(grid: string[], turns: Map<number, Turn>) {
  const h = grid.length;
  const w = grid[0].length;
  const lit = new Set<number>();
  const beams: Beam[] = [];
  const seen = new Set<string>();
  const queue: [number, number, number, number][] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const lamp = LAMPS[grid[y][x]];
      if (lamp) queue.push([x, y, ...lamp]);
    }
  while (queue.length) {
    let [x, y, dx, dy] = queue.pop()!;
    for (;;) {
      const key = `${x},${y},${dx},${dy}`;
      if (seen.has(key)) break;
      seen.add(key);
      const nx = x + dx;
      const ny = y + dy;
      const cell = grid[ny]?.[nx];
      if (cell === undefined || cell === '#' || cell in LAMPS) {
        beams.push({ x1: x, y1: y, x2: x + dx / 2, y2: y + dy / 2 });
        break;
      }
      beams.push({ x1: x, y1: y, x2: nx, y2: ny });
      x = nx;
      y = ny;
      const id = y * w + x;
      lit.add(id);
      if ('abfgsz'.includes(cell)) {
        const turn = turns.get(id) ?? startTurn(cell);
        const bounce: [number, number] = turn === 0 ? [-dy, -dx] : [dy, dx];
        if (isGlass(cell)) queue.push([x, y, dx, dy]);
        // A straight-through copy and a bounced copy both leave this cell.
        [dx, dy] = bounce;
      }
    }
  }
  return { lit, beams };
}

export function lanterns(grid: string[]) {
  const w = grid[0].length;
  return [...grid.join('')].flatMap((c, i) => (c === 'L' ? [i] : [])).map((i) => Math.floor(i / w) * w + (i % w));
}

/** The fewest mirrors to turn from `turns` to light everything, or null. */
export function solve(grid: string[], turns: Map<number, Turn>): number[] | null {
  const ids = [...turns.keys()];
  const goals = lanterns(grid);
  let best: number[] | null = null;
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const flips = ids.filter((_, i) => mask & (1 << i));
    if (best && flips.length >= best.length) continue;
    const next = new Map(turns);
    for (const id of flips) next.set(id, turns.get(id) ? 0 : 1);
    const { lit } = trace(grid, next);
    if (goals.every((g) => lit.has(g))) best = flips;
  }
  return best;
}

export function startTurns(grid: string[]) {
  const w = grid[0].length;
  const turns = new Map<number, Turn>();
  [...grid.join('')].forEach((c, i) => isTurnable(c) && turns.set(Math.floor(i / w) * w + (i % w), startTurn(c)));
  return turns;
}
