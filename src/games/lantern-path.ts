import { solve, startTurns, trace, isTurnable, isGlass, lanterns, type Turn } from './lantern-core';
import levels from './lantern-levels.json';
import { $, el, hud, onKeys, play, popup, popupOpen, say, store } from './shared';

const NS = 'http://www.w3.org/2000/svg';
function shape(tag: string, attrs: Record<string, string | number>) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

export default function start(root: HTMLElement) {
  // done[level] is 1 for solved, 2 for solved in the fewest turns
  const done = store.get<Record<string, number>>('lantern:done', {});
  let index = Math.min(levels.length - 1, Math.max(0, store.get('lantern:level', 0)));
  let turns = new Map<number, Turn>();
  let taps = 0;
  let solved = false;
  let timer = 0;

  const area = el('div', 'board-area');
  const board = el('div', 'board');
  area.append(board);
  const tools = el('div', 'tools');
  const button = (label: string, run: () => void) => {
    const b = el('button', 'plain', label);
    b.addEventListener('click', run);
    tools.append(b);
    return b;
  };
  button('Levels', chooseLevel);
  button('Start again', () => load(index));
  const hint = button('Hint', () => {
    const answer = solve(levels[index].grid, turns);
    if (!answer?.length) return;
    const cell = $(`[data-id="${answer[0]}"]`, board);
    cell.classList.add('hint');
    cell.focus();
    say('Try turning the glowing mirror.');
  });
  root.append(area, tools);

  function chooseLevel() {
    if (popupOpen()) return;
    const list = el('div', 'levels');
    levels.forEach((_, i) => {
      const state = done[i] ?? 0;
      const b = el('button', state ? 'done' : '', String(i + 1));
      b.append(el('small', '', state === 2 ? '★' : state ? '✓' : ' '));
      b.setAttribute('aria-label', `Level ${i + 1}${state === 2 ? ', star' : state ? ', solved' : ''}`);
      if (i === index) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => {
        $<HTMLDialogElement>('#popup').close();
        load(i);
      });
      list.append(b);
    });
    popup('Pick a level', ['A star means you used the fewest turns.', list], [{ label: 'Back to the puzzle', run: () => {} }]);
  }

  function load(i: number) {
    clearTimeout(timer);
    index = i;
    store.set('lantern:level', i);
    turns = startTurns(levels[i].grid);
    taps = 0;
    solved = false;
    hint.disabled = false;
    const cells = levels[i].grid.join('');
    $('#howto').textContent = /[sz]/.test(cells)
      ? 'Green glass mirrors bounce the light and let it through too. Grey mirrors are stuck.'
      : /[fg]/.test(cells)
        ? 'Tap the blue mirrors to turn them. Grey mirrors are stuck.'
        : 'Tap a mirror to turn it. Bounce the light through every lantern.';
    draw();
    say(`Level ${i + 1}. ${lanterns(levels[i].grid).length} lanterns to light.`);
  }

  function turn(id: number) {
    if (solved || popupOpen()) return;
    turns.set(id, turns.get(id) ? 0 : 1);
    taps++;
    play([440 + (taps % 5) * 40], 0.08);
    draw(id);
    const { grid, par } = levels[index];
    const { lit } = trace(grid, turns);
    const goals = lanterns(grid);
    const count = goals.filter((g) => lit.has(g)).length;
    if (count < goals.length) return void say(`${count} of ${goals.length} lanterns lit.`);
    solved = true;
    draw(id); // again, now with the winning glow
    hint.disabled = true;
    const star = taps <= par;
    done[index] = Math.max(done[index] ?? 0, star ? 2 : 1);
    store.set('lantern:done', done);
    const last = index === levels.length - 1;
    if (!last) store.set('lantern:level', index + 1);
    play([523, 659, 784, 1047], 0.16);
    timer = window.setTimeout(() => {
      popup(star ? 'All lit, and a star!' : 'All lit!', [
        star ? `You did it in ${taps} ${taps === 1 ? 'turn' : 'turns'}, the fewest possible.` : `You used ${taps} turns. It can be done in ${par}.`,
        ...(last ? ['That was the last level. Well done!'] : []),
      ], [
        last ? { label: 'Pick a level', run: () => queueMicrotask(chooseLevel) } : { label: 'Next level', run: () => load(index + 1) },
        { label: 'Try this one again', run: () => load(index) },
      ]);
    }, 900);
  }

  function draw(focus?: number) {
    const { grid, par } = levels[index];
    const size = grid.length;
    const { lit, beams } = trace(grid, turns);
    board.style.setProperty('--n', String(size));
    board.classList.toggle('won', solved);
    const cells = [...grid.join('')].map((c, id) => {
      const place = `row ${Math.floor(id / size) + 1}, column ${(id % size) + 1}`;
      const on = lit.has(id);
      const cell = el(isTurnable(c) ? 'button' : 'div', 'cell');
      const art = shape('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
      if (isTurnable(c) || c === 'f' || c === 'g') {
        const back = turns.get(id) ?? (c === 'g' ? 1 : 0);
        const kind = isGlass(c) ? 'glass' : isTurnable(c) ? 'mirror' : 'fixed';
        cell.classList.add(kind);
        const line = back ? { x1: 22, y1: 22, x2: 78, y2: 78 } : { x1: 22, y1: 78, x2: 78, y2: 22 };
        art.append(shape('line', { ...line, class: 'edge' }), shape('line', { ...line, class: 'face' }));
        if (kind === 'fixed') art.append(shape('circle', { cx: 50, cy: 50, r: 9, class: 'bolt' }));
        if (cell instanceof HTMLButtonElement) {
          cell.dataset.id = String(id);
          cell.setAttribute('aria-label', `${kind === 'glass' ? 'Glass mirror' : 'Mirror'}, ${place}, leaning ${back ? 'left' : 'right'}${on ? ', in the light' : ''}`);
          cell.addEventListener('click', () => turn(id));
        }
      } else if (c === '#') {
        cell.classList.add('rock');
        art.append(
          shape('path', { d: 'M14 78 Q10 48 34 34 Q52 18 72 34 Q94 50 86 78 Z', class: 'rock-body' }),
          shape('path', { d: 'M30 50 Q40 34 56 36', class: 'rock-shine' }),
        );
      } else if (c === 'L') {
        cell.classList.add('lantern');
        if (on) cell.classList.add('lit');
        cell.setAttribute('role', 'img');
        cell.setAttribute('aria-label', `Lantern, ${place}, ${on ? 'lit' : 'dark'}`);
        art.append(
          shape('circle', { cx: 50, cy: 54, r: 46, class: 'glow' }),
          shape('path', { d: 'M38 22 Q50 4 62 22', class: 'handle' }),
          shape('path', { d: 'M30 34 L70 34 L76 74 L24 74 Z', class: 'pane' }),
          shape('path', { d: 'M50 42 Q64 58 50 68 Q36 58 50 42 Z', class: 'flame' }),
          shape('path', { d: 'M28 22 H72 L76 34 H24 Z M22 74 H78 V84 H22 Z', class: 'metal' }),
        );
      } else if ('<>^v'.includes(c)) {
        cell.classList.add('lamp');
        cell.setAttribute('role', 'img');
        cell.setAttribute('aria-label', `Lamp, ${place}, shining ${{ '>': 'right', '<': 'left', '^': 'up', v: 'down' }[c]}`);
        const angle = { '>': 0, v: 90, '<': 180, '^': 270 }[c]!;
        const g = shape('g', { transform: `rotate(${angle} 50 50)` });
        g.append(
          shape('path', { d: 'M56 32 L88 18 V82 L56 68 Z', class: 'cone' }),
          shape('rect', { x: 14, y: 30, width: 46, height: 40, rx: 14, class: 'body' }),
          shape('circle', { cx: 34, cy: 50, r: 7, class: 'bolt' }),
        );
        art.append(g);
      }
      cell.append(art);
      return cell;
    });
    const light = shape('svg', { viewBox: `0 0 ${size} ${size}`, class: 'light', 'aria-hidden': 'true' });
    for (const cls of ['halo', 'ray'])
      for (const b of beams) light.append(shape('line', { x1: b.x1 + 0.5, y1: b.y1 + 0.5, x2: b.x2 + 0.5, y2: b.y2 + 0.5, class: cls }));
    board.replaceChildren(...cells, light);
    if (focus !== undefined) $(`[data-id="${focus}"]`, board).focus({ preventScroll: true });
    hud(`Level ${index + 1} of ${levels.length}`, `Turns ${taps}`, `Star at ${par}`);
  }

  onKeys((key) => {
    const size = levels[index].grid.length;
    const all = [...turns.keys()];
    const now = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.id : undefined;
    let next = all[0];
    if (now !== undefined && key !== 'go') {
      const [dx, dy] = ({ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as Record<string, number[]>)[key];
      const from = { x: Number(now) % size, y: Math.floor(Number(now) / size) };
      let best = Infinity;
      next = Number(now);
      for (const id of all) {
        const ax = (id % size) - from.x;
        const ay = Math.floor(id / size) - from.y;
        const ahead = ax * dx + ay * dy;
        const aside = Math.abs(ax * dy) + Math.abs(ay * dx);
        if (ahead > 0 && ahead + aside * 2 < best) {
          best = ahead + aside * 2;
          next = id;
        }
      }
    }
    $(`[data-id="${next}"]`, board).focus();
  });
  load(index);
}
