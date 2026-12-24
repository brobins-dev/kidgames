import { cheapest, cost, around, wayHome } from './burrow-core';
import levels from './burrow-levels.json';
import { $, el, hud, levelBook, paintCells, play, plural, popupOpen, puzzleFrame, say, shape } from './shared';

const NAMES: Record<string, string> = { '.': 'soil', c: 'hard clay, 2 digs', '#': 'rock', t: 'old tunnel', M: 'mole', H: 'home' };

export default function start(root: HTMLElement) {
  const book = levelBook('burrow', levels.length);
  let index = book.first;
  let size = 5;
  let cells = '';
  let dug = new Set<number>();
  let digging = true;
  let solved = false;
  let run = 0;

  const { board, button } = puzzleFrame(root);
  button('Levels', () => book.pick(index, 'A star means you used the fewest digs.', load));
  button('Start again', () => load(index));
  const hint = button('Hint', showHint);

  const used = () => [...dug].reduce((sum, id) => sum + cost(cells[id]), 0);
  const cellAt = (id: number) => $(`[data-id="${id}"]`, board);

  function showHint() {
    if (solved) return;
    const plan = cheapest(cells, size, dug);
    const fits = used() + plan.digs <= levels[index].digs;
    if (fits) {
      const next = [...plan.used].filter((id) => !dug.has(id) && cost(cells[id]) > 0);
      const pick = next.find((id) => around(id, size).some((n) => dug.has(n) || cost(cells[n]) === 0)) ?? next[0];
      glow(pick, 'Try digging the glowing square.');
    } else {
      const ideal = cheapest(cells, size).used;
      glow([...dug].find((id) => !ideal.has(id))!, 'You don’t need the glowing tunnel. Tap it to fill it in.');
    }
  }
  function glow(id: number, message: string) {
    board.querySelector('.hint')?.classList.remove('hint');
    cellAt(id).classList.add('hint');
    cellAt(id).focus();
    note(message);
  }
  const note = (text: string) => {
    $('#howto').textContent = text;
    say(text);
  };

  function load(i: number) {
    run++;
    index = i;
    book.open(i);
    cells = levels[i].cells;
    size = Math.sqrt(cells.length);
    dug = new Set();
    solved = false;
    hint.disabled = false;
    board.style.setProperty('--n', String(size));
    const items = [...cells].map((c, id) => {
      const cell = el('button', `cell ${{ '.': 'soil', c: 'clay', '#': 'stone', t: 'old', M: 'mole', H: 'den' }[c]}`);
      cell.dataset.id = String(id);
      const art = shape('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
      if (c === '#') art.append(shape('path', { d: 'M14 76Q8 46 34 32Q54 14 74 34Q96 52 86 78Q50 92 14 76Z', class: 'stone-body' }), shape('path', { d: 'M30 50Q40 34 56 36', class: 'stone-shine' }));
      if (c === 'c') art.append(shape('path', { d: 'M20 30l18 10-6 22M62 22l-8 20 22 8M58 84l6-20', class: 'crack' }));
      if (c === 'H') art.append(shape('path', { d: 'M14 88V52a36 36 0 0 1 72 0V88Z', class: 'den-wall' }), shape('path', { d: 'M34 88V60a16 16 0 0 1 32 0V88Z', class: 'den-door' }), shape('circle', { cx: 59, cy: 70, r: 3.5, class: 'den-wall' }), shape('path', { d: 'M8 56Q50 -8 92 56', class: 'den-roof' }));
      cell.append(art);
      return cell;
    });
    board.replaceChildren(...items, shape('svg', { viewBox: `0 0 ${size} ${size}`, class: 'tunnels', 'aria-hidden': 'true' }), shape('svg', { viewBox: `0 0 ${size * 100} ${size * 100}`, class: 'moles', 'aria-hidden': 'true' }));
    [...cells].forEach((c, id) => c === 'M' && $('.moles', board).append(mole(id)));
    $('#howto').textContent = cells.includes('c') ? 'Dig tunnels from every mole to the front door. Cracked clay takes 2 digs.' : 'Tap or drag to dig. Join every mole to the front door before you run out of digs.';
    draw();
    say(`Level ${i + 1}. ${plural(moles().length, 'mole')} to bring home with ${levels[i].digs} digs.`);
  }

  const moles = () => [...cells].flatMap((c, i) => (c === 'M' ? [i] : []));
  const at = (id: number) => `translate(${(id % size) * 100} ${Math.floor(id / size) * 100})`;
  function mole(id: number) {
    return shape('g', { transform: at(id), class: 'mole-body' },
      shape('ellipse', { cx: 50, cy: 58, rx: 33, ry: 30, fill: '#4b4660' }),
      shape('ellipse', { cx: 50, cy: 68, rx: 20, ry: 15, fill: '#8d86a8' }),
      shape('path', { d: 'M16 70l-10 8M20 78l-8 10M84 70l10 8M80 78l8 10', stroke: '#ffb8a8', 'stroke-width': 7, 'stroke-linecap': 'round' }),
      shape('circle', { cx: 38, cy: 48, r: 7, fill: '#fff' }), shape('circle', { cx: 62, cy: 48, r: 7, fill: '#fff' }),
      shape('circle', { cx: 39, cy: 49, r: 3.5, fill: '#1c1a28' }), shape('circle', { cx: 61, cy: 49, r: 3.5, fill: '#1c1a28' }),
      shape('ellipse', { cx: 50, cy: 60, rx: 9, ry: 7, fill: '#ff8fa0' }));
  }

  function draw() {
    const open = (id: number) => dug.has(id) || cost(cells[id]) === 0;
    const middle = (id: number) => [(id % size) + 0.5, Math.floor(id / size) + 0.5];
    const lines: Node[] = [];
    for (let id = 0; id < cells.length; id++) {
      const cell = cellAt(id);
      cell.setAttribute('aria-label', `Row ${Math.floor(id / size) + 1}, column ${(id % size) + 1}, ${dug.has(id) ? 'tunnel' : NAMES[cells[id]]}`);
      cell.classList.toggle('dug', dug.has(id));
      if (!open(id)) continue;
      const [x, y] = middle(id);
      lines.push(shape('circle', { cx: x, cy: y, r: 0.36 }));
      for (const n of [id + 1, id + size])
        if (around(id, size).includes(n) && open(n)) lines.push(shape('line', { x1: x, y1: y, x2: middle(n)[0], y2: middle(n)[1] }));
    }
    $('.tunnels', board).replaceChildren(...lines);
    hud(`Level ${index + 1} of ${levels.length}`, `Digs left ${levels[index].digs - used()}`, `Star at ${levels[index].par}`);
  }

  function dig(id: number) {
    if (solved || popupOpen() || dug.has(id) === digging) return;
    const price = cost(cells[id]);
    if (!price || price === Infinity) return;
    if (digging && used() + price > levels[index].digs) {
      play([240, 200], 0.1, 'sine');
      note(price === 2 && used() < levels[index].digs ? 'Clay takes 2 digs, and you have 1 left.' : 'No digs left. Tap a tunnel to fill it in and get your dig back.');
      return;
    }
    if (digging) dug.add(id);
    else dug.delete(id);
    cellAt(id).classList.remove('hint');
    play([digging ? 210 + dug.size * 9 : 180], 0.07);
    draw();
    const paths = moles().map((m) => wayHome(cells, size, dug, m));
    const home = paths.filter(Boolean).length;
    if (home < paths.length) return say(`${home} of ${plural(paths.length, 'mole')} can get home.`);
    solved = true;
    hint.disabled = true;
    const digs = used();
    const star = digs <= levels[index].par;
    book.solve(index, star);
    walk(paths as number[][], () => {
      play([523, 659, 784, 1047], 0.16);
      book.won(index, star ? 'Everyone’s home, and a star!' : 'Everyone’s home!', [
        star ? `You used ${digs} digs, the fewest possible.` : `You used ${digs} digs. It can be done in ${levels[index].par}.`,
      ], load);
    });
  }

  /** The moles walk home along their tunnels. */
  function walk(paths: number[][], then: () => void) {
    const mine = run;
    const bodies = [...$('.moles', board).children];
    const longest = Math.max(...paths.map((p) => p.length));
    const pace = Math.min(140, 1800 / longest);
    const began = performance.now();
    const step = (now: number) => {
      if (mine !== run) return;
      const t = Math.max(0, now - began) / pace;
      paths.forEach((path, i) => {
        const k = Math.min(path.length - 1, Math.floor(t));
        const next = path[Math.min(path.length - 1, k + 1)];
        const part = k === path.length - 1 ? 0 : t - k;
        const x = (path[k] % size) * (1 - part) + (next % size) * part;
        const y = Math.floor(path[k] / size) * (1 - part) + Math.floor(next / size) * part;
        bodies[i].setAttribute('transform', `translate(${x * 100} ${y * 100 + Math.sin(t * 6) * 4})`);
        if (k === path.length - 1) bodies[i].classList.add('gone');
      });
      if (t < longest + 2) requestAnimationFrame(step);
      else then();
    };
    requestAnimationFrame(step);
  }

  paintCells(board, () => size, (id) => {
    digging = !dug.has(id);
    dig(id);
  }, dig);
  load(index);
}
