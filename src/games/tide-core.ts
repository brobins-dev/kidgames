// Rules for Tidy Tides, shared by the game and by scripts/make-tide-levels.ts.
// A jar is a string of treasures from bottom to top, such as "0021". Jars hold four.
export const SPACE = 4;
export const tidy = (jars: string[]) => jars.every((j) => !j || (j.length === SPACE && j === j[0].repeat(SPACE)));

/** Move the top treasure, and any the same just below it, if there is room. */
export function pour(jars: string[], from: number, to: number): string[] | null {
  const a = jars[from];
  const b = jars[to];
  if (from === to || !a || b.length >= SPACE) return null;
  const top = a[a.length - 1];
  if (b && b[b.length - 1] !== top) return null;
  let count = 0;
  while (count < a.length && a[a.length - 1 - count] === top && b.length + count < SPACE) count++;
  const next = [...jars];
  next[from] = a.slice(0, a.length - count);
  next[to] = b + top.repeat(count);
  return next;
}

const untidy = (jars: string[]) => {
  let n = 0;
  const bottoms = new Set<string>();
  for (const j of jars) {
    if (!j) continue;
    for (let i = 1; i < j.length; i++) if (j[i] !== j[i - 1]) n++;
    if (bottoms.has(j[0])) n++;
    bottoms.add(j[0]);
  }
  return n;
};

/** A short (not always the shortest) list of moves that tidies everything, or null. */
export function solve(start: string[], limit = 60000): [number, number][] | null {
  interface Node { jars: string[]; moves: number; before?: Node; move?: [number, number] }
  const queues: Node[][] = [];
  const push = (node: Node) => {
    const rank = node.moves + untidy(node.jars) * 2;
    (queues[rank] ??= []).push(node);
  };
  const seen = new Set<string>();
  push({ jars: start, moves: 0 });
  for (let looked = 0; looked < limit; looked++) {
    const node = queues.find((q) => q?.length)?.pop();
    if (!node) return null;
    const key = [...node.jars].sort().join();
    if (seen.has(key)) continue;
    seen.add(key);
    if (tidy(node.jars)) {
      const moves: [number, number][] = [];
      for (let n: Node | undefined = node; n?.move; n = n.before) moves.unshift(n.move);
      return moves;
    }
    const empty = node.jars.indexOf('');
    node.jars.forEach((a, from) => {
      if (!a || (a.length === SPACE && a === a[0].repeat(SPACE))) return;
      node.jars.forEach((b, to) => {
        if (!b && (to !== empty || a === a[0].repeat(a.length))) return;
        const jars = pour(node.jars, from, to);
        if (jars) push({ jars, moves: node.moves + 1, before: node, move: [from, to] });
      });
    });
  }
  return null;
}
