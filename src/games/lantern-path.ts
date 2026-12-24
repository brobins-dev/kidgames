import { drawFlies, drawGarden, GARDENS, type Fly, type Place, type Ray } from './lantern-art';
import { isLamp, isLantern, isTurnable, needs, solve, starsFor, startTurns, trace, twoStars, lanterns, type Beam, type Turn } from './lantern-core';
import levels from './lantern-levels.json';
import { $, drawingLoop, el, hud, levelBook, onKeys, play, plural, popupOpen, puzzleFrame, say, threeStars } from './shared';

const PER_GARDEN = 15;
/** How many cells the light crosses in a second. */
const SPEED = 24;
const CHIMES = [523, 587, 659, 784, 880, 1047];

export default function start(root: HTMLElement) {
  const book = levelBook('lantern', levels.length, { names: GARDENS.map((g) => g.name), size: PER_GARDEN });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let index = book.first;
  let turns = new Map<number, Turn>();
  let taps = 0;
  let solved = false;
  let timer = 0;
  let hinted: number | undefined;

  const canvas = el('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);
  const { board, button } = puzzleFrame(root);
  button('Levels', () => {
    const got = Object.values(book.done).reduce((sum, n) => sum + n, 0);
    book.pick(index, `You have ${got} of ${levels.length * 3} stars. Use the fewest turns to get all three.`, load);
  });
  button('Start again', () => load(index));
  const hint = button('Hint', () => {
    const answer = solve(levels[index].grid, turns);
    if (!answer?.length) return;
    hinted = answer[0];
    const cell = $(`[data-id="${hinted}"]`, board);
    cell.classList.add('hint');
    cell.focus();
    say('Try turning the glowing mirror.');
  });

  // ---- what's on the screen, which catches up with the puzzle a moment later
  let time = 0;
  /** Every step of light: when it sets off, and when it went out. */
  let beams = new Map<number, Beam & { born: number; died?: number }>();
  /** When the light gets to each cell. Cells that aren't in here are dark. */
  let arrives = new Map<number, number>();
  const lean = new Map<number, number>();
  const lit = new Map<number, number>();
  const bounce = new Map<number, number>();
  let chimed = new Set<number>();
  let day = 0;
  let wakes = Infinity; // when the garden wakes up
  let flies: Fly[] = [];
  let place: Place = { w: 1, h: 1, x: 0, y: 0, cell: 1, n: 1 };

  /** Follow the light again, and send it on its way from wherever it has changed. Returns when it will get to the end. */
  function shine() {
    const { grid } = levels[index];
    const size = grid.length;
    const cells = grid.join('');
    const now = trace(grid, turns);
    const old = beams;
    const fresh = now.beams.filter((b) => !old.has(b.key) || old.get(b.key)!.died !== undefined);
    const from = Math.min(...fresh.map((b) => b.far));
    beams = new Map(now.beams.map((b) => {
      const was = old.get(b.key);
      return [b.key, was && was.died === undefined ? was : { ...b, born: calm.matches ? time : time + (b.far - from) / SPEED }];
    }));
    for (const [key, b] of old) if (!beams.has(key) && (b.died === undefined || time - b.died < 0.2)) beams.set(key, { ...b, died: b.died ?? time });
    arrives = new Map();
    for (const b of beams.values()) if (b.died === undefined) {
      const id = Math.round(b.y2) * size + Math.round(b.x2);
      const whole = (b.x2 - b.x1) % 1 === 0 && (b.y2 - b.y1) % 1 === 0;
      if (whole && (!isLantern(cells[id]) || (1 << b.tint) & needs(cells[id]))) arrives.set(id, Math.min(arrives.get(id) ?? Infinity, b.born + 1 / SPEED));
    }
    [...cells].forEach((c, id) => {
      if (isLamp(c)) arrives.set(id, 0);
      // Light comes out of a moon door as well as going in
      if ((c === '1' || c === '2') && now.light[id] && !arrives.has(id)) arrives.set(id, time);
    });
    chimed = new Set([...chimed].filter((id) => arrives.has(id)));
    return Math.max(time, ...[...arrives.values()]);
  }

  /** Tell screen readers how each cell is now. */
  function label() {
    const { grid } = levels[index];
    const size = grid.length;
    const { light, lit: done } = trace(grid, turns);
    [...grid.join('')].forEach((c, id) => {
      const place = `row ${Math.floor(id / size) + 1}, column ${(id % size) + 1}`;
      const name = isTurnable(c)
        ? `${'sz'.includes(c) ? 'Glass mirror' : 'Mirror'}, ${place}, leaning ${turns.get(id) ? 'left' : 'right'}${light[id] ? ', in the light' : ''}`
        : isLantern(c) ? `${{ L: 'Lantern', R: 'Pink lantern', U: 'Blue lantern' }[c]}, ${place}, ${done.has(id) ? 'lit' : 'dark'}`
        : isLamp(c) ? `Lamp, ${place}, shining ${{ '>': 'right', '<': 'left', '^': 'up', v: 'down' }[c]}`
        : { f: `Stuck mirror, ${place}, leaning right`, g: `Stuck mirror, ${place}, leaning left`, r: `Pink glass, ${place}`, u: `Blue glass, ${place}`, 1: `Moon door, ${place}`, 2: `Star door, ${place}`, '#': `Rock, ${place}` }[c];
      const cell = board.children[id];
      if (name) cell.setAttribute('aria-label', name);
      cell.classList.toggle('lit', done.has(id));
    });
    const { par } = levels[index];
    const now = starsFor(taps, par);
    hud(`Level ${index + 1} of ${levels.length}`, `Turns ${taps}`, now === 1 ? threeStars(1) : `${threeStars(now)} in ${now === 3 ? par : twoStars(par)}`);
  }

  function load(i: number) {
    clearTimeout(timer);
    index = i;
    book.open(i);
    const { grid } = levels[i];
    const cells = grid.join('');
    turns = startTurns(grid);
    taps = day = 0;
    solved = false;
    hinted = undefined;
    wakes = Infinity;
    hint.disabled = false;
    beams = new Map();
    chimed = new Set();
    for (const map of [lean, lit, bounce]) map.clear();
    for (const [id, turn] of turns) lean.set(id, turn);
    flies = flies.filter((f) => f.life === undefined);
    board.classList.remove('won');
    board.style.setProperty('--n', String(grid.length));
    board.replaceChildren(...[...cells].map((c, id) => {
      const cell = el(isTurnable(c) ? 'button' : 'div', 'cell');
      if (cell instanceof HTMLButtonElement) {
        cell.dataset.id = String(id);
        cell.addEventListener('click', () => turn(id));
      } else if (c !== '.') cell.setAttribute('role', 'img');
      if (isLantern(c)) cell.classList.add('lantern');
      return cell;
    }));
    const { name, how } = GARDENS[Math.floor(i / PER_GARDEN)];
    $('#howto').textContent = how + (i < 2 * PER_GARDEN && /[fg]/.test(cells) ? ' Grey mirrors are stuck.' : '');
    shine();
    label();
    say(`${name}, level ${i + 1}. ${plural(lanterns(grid).length, 'lantern')} to light.`);
  }

  function turn(id: number) {
    if (solved || popupOpen()) return;
    turns.set(id, turns.get(id) ? 0 : 1);
    bounce.set(id, 1);
    if (hinted === id) hinted = undefined;
    $('.hint', board)?.classList.remove('hint');
    taps++;
    play([196, 294], 0.06);
    const end = shine();
    label();
    const { grid, par } = levels[index];
    const goals = lanterns(grid).length;
    const count = trace(grid, turns).lit.size;
    if (count < goals) return void say(`${count} of ${goals} lanterns lit.`);
    solved = true;
    wakes = end + 0.15;
    board.classList.add('won');
    hint.disabled = true;
    hinted = undefined;
    const stars = starsFor(taps, par);
    const before = book.done[index] ?? 0;
    book.solve(index, stars);
    timer = window.setTimeout(() => {
      const row = el('p', 'three');
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', `${stars} of 3 stars`);
      row.append(...[0, 1, 2].map((k) => el('span', k < stars ? 'got' : '', '★')));
      const next = GARDENS[(index + 1) / PER_GARDEN];
      book.won(index, ['All lit!', 'Bright work!', 'Brilliant!'][stars - 1], [
        row,
        stars === 3 ? `You did it in ${plural(taps, 'turn')}, the fewest possible.` : `You used ${taps} turns. Do it in ${par} for three stars.`,
        ...(before > stars ? [`Your best is ${plural(before, 'star')}.`] : []),
        ...(next ? [`Next stop: the ${next.name}!`] : []),
      ], load);
      play(CHIMES.slice(0, stars * 2).filter((_, k) => k % 2 === 0).map((f) => f * 1.5), 0.22, 'sine');
    }, (wakes - time) * 1000 + 1500);
  }

  // ---- every frame
  const near = (map: Map<number, number>, id: number, to: number, step: number) => {
    const now = map.get(id) ?? 0;
    map.set(id, Math.abs(to - now) < 0.004 ? to : now + (to - now) * Math.min(1, step));
  };
  drawingLoop(canvas, (c, w, h, dt) => {
    time += dt;
    const { grid } = levels[index];
    const cells = grid.join('');
    const around = canvas.getBoundingClientRect();
    const inside = board.getBoundingClientRect();
    place = { w, h, x: inside.x - around.x, y: inside.y - around.y, cell: inside.width / grid.length, n: grid.length };
    const { cell } = place;
    const quick = calm.matches ? 1 : dt;
    const middle = (id: number) => ({ x: place.x + ((id % place.n) + 0.5) * cell, y: place.y + (Math.floor(id / place.n) + 0.5) * cell });

    for (const [id, to] of turns) near(lean, id, to, quick * 16);
    for (const id of bounce.keys()) near(bounce, id, 0, quick * 9);
    for (let id = 0; id < cells.length; id++) {
      const on = (arrives.get(id) ?? Infinity) <= time;
      if (on || lit.get(id)) near(lit, id, on ? 1 : 0, quick * (on ? 9 : 14));
      if (!on || !isLantern(cells[id]) || chimed.has(id)) continue;
      chimed.add(id);
      play([CHIMES[(chimed.size - 1) % CHIMES.length]], 0.5, 'sine');
      if (!calm.matches) for (let k = 0; k < 9; k++) {
        const a = Math.random() * 7;
        flies.push({ ...middle(id), vx: Math.cos(a) * cell * 1.3, vy: Math.sin(a) * cell * 1.3, phase: 0, colour: { L: '#ffd76e', R: '#ff8db8', U: '#86c6ff' }[cells[id]]!, life: 0.7 });
      }
    }
    if (time > wakes) {
      if (!day) {
        play(CHIMES.slice(0, 5), 0.2, 'sine');
        // Fireflies pour out of every lantern
        if (!calm.matches) for (const id of lanterns(grid)) for (let k = 0; k < 7; k++)
          flies.push({ x: middle(id).x + (Math.random() - 0.5) * cell, y: middle(id).y - Math.random() * cell * 0.7, vx: (Math.random() - 0.5) * cell * 3, vy: -(0.5 + Math.random() * 2.4) * cell, phase: 0, colour: ['#ffd76e', '#b8ff9e', '#ffb3d1'][k % 3], life: 1.2 + Math.random() * 1.2 });
      }
      day += (1 - day) * Math.min(1, quick * 2.6) || 0.01;
      if (day > 0.996) day = 1;
    }

    const rays: Ray[] = [];
    for (const [key, b] of beams) {
      const to = Math.min(1, (time - b.born) * SPEED * (Math.abs(b.x2 - b.x1) + Math.abs(b.y2 - b.y1) < 1 ? 2 : 1));
      const alpha = b.died === undefined ? 1 : 1 - (time - b.died) / 0.16;
      if (alpha <= 0) beams.delete(key);
      else if (to > 0 || calm.matches) rays.push({ ...b, from: 0, to: calm.matches ? 1 : to, alpha: b.died !== undefined ? Math.min(0.99, alpha) : 1 });
    }
    const settled = (day === 1 || wakes === Infinity) && rays.every((r) => r.to === 1 && r.alpha === 1) && [...arrives.values()].every((t) => t <= time)
      && [...lit.values()].every((f) => f === 0 || f === 1) && [...bounce.values()].every((f) => f === 0) && [...turns].every(([id, to]) => lean.get(id) === to);
    const still = settled ? [index, day, ...turns.values()].join() : undefined;
    drawGarden(c, place, { level: index, cells, time, lean, lit, bounce, rays, day, hint: hinted, calm: calm.matches, still });

    if (calm.matches) return;
    const wild = flies.filter((f) => f.life === undefined);
    for (let k = wild.length; k < 12; k++) flies.push({ x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, phase: Math.random() * 7, colour: '#d9ff8f' });
    for (const f of flies) {
      if (f.life === undefined) {
        f.vx += (Math.sin(time * 0.7 + f.phase * 3) * 16 - f.vx) * dt;
        f.vy += (Math.cos(time * 0.9 + f.phase * 5) * 13 - f.vy) * dt;
        if (f.x < -9 || f.x > w + 9 || f.y < -9 || f.y > h + 9) Object.assign(f, { x: Math.random() * w, y: h * Math.random() });
      } else {
        f.life -= dt;
        f.vx *= 1 - dt * 1.6;
        f.vy *= 1 - dt * 1.2;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
    flies = flies.filter((f) => f.life === undefined || f.life > 0);
    drawFlies(c, flies, time, Math.min(90, cell));
  });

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
