// Working out Pixel Patch pictures from their clues. Shared by the game's hints
// and by scripts/check-pixel-pictures.ts.
export type Cell = boolean | null;

/** The lengths of each run of filled squares. */
export const clue = (line: boolean[]) => line.map((f) => (f ? '1' : '0')).join('').split(/0+/).filter(Boolean).map((run) => run.length);

/** Every way to fit a clue into a line, given what is already known. */
export function ways(runs: number[], known: Cell[]): boolean[][] {
  const out: boolean[][] = [];
  const go = (at: number, k: number, line: boolean[]) => {
    if (k === runs.length) {
      const full = [...line, ...Array<boolean>(known.length - line.length).fill(false)];
      if (full.every((v, i) => known[i] === null || known[i] === v)) out.push(full);
      return;
    }
    const room = known.length - runs.slice(k).reduce((a, b) => a + b + 1, -1);
    for (let s = at; s <= room; s++)
      go(s + runs[k] + 1, k + 1, [...line, ...Array<boolean>(s - line.length).fill(false), ...Array<boolean>(runs[k]).fill(true), ...(k < runs.length - 1 ? [false] : [])]);
  };
  go(0, 0, []);
  return out;
}

/** What must be true of the unknown squares in a line, whichever way the clue fits. */
export function certain(runs: number[], known: Cell[]) {
  const all = ways(runs, known);
  const sure: { at: number; fill: boolean }[] = [];
  if (all.length) known.forEach((k, i) => k === null && all.every((w) => w[i] === all[0][i]) && sure.push({ at: i, fill: all[0][i] }));
  return sure;
}
