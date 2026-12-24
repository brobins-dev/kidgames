// Rules for Burrow Builders, shared by the game and by scripts/make-burrow-levels.ts.
//   . soil (1 dig)   c clay (2 digs)   # rock   t old tunnel   M mole   H home
export const cost = (c: string) => (c === '#' ? Infinity : c === '.' ? 1 : c === 'c' ? 2 : 0);

export function around(id: number, size: number) {
  const x = id % size;
  return [x ? id - 1 : -1, x < size - 1 ? id + 1 : -1, id - size, id + size].filter((n) => n >= 0 && n < size * size);
}

/** The way home for a mole through open tunnels, or null. */
export function wayHome(cells: string, size: number, dug: Set<number>, from: number): number[] | null {
  const open = (id: number) => dug.has(id) || cost(cells[id]) === 0;
  const cameFrom = new Map([[from, -1]]);
  const queue = [from];
  for (const id of queue) {
    if (cells[id] === 'H') {
      const path = [id];
      while (cameFrom.get(path[0])! >= 0) path.unshift(cameFrom.get(path[0])!);
      return path;
    }
    for (const n of around(id, size))
      if (open(n) && !cameFrom.has(n)) {
        cameFrom.set(n, id);
        queue.push(n);
      }
  }
  return null;
}

/** The cheapest set of cells that joins every mole to home (a Steiner tree, by Dreyfus and Wagner). */
export function cheapest(cells: string, size: number, dug = new Set<number>()) {
  const price = [...cells].map((c, i) => (dug.has(i) ? 0 : cost(c)));
  const ends = price.map((_, i) => i).filter((i) => cells[i] === 'M' || cells[i] === 'H');
  const all = (1 << ends.length) - 1;
  const best = Array.from({ length: all + 1 }, () => Array<number>(cells.length).fill(Infinity));
  const back = Array.from({ length: all + 1 }, () => Array<number[]>(cells.length).fill([]));
  ends.forEach((e, i) => (best[1 << i][e] = 0));
  for (let set = 1; set <= all; set++) {
    const now = best[set];
    for (let v = 0; v < cells.length; v++)
      for (let part = (set - 1) & set; part > 0; part = (part - 1) & set) {
        const total = best[part][v] + best[set ^ part][v] - price[v];
        if (total < now[v]) {
          now[v] = total;
          back[set][v] = [part];
        }
      }
    const todo = now.map((_, i) => i).filter((i) => now[i] < Infinity);
    while (todo.length) {
      let k = 0;
      for (let i = 1; i < todo.length; i++) if (now[todo[i]] < now[todo[k]]) k = i;
      const [v] = todo.splice(k, 1);
      for (const n of around(v, size))
        if (now[v] + price[n] < now[n]) {
          now[n] = now[v] + price[n];
          back[set][n] = [-1, v];
          if (!todo.includes(n)) todo.push(n);
        }
    }
  }
  const root = ends[0];
  const used = new Set<number>();
  const collect = (set: number, v: number) => {
    used.add(v);
    const step = back[set][v];
    if (step[0] === -1) collect(set, step[1]);
    else if (step.length) {
      collect(step[0], v);
      collect(set ^ step[0], v);
    }
  };
  if (best[all][root] < Infinity) collect(all, root);
  return { digs: best[all][root], used };
}
